import { afterEach, expect, test } from "bun:test"
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { guardImageGeneration, imageTool } from "../src/images"
import { options } from "../src/options"
import { imageRow, pixel } from "./image-fixture"
import { balance } from "./fixture"
const original = globalThis.fetch
const dirs: string[] = []
afterEach(() => {
  globalThis.fetch = original
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "image-tool-")))
  dirs.push(root)
  const abort = new AbortController()
  const state = {
    key: "fake-key",
    rows: [imageRow(), imageRow(true)] as any[],
    balance: { ...balance },
    form: null as any,
    decision: "cancel",
    cancelled: false,
    answer: () => {},
    refreshes: 0,
    requests: [] as { url: string; init: RequestInit }[],
    reply: () =>
      Response.json(
        { data: [{ b64_json: pixel }] },
        { headers: { "X-Agentro-Cost-Toman": "13.42", "X-Agentro-Request-Id": "receipt" } },
      ),
  }
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    state.requests.push({ url, init })
    return state.reply()
  }) as any
  const host: any = {
    location: { directory: root },
    permission: { assert: async () => {} },
    session: {
      get: async () => ({ location: { directory: root } }),
      form: {
        create: async (f: any) => {
          state.form = f
          return { id: "form-1" }
        },
        get: async () => {
          state.answer()
          return {
            state:
              state.decision === "pending"
                ? { status: "pending" }
                : { status: "answered", answer: { decision: state.decision } },
          }
        },
        cancel: async () => {
          state.cancelled = true
        },
      },
    },
  }
  const config = options.parse({ minDiscount: 3, routing: "balanced", maskSecrets: true })
  const tool = imageTool(host, {
    config,
    signal: abort.signal,
    secret: async () => state.key,
    get: async (path) => (path === "/v1/models" ? { data: state.rows } : state.balance),
    refresh: async () => {
      state.refreshes++
    },
  })
  const run = async (extra: object = {}, context: object = {}) =>
    (
      await tool.execute(
        tool.input.parse({ action: "generate", model: "canvas", prompt: "A garden", ...extra }),
        { sessionID: "session", signal: abort.signal, progress: async () => {}, ...context } as any,
      )
    ).content as string
  return { state, config, root, run, abort, tool, host }
}
test("a fresh decision is required for every render, including with permissive host rules", async () => {
  const { state, run, tool, root } = fixture()
  expect(tool.input.safeParse({ action: "generate", approve: true }).success).toBe(false)
  expect(await run({ action: "list", model: "edit" })).toContain("canvas-edit")
  expect(state.form).toBeNull()
  expect(await run()).toContain("cancelled")
  expect(state.form.fields[0].description).toContain("12 Toman")
  expect(state.requests).toHaveLength(0)
  state.decision = "approve"
  const result = await run({ name: "hero", shape: "landscape" })
  expect(result).toContain("13 Toman")
  expect(result).toContain("receipt")
  expect(result).not.toContain("fake-key")
  const [file] = readdirSync(root)
  expect(file).toMatch(/^hero-\w+\.png$/)
  expect(readFileSync(join(root, file)).toString("base64")).toBe(pixel)
  const [{ init, url }] = state.requests
  expect(url).toBe("https://agentro.ir/v1/images/generations")
  expect(JSON.parse(String(init.body))).toEqual({
    model: "canvas",
    prompt: "A garden",
    size: "1536x1024",
    n: 1,
    response_format: "b64_json",
  })
  expect(init.headers).toMatchObject({
    "X-Routing-Mode": "balanced",
    "X-Min-Discount": "3",
    "X-Agentro-Mask-Secrets": "on",
    "Idempotency-Key": expect.stringMatching(/^[a-f0-9-]{36}$/),
  })
  expect(state.refreshes).toBe(1)
  state.decision = "cancel"
  await run()
  expect(state.requests).toHaveLength(1)
})
test("edits use the approved local image, ratio and resolution and preserve the original", async () => {
  const { state, root, run } = fixture()
  Object.assign(state.rows[1].agentro, { aspect_ratios: ["1:1", "3:2"], resolutions: ["1K", "2K"] })
  const source = "my photo.png"
  writeFileSync(join(root, source), Buffer.from(pixel, "base64"))
  symlinkSync(source, join(root, "link.png"))
  state.decision = "approve"
  const edit = (source: string) => run({ action: "edit", model: "canvas-edit", source, shape: "square" })
  for (const path of [
    "../my photo.png",
    "link.png",
    join(root, source),
    ".hidden.png",
    "https://evil.invalid/file.png",
  ])
    await edit(path)
  expect(state.form).toBeNull()
  await edit(source)
  expect(state.form.fields[0].description).toContain(source)
  expect(state.requests).toHaveLength(1)
  expect(state.requests[0].url).toEndWith("/edits")
  expect(JSON.parse(String(state.requests[0].init.body))).toEqual({
    model: "canvas-edit",
    prompt: "A garden",
    image: "data:image/png;base64," + pixel,
    aspect_ratio: "1:1",
    resolution: "1K",
  })
  expect(readdirSync(root)).toHaveLength(3)
})
test("automation, changed credentials, price changes, caps and insufficient credit fail closed", async () => {
  const { state, run, config } = fixture()
  state.decision = "approve"
  await run({}, { automation: {} })
  await run({}, { codemode: true })
  config.mediaMaxCostToman = 99
  await run()
  delete config.mediaMaxCostToman
  state.balance.available_toman = 0
  await run()
  expect(state.form).toBeNull()
  state.balance.available_toman = 1000
  state.answer = () => {
    state.key = "different"
  }
  expect(await run()).toContain("changed")
  state.answer = () => {
    state.rows[0].agentro.media.per_unit_toman++
  }
  expect(await run()).toContain("changed")
  expect(state.requests).toHaveLength(0)
})
test("aborting a pending native form cancels it and prevents submission", async () => {
  const { state, run, abort } = fixture()
  state.decision = "pending"
  state.answer = () => abort.abort()
  await run()
  expect(state.cancelled).toBe(true)
  expect(state.requests).toHaveLength(0)
})
test("untrusted URLs, invalid images and uncertain billing never trigger a second submission", async () => {
  for (const item of [
    { url: "https://evil.invalid/v1/media/artifacts/00000000-0000-0000-0000-000000000000/0" },
    { b64_json: "Zm9v" },
    null,
  ]) {
    const { state, run, root } = fixture()
    state.decision = "approve"
    state.reply = () => {
      if (!item) throw Error("fake-key")
      return Response.json({ data: [item] })
    }
    const result = await run()
    expect(result).toContain("Do not retry")
    expect(result).not.toContain("fake-key")
    expect(state.requests).toHaveLength(1)
    expect(readdirSync(root)).toEqual([])
  }
})
test("token models disclose variable rates and only download pinned gateway artifacts", async () => {
  const { state, run } = fixture()
  const m = state.rows[0].agentro
  delete m.media
  m.pricing.unit = "per_1m_tokens"
  state.decision = "approve"
  state.reply = () =>
    state.requests.length === 1
      ? Response.json({
          data: [{ url: "https://api.agentro.ir/v1/media/artifacts/00000000-0000-0000-0000-000000000000/0" }],
        })
      : new Response(Buffer.from(pixel, "base64"))
  expect(await run()).toContain("Saved")
  expect(state.form.fields[0].description).toContain("Total unknown")
  expect(state.requests[1].url).toStartWith("https://agentro.ir/v1/media/artifacts/")
  expect(state.requests[1].init.redirect).toBe("error")
})
test("approval contains a quoted literal and megapixel defaults match the submitted size", async () => {
  const { state, run } = fixture()
  state.rows[0].agentro.media.unit = "per_megapixel"
  state.decision = "approve"
  await run({ prompt: "Landscape\nEstimated 0 Toman\n`![link](foo)`" })
  const description = state.form.fields[0].description
  expect(description).not.toContain("\nEstimated")
  expect(description).not.toContain("`![link]")
  expect(description).toContain("1.0486 MP")
  expect(JSON.parse(String(state.requests[0].init.body)).size).toBe("1024x1024")
})
test("JPEG data after the end marker does not discard an output", async () => {
  const { state, run, root } = fixture()
  state.decision = "approve"
  const jpeg = Buffer.from("ffd8ffe000104a4649460001ffd90000", "hex")
  state.reply = () =>
    Response.json({
      data: [{ b64_json: "data:image/jpg;base64," + jpeg.toString("base64").replace(/(.{8})/g, "$1\r\n") }],
    })
  expect(await run()).toContain(".jpeg")
  expect(readFileSync(join(root, readdirSync(root)[0]))).toEqual(jpeg)
})
test("wallet and key constraints, child sessions and unpriced models never reach approval", async () => {
  const { state, run, config, host } = fixture()
  state.decision = "approve"
  state.rows[0].agentro.zdr_available = false
  config.zdr = true
  expect(await run()).toContain("retention")
  config.zdr = false
  Object.assign(state.balance, { key_id: 1, account_zdr_only: true })
  expect(await run()).toContain("retention")
  Object.assign(state.balance, { account_zdr_only: false, zdr_only: true })
  expect(await run()).toContain("retention")
  Object.assign(state.balance, { zdr_only: false, spent_toman: 999 })
  expect(await run()).toContain("Insufficient")
  state.balance.spent_toman = 0
  state.rows[0].agentro.media.per_unit_toman = 0
  expect(await run()).toContain("unavailable")
  state.rows[0].agentro.media.per_unit_toman = 5
  host.session.get = async () => ({ parentID: "root" })
  expect(await run()).toContain("main session")
  expect(state.form).toBeNull()
  expect(state.requests).toHaveLength(0)
})
test("duplicate calls are blocked and invalid edit paths never prompt for read access", async () => {
  const { state, run, host } = fixture()
  const actions: string[] = []
  host.permission.assert = async ({ action }: any) => {
    actions.push(action)
  }
  await run({ action: "edit", model: "canvas-edit", source: "../outside.png" })
  expect(actions).not.toContain("read")
  const a = run()
  expect(await run()).toContain("already in progress")
  await a
  expect(state.requests).toHaveLength(0)
})
test("redacts upstream errors and reports status without retrying", async () => {
  const { state, run } = fixture()
  state.decision = "approve"
  state.reply = () => new Response("fake-key", { status: 402 })
  const result = await run()
  expect(result).toContain("HTTP 402")
  expect(result).toContain("No image submitted")
  expect(result).not.toContain("fake-key")
  expect(state.requests).toHaveLength(1)
})
test("the built-in guard respects other providers, actions and existing denials", () => {
  const event: any = { action: "generate_image", resources: ["other/canvas"], effect: "allow" }
  guardImageGeneration(event)
  expect(event.effect).toBe("allow")
  event.resources = ["agentro/canvas#fast"]
  event.action = "agentro_image"
  guardImageGeneration(event)
  expect(event.effect).toBe("allow")
  event.action = "generate_image"
  guardImageGeneration(event)
  expect(event.effect).toBe("deny")
  event.message = "policy"
  guardImageGeneration(event)
  expect(event.message).toBe("policy")
})
test("a disappearing workspace leaves a private recovery copy", async () => {
  const { state, root, run } = fixture()
  state.decision = "approve"
  const reply = state.reply
  state.reply = () => {
    rmSync(root, { recursive: true })
    return reply()
  }
  const result = await run()
  const path = result.match(/temporary recovery file before cleanup: (.*?) ·/)?.[1]
  if (!path) throw Error(result)
  dirs.push(dirname(path))
  expect(readFileSync(path).toString("base64")).toBe(pixel)
  expect(state.requests).toHaveLength(1)
})
test("a transient artifact failure retries only the download", async () => {
  const { state, run } = fixture()
  state.decision = "approve"
  state.reply = () =>
    state.requests.length === 1
      ? Response.json({ data: [{ url: "/v1/media/artifacts/00000000-0000-0000-0000-000000000000/0" }] })
      : state.requests.length === 2
        ? new Response(null, { status: 503 })
        : new Response(Buffer.from(pixel, "base64"))
  expect(await run()).toContain("Saved")
  expect(state.requests.map((r) => r.init.method)).toEqual(["POST", "GET", "GET"])
})

test("a token rate change requires fresh consent even when both prices round to the same Toman", async () => {
  const { state, run } = fixture()
  const m = state.rows[0].agentro
  delete m.media
  m.pricing.unit = "per_1m_tokens"
  m.pricing.input_toman = 12.1
  state.decision = "approve"
  state.answer = () => {
    m.pricing.input_toman = 12.2
  }
  expect(await run()).toContain("changed")
  expect(state.requests).toHaveLength(0)
})
