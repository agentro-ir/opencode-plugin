import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { entries, feed } from "../src/catalog"
import { row } from "./fixture"

const code = readFileSync(new URL("../dist/desktop/init.js", import.meta.url), "utf8")
const model = entries({ rows: feed.parse({ data: [row] }).data, stats: [], updatedAt: "" })[0].model
async function mount(extra = 0, imageTools = true, auth = "connected", mediaMaxCostToman?: number) {
  const calls: string[] = []
  const signals = () => ({ Connect: (_: Function) => {}, Fire: () => {}, Version: () => 1 })
  const ctx: any = {
    CreateSignal: signals,
    CreateEditor: () => ({ Text: () => "", Changed: signals() }),
    Disposing: signals(),
  }
  for (const name of ["Panel", "Command", "SettingsPage", "ComposerPill"])
    ctx["Add" + name] = (spec: unknown) => (ctx[name] = spec)
  let stars: string[] = []
  let online = true
  const services: any = {
    Store: {
      Value: () => ({ Get: () => stars, Set: (next: string[]) => (stars = next), Changed: signals() }),
    },
    Servers: { Current: () => "local", Changed: signals() },
    Server: {
      OnEvent: signals,
      RpcAsync: async (_: string, method: string) =>
        method === "notices"
          ? {
              ok: true,
              json: {
                output: {
                  items: [
                    {
                      title: "New catalog",
                      text: "A new model is available.",
                      kind: "feature",
                      date: "2026-12-17",
                      url: "https://agentro.ir/models",
                      label: "Browse models",
                    },
                  ],
                },
              },
            }
          : {
              ok: online,
              json: {
                output: {
                  auth,
                  preferences: { imageTools, mediaMaxCostToman },
                  models: [
                    model,
                    ...Array.from({ length: extra }, (_, i) => ({
                      ...model,
                      id: "chat-" + i,
                      name: "Chat " + i,
                    })),
                    {
                      ...model,
                      id: "image",
                      name: "Canvas",
                      imageAction: "edit",
                      endpoint: "/v1/images/edits",
                      unitPrice: 15,
                      unit: "image",
                      modality: "image",
                      selectable: false,
                      playground: true,
                    },
                  ],
                  wallet: {
                    available: 1500,
                    spent: 3,
                    balance: 1500,
                    reserved: 0,
                    limit: 0,
                    usage: [{ date: "2026-12-17", spend: 4, requests: 2, tokens: 17 }],
                  },
                },
              },
            },
    },
    Composer: {
      Model: () => null,
      Active: () => true,
      Text: () => "Existing draft",
      InsertText: (s: string) => calls.push(s),
      Focus: () => {},
      SetModel: (p: string, m: string) => calls.push(p + "/" + m),
    },
    System: { OpenExternal: (s: string) => calls.push(s), Now: Date.now },
    Layout: { OpenPanel: (s: string) => calls.push(s) },
  }
  ctx.GetService = (name: string) => services[name]
  const ui = new Proxy({} as any, {
    get: (_, key) => (props: any, children: any[]) =>
      key === "text" ? { text: props } : { ...props, children },
  })
  const mod: any = {}
  const task = { spawn: (fn: Function) => void fn(), wait: () => new Promise(() => {}) }
  new Function("module", "require", "task", code)(
    mod,
    (id: string) => (id === "@opencode/plugin" ? { defineWindow: (fn: Function) => fn } : ui),
    task,
  )
  mod.exports(ctx)
  await Bun.sleep(0)
  function flat(node: any): any[] {
    return node ? [node, ...(node.children ?? []).flatMap(flat)] : []
  }
  const find = (label: string) => flat(ctx.Panel.render()).find((n) => n.text === label)
  return {
    ctx,
    calls,
    find,
    click: (label: string) => find(label).onPress(),
    offline: () => (online = false),
  }
}
test("native Desktop loads the released entry and switches only chat models", async () => {
  const { find, click, calls, ctx } = await mount()
  expect(ctx.ComposerPill.show().label).toBe("AgentRo · 1,500 Toman")
  expect(
    find("Available balance · v" + JSON.parse(readFileSync("package.json", "utf8")).version),
  ).toBeDefined()
  click("Use model")
  expect(calls).toEqual(["agentro/" + model.id])
  click("☆")
  click("Starred")
  expect(find("1 model")).toBeDefined()
  click("All")
  click("Images")
  expect(find("1 model")).toBeDefined()
  click("Draft edit")
  expect(calls.at(-1)).toStartWith(" Use agentro_image with image to edit")
  expect(calls).toHaveLength(2)
  click("Updates")
  await Bun.sleep(0)
  expect(find("A new model is available.")).toBeDefined()
  click("Browse models")
  expect(calls.at(-1)).toBe("https://agentro.ir/models")
  click("My notices ↗")
  expect(calls.at(-1)).toBe("https://agentro.ir/app?updates=notices")
})
test("native usage metric changes and stale account data clears on failure", async () => {
  const { click, find, offline, ctx } = await mount()
  click("Wallet")
  click("Tokens")
  expect(find("Total · 17 tokens")).toBeDefined()
  offline()
  click("Refresh")
  await Bun.sleep(0)
  expect(ctx.ComposerPill.show().label).toBe("AgentRo")
  expect(find("Total · 17 tokens")).toBeUndefined()
})

test("native catalog pages keep the final row reachable and reset on filter changes", async () => {
  const { click, find } = await mount(16)
  expect(find("1 / 2")).toBeDefined()
  expect(find("Chat 15")).toBeUndefined()
  click("›")
  expect(find("Chat 15")).toBeDefined()
  expect(find("›").disabled).toBe(true)
  click("All")
  expect(find("1 / 2")).toBeDefined()
  expect(find("‹").disabled).toBe(true)
})
test("unregistered image tools leave media browse-only", async () => {
  const { find, click } = await mount(0, false)
  click("Images")
  expect(find("Draft edit")).toBeUndefined()
  expect(find("Catalog only").disabled).toBe(true)
})
test("image drafting is disabled without a connection or with a hard media cap", async () => {
  for (const panel of [await mount(0, true, "disconnected"), await mount(0, true, "connected", 100)]) {
    panel.click("Images")
    expect(panel.find("Draft edit").disabled).toBe(true)
  }
})
