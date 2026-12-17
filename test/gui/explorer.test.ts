import { afterEach, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import type { State } from "../../src/types"

const load = createRequire(import.meta.url)
const solid = load("solid-js")
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const model = {
  name: "Model One",
  id: "one",
  selectable: true,
  creator: "Example",
  modality: "text",
  features: ["tools"],
  parameters: [],
}
const state: State = {
  auth: "connected",
  minDiscount: 20,
  wallet: {
    keyID: 42,
    routing: "cheapest",
    minDiscount: 10,
    zdr: true,
    available: 4500,
    availableUSD: 0.123456,
    reserved: 500,
    balance: 5000,
    limit: 900,
    spent: 300,
  },
  models: [
    { ...model, inputPrice: 124, outputPrice: 432, ttft: 189 },
    { ...model, name: "Model Two", id: "two", addedAt: 1794992425, ttft: 19, features: ["vision"] },
    {
      ...model,
      name: "Canvas",
      id: "canvas",
      selectable: false,
      modality: "image",
      unit: "image",
      unitPrice: 75,
      playground: true,
      addedAt: Math.floor(Date.now() / 1000),
    },
  ],
}

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose()
  document.body.replaceChildren()
})

// Evaluate the release artifact with the same shared Solid runtime as its host.
async function mount(
  fail = false,
  sort = async (_: { sort: string }): Promise<{ models: State["models"] }> => ({
    models: [...state.models].reverse(),
  }),
) {
  const gui = {
    Plugin: { define: (d: unknown) => d },
    Store: { global: () => [] },
    SettingsPage: "settings",
    Panel: "panel",
    ComposerPill: "pill",
    Style: "style",
    MenuItem: "menu",
  }
  const exports: Record<string, any> = {}
  const code = readFileSync(new URL("../../dist/gui-experimental.cjs", import.meta.url), "utf8")
  new Function("exports", "require", code)(exports, (id: string) =>
    id === "@opencode/plugin/gui" ? gui : id === "@opencode/plugin/rpc" ? { Rpc: gui.Plugin } : load(id),
  )
  const registry: Record<string, any> = {}
  const calls: unknown[] = []
  const [favorites, write] = solid.createSignal([])
  let emit!: (event: { data: State }) => void
  const screen = {
    composer: {
      model: () => undefined,
      setModel: (m: unknown) => {
        calls.push(m)
        return true
      },
    },
  }
  const rpc = {
    sort,
    list: async () => state,
    refresh: async () => {
      if (fail) throw Error("offline")
      return state
    },
    events: {
      on: (_: string, handler: typeof emit) => {
        emit = handler
        return () => calls.push("off")
      },
    },
  }
  solid.createRoot((dispose: () => void) => {
    cleanup.push(dispose)
    exports.default.setup({
      id: "agentro",
      signal: new AbortController().signal,
      client: {
        rpc: () => rpc,
        integration: {
          oauth: {
            connect: async (input: unknown) => {
              calls.push(input)
              return {
                data: {
                  mode: "auto",
                  url: "https://agentro.ir/oauth/authorize?test",
                  attemptID: "test",
                  time: { expires: Date.now() + 5000 },
                },
              }
            },
            status: async (input: unknown) => {
              calls.push(input)
              return { data: { status: fail ? "failed" : "complete" } }
            },
            cancel: async () => calls.push("cancel"),
          },
        },
      },
      ui: {
        SettingsLayout: (p: any) => p.children,
        SettingsSection: (p: any) => p.children,
        SettingsRow: (p: any) => p.children,
        Button: (p: any) => p.children,
      },
      stores: {
        favorites: {
          get value() {
            return favorites()
          },
          update(fn: (ids: string[]) => void) {
            const ids = [...favorites()]
            fn(ids)
            write(ids)
          },
        },
      },
      system: { openExternal: (url: string) => calls.push(url) },
      add: (key: string, value: unknown) => {
        registry[key] = value
      },
    })
    document.body.append(registry.panel.render({ screen }))
  })
  await tick()
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!
  return {
    button,
    settings: registry.settings,
    calls,
    emit,
    pill: (modelID?: string) =>
      registry.pill.show({
        screen: modelID ? { composer: { model: () => ({ providerID: "agentro", modelID }) } } : screen,
      }),
  }
}

