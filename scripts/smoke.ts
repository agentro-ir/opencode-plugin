import { mkdtempSync, cpSync, symlinkSync, rmSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import assert from "node:assert/strict"
import { imageRow } from "../test/image-fixture"
import { row, metrics, balance } from "../test/fixture"

const root = mkdtempSync(join(tmpdir(), "agentro-smoke-"))
const plugin = join(root, "plugin")
let discoveries = 0,
  renders = 0
let probe = ""
const requests: Array<{ key: string | null; body: any; routing: string | null }> = []
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    switch (new URL(req.url).pathname) {
      case "/": {
        if (req.method !== "POST") return new Response(null, { status: 405 })
        const { id, method, params } = await req.json()
        if (method === "tools/list") discoveries++
        if (id == null) return new Response(null, { status: 202 })
        return Response.json({
          jsonrpc: "2.0",
          id,
          result:
            method === "initialize"
              ? {
                  protocolVersion: params.protocolVersion,
                  serverInfo: { name: "agentro", version: "1" },
                  capabilities: { tools: {} },
                }
              : { tools: [] },
        })
      }
      case "/v1/models":
        return Response.json({
          data: [row, imageRow(), { ...row, id: "second-chat", created: row.created + 86400 }],
        })
      case "/api/models":
        return Response.json({ data: [metrics], meta: { last_page: 1 } })
      case "/v1/me/balance":
        return Response.json(balance)
      case "/v1/images/generations":
      case "/v1/images/edits":
        renders++
        return new Response(null, { status: 500 })
      case "/v1/chat/completions": {
        const body = await req.json()
        requests.push({
          key: req.headers.get("authorization"),
          body,
          routing: req.headers.get("x-routing-mode"),
        })
        const invoke =
          probe &&
          body.stream &&
          (probe === "builtin" || body.tools?.some((t: any) => t.function?.name === "agentro_image")) &&
          !body.messages.some((m: any) => m.role === "tool")
        const chunk = {
          id: "test",
          model: row.id,
          created: 1700000000,
          object: "chat.completion.chunk",
          choices: invoke
            ? [
                {
                  index: 0,
                  delta: {
                    role: "assistant",
                    tool_calls: [
                      {
                        index: 0,
                        id: "call_1",
                        type: "function",
                        function: {
                          name: probe === "builtin" ? "generate_image" : "agentro_image",
                          arguments: JSON.stringify(
                            probe === "builtin"
                              ? { model: "agentro/canvas", prompt: "A garden" }
                              : { action: probe, model: "canvas", prompt: "A garden" },
                          ),
                        },
                      },
                    ],
                  },
                  finish_reason: "tool_calls",
                },
              ]
            : [{ index: 0, delta: { role: "assistant", content: "Local response" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 58, completion_tokens: 2, total_tokens: 60 },
        }
        return body.stream
          ? new Response("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n", {
              headers: { "content-type": "text/event-stream" },
            })
          : Response.json({
              ...chunk,
              choices: [
                { index: 0, message: { role: "assistant", content: "Example" }, finish_reason: "stop" },
              ],
            })
      }
      default:
        return new Response("unexpected route", { status: 404 })
    }
  },
})
async function run(args: string[], input = "") {
  const proc = Bun.spawn(["opencode", "--standalone", ...args], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      HOME: root,
      XDG_CONFIG_HOME: root + "/config",
      XDG_DATA_HOME: root + "/data",
      XDG_CACHE_HOME: root + "/cache",
      XDG_STATE_HOME: root + "/state",
    },
    stdin: Buffer.from(input),
    stdout: "pipe",
    stderr: "pipe",
    timeout: 30000,
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (probe === "generate" && code === 1 && (out + err).includes("Cancelled a request for input"))
    return out + err
  assert.equal(code, 0, err + out)
  return out
}
try {
  mkdirSync(plugin)
  for (const name of ["src", "package.json", "dist"]) cpSync(name, join(plugin, name), { recursive: true })
  symlinkSync(join(process.cwd(), "node_modules"), join(plugin, "node_modules"))
  for (const file of ["provider.ts", "index.ts", "images.ts", "image-files.ts"]) {
    const path = join(plugin, "src", file)
    const source = await Bun.file(path).text()
    assert(source.includes("https://agentro.ir"))
    await Bun.write(
      path,
      source
        .replaceAll("https://agentro.ir", server.url.origin)
        .replaceAll("https://mcp.agentro.ir", server.url.origin),
    )
  }
  await Bun.write(
    root + "/config/opencode/opencode.json",
    JSON.stringify({ plugins: [{ package: plugin, options: { routing: "balanced" } }] }),
  )
  await run(["models"])
  assert.equal(discoveries, 0)
  await Bun.write(
    root + "/config/opencode/opencode.json",
    JSON.stringify({ plugins: [{ package: plugin, options: { routing: "balanced", mcp: true } }] }),
  )
  for (const value of [
    { type: "key", key: "example-key" },
    { type: "oauth", methodID: "browser", access: "example-browser", refresh: "", expires: 8640000000000000 },
  ]) {
    discoveries = 0
    requests.length = 0
    rmSync(root + "/data", { recursive: true, force: true })
    await run(
      ["auth", "import"],
      JSON.stringify([
        {
          id: "cred_275145a420012xMqmCZ5KE0KFW",
          integrationID: "agentro",
          label: "AgentRo",
          active: true,
          value,
        },
      ]),
    )
    const catalog = await run(["models"])
    assert.match(catalog, /agentro\/example-chat/)
    assert.match(catalog, /agentro\/second-chat/)
    const output = await run([
      "run",
      "--format",
      "json",
      "-m",
      "agentro/example-chat#medium",
      "Respond locally",
    ])
    assert.match(output, /Local response/)
    assert(discoveries > 0, "MCP tool discovery missing")
    const finish = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .find((event) => event.type === "step_finish")
    assert.equal(finish.part.tokens.input, 58)
    assert.equal(finish.part.tokens.output, 2)
    const expected =
      (58 * row.agentro.pricing.alternate.input + 2 * row.agentro.pricing.alternate.output) / 1_000_000
    assert(Math.abs(finish.part.cost - expected) < 1e-12, "Unexpected OpenCode cost estimate")
    const request = requests.find((r) => r.body.reasoning_effort === "medium")
    assert(request)
    assert.equal(request.key, "Bearer " + (value.access ?? value.key))
    assert.equal(request.routing, "balanced")
    assert.equal(request.body.model, row.id)
    console.log(value.type, "passed")
  }
  const args = ["run", "--auto", "--format", "json", "-m", "agentro/example-chat", "Test local image tool"]
  probe = "list"
  assert.match(await run(args), /canvas · generate/)
  probe = "generate"
  const declined = await run(args)
  assert.match(declined, /AgentRo · Generate image/)
  probe = "builtin"
  const builtin = await run(args)
  assert.match(builtin, /agentro\/canvas.*not an available image model/)
  assert.doesNotMatch(builtin, /Image job .* started/i)
  // Simulate a second integration advertising the same provider ID, with the custom tool disabled.
  const path = join(plugin, "src", "provider.ts")
  const source = await Bun.file(path).text()
  assert(source.includes('e.type !== "image"'))
  await Bun.write(path, source.replace('e.type !== "image"', "true"))
  await Bun.write(
    root + "/config/opencode/opencode.json",
    JSON.stringify({ plugins: [{ package: plugin, options: { imageTools: false } }] }),
  )
  const guarded = await run(args)
  assert.match(guarded, /AgentRo images require a price review/)
  assert.doesNotMatch(guarded, /Image job .* started/i)
  assert.equal(renders, 0)
  console.log("image discovery and unattended refusal passed")
} finally {
  server.stop(true)
  rmSync(root, { recursive: true, force: true })
}