test("wallet, units, switch, favorite and catalog-only media", async () => {
  const { button, calls, pill } = await mount()
  expect(pill().label).toBe("AgentRo · 4,500 Toman")
  expect(pill("one").rows[0]).toMatchObject({ icon: "check", label: "Model One" })
  expect(document.body.textContent).toContain("0.123456 USD")
  expect([...document.querySelectorAll(".ar-prices strong")].map((el) => el.textContent)).toEqual([
    "124",
    "432",
  ])
  expect(document.body.textContent).toContain("Toman per 1M tokens")
  expect(pill().rows.map((row: any) => row.icon)).toEqual(["key", "models", "refresh", "credit-card"])
  for (const action of document.querySelectorAll("button,summary"))
    expect(action.querySelector("svg")).not.toBeNull()
  expect(document.body.textContent).toContain("189 ms")
  button("Model One").click()
  expect(calls).toEqual([{ providerID: "agentro", modelID: "one" }])
  document.querySelector<HTMLButtonElement>('[aria-label="Favorite Model Two"]')!.click()
  button("Starred").click()
  expect(button("Model One")).toBeUndefined()
  expect(button("Model Two")).toBeDefined()
  button("All").click()
  expect(button("Canvas").disabled).toBe(true)
  expect(document.body.textContent).toContain("75 Toman / image")
  expect(document.body.textContent).toContain("10%")
  expect(document.body.textContent).toContain("20% (plugin)")
  button("Edit key").click()
  expect(calls).toContain("https://agentro.ir/app/keys?edit=42")
  button("Activity").click()
  expect(calls).toContain("https://agentro.ir/app/activity")
})

test("sort by TTFT and narrow by capability", async () => {
  await mount()
  const select = document.querySelector("select")!
  select.value = "Recently added"
  select.dispatchEvent(new Event("change", { bubbles: true }))
  await tick()
  expect(document.querySelector("article")?.textContent).toContain("Added to upstream catalog Nov 18, 2026")
  select.value = "First token"
  select.dispatchEvent(new Event("change", { bubbles: true }))
  expect(document.querySelector("article")?.textContent).toContain("Model Two")
  const input = document.querySelector("input")!
  input.value = "example tools"
  input.dispatchEvent(new Event("input", { bubbles: true }))
  expect(document.querySelectorAll("article")).toHaveLength(1)
  expect(document.querySelector("article")?.textContent).toContain("Model One")
})

test("hide stale credit on failure, recover on events and disable disconnected models", async () => {
  const { button, pill, emit } = await mount(true)
  button("Refresh").click()
  await tick()
  expect(pill().label).toContain("Unavailable")
  expect(document.body.textContent).not.toContain("4,500")
  emit({ data: { ...state, auth: "rejected", wallet: undefined } })
  expect(document.body.textContent).toContain("Credential rejected")
  expect(button("Model Two").disabled).toBe(true)
  emit({ data: { ...state, auth: "disconnected", wallet: undefined } })
  expect(pill().rows[0].label).toBe("Sign in with AgentRo")
  emit({ data: state })
  expect(button("Model Two").disabled).toBe(false)
})

test("usage compares UTC days, switches metrics and clears on disconnect", async () => {
  const { emit } = await mount()
  const usage = Array.from({ length: 7 }, (_, i) => ({
    date: "2026-12-" + (10 + i),
    spend: i * 20,
    requests: i,
    tokens: i * 100,
  }))
  const update = (days: typeof usage) =>
    emit({ data: { ...state, wallet: { ...state.wallet!, daily: 100, usage: days } } })
  expect(document.querySelector(".ar-usage")).toBeNull()
  update(usage)
  const chart = document.querySelector<HTMLDetailsElement>(".ar-usage")!
  chart.open = true
  expect(chart.querySelector(".ar-week strong")?.textContent).toBe("420 Toman")
  expect(chart.querySelector(".ar-limit")?.textContent).toContain("120 / 100 Toman")
  const bars = chart.querySelectorAll<HTMLButtonElement>(".ar-bars button")
  expect(bars).toHaveLength(7)
  bars[2].click()
  expect(chart.querySelector(".ar-day b")?.textContent).toBe("40 Toman")
  const switches = chart.querySelectorAll<HTMLButtonElement>(".ar-switch button")
  switches[1].click()
  expect(chart.querySelector(".ar-week strong")?.textContent).toBe("21 requests")
  switches[2].click()
  expect(chart.querySelector(".ar-day b")?.textContent).toBe("200 tokens")
  expect(chart.querySelector(".ar-week strong")?.textContent).toBe("2,100 tokens")
  update(usage.map((d) => ({ ...d, spend: 0, requests: 0, tokens: 0 })))
  expect(document.body.textContent).toContain("No requests on this key")
  expect(document.querySelector(".ar-bars")).toBeNull()
  emit({ data: { ...state, auth: "disconnected" } })
  expect(document.querySelector(".ar-usage")).toBeNull()
})

test("market ordering handles zero, unavailable data, late responses and failure", async () => {
  let finish!: () => void
  await mount(false, async ({ sort }) => {
    if (sort === "credits")
      await new Promise<void>((resolve) => {
        finish = resolve
      })
    if (sort === "trending") throw Error("offline")
    return {
      models:
        sort === "active_asc" ? [{ ...state.models[1]!, requests24h: 0 }, state.models[0]!] : state.models,
    }
  })
  const select = document.querySelector("select")!
  function change(label: string) {
    select.value = label
    select.dispatchEvent(new Event("change", { bubbles: true }))
  }
  change("Market demand")
  change("Requests ↑")
  await tick()
  finish()
  await tick()
  expect([...document.querySelectorAll(".ar-highlight")].map((e) => e.textContent)).toEqual([
    "0 requests · 24h",
    "Not reported",
  ])
  expect(document.querySelector("article")?.textContent).toContain("Model Two")
  change("Trending")
  await tick()
  expect(document.querySelector("[role=status]")?.textContent).toContain("Showing catalog order")
  expect(document.querySelector("article")?.textContent).toContain("Model One")
})

test("Settings and explorer use the same native browser sign-in and refresh", async () => {
  const { emit, button, settings, calls } = await mount()
  emit({ data: { ...state, auth: "disconnected", wallet: undefined } })
  expect(settings.title).toBe("AgentRo")
  solid.createRoot((dispose: () => void) => {
    cleanup.push(dispose)
    cleanup.push(load("solid-js/web").render(() => settings.render({}), document.body))
  })
  expect(document.querySelectorAll(".ar-login button")).toHaveLength(2)
  button("Sign in with AgentRo").click()
  await tick()
  expect(calls).toContainEqual({ integrationID: "agentro", methodID: "browser" })
  expect(calls).toContain("https://agentro.ir/oauth/authorize?test")
  expect(calls).toContainEqual({ integrationID: "agentro", attemptID: "test" })
  expect(document.querySelector(".ar-login")).toBeNull()
})
test("failed browser sign-in is recoverable and does not display the sign-in URL", async () => {
  const { emit, button } = await mount(true)
  emit({ data: { ...state, auth: "rejected", wallet: undefined } })
  button("Sign in with AgentRo").click()
  await tick()
  expect(document.body.textContent).toContain("Sign-in did not finish")
  expect(document.body.textContent).not.toContain("authorize?")
  expect(button("Sign in with AgentRo")).toBeDefined()
})

test("cancel while the browser is starting prevents opening the URL", async () => {
  const { emit, button, calls } = await mount()
  emit({ data: { ...state, auth: "disconnected", wallet: undefined } })
  button("Sign in with AgentRo").click()
  button("Cancel sign-in").click()
  await tick()
  expect(calls).toContain("cancel")
  expect(calls).not.toContain("https://agentro.ir/oauth/authorize?test")
  expect(button("Sign in with AgentRo")).toBeDefined()
})

test("new models and notices open fixed AgentRo destinations", async () => {
  const { button, calls } = await mount()
  button("New").click()
  expect(button("Canvas").disabled).toBe(true)
  expect(button("Model One")).toBeUndefined()
  for (const label of ["Image Playground", "New models", "Public notices", "My notices"])
    button(label).click()
  expect(calls).toEqual([
    "https://agentro.ir/app/playground?model=canvas",
    "https://agentro.ir/?updates=models",
    "https://agentro.ir/?updates=notices",
    "https://agentro.ir/app?updates=notices",
  ])
})
