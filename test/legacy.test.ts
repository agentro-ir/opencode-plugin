import { test, expect } from "bun:test"
import plugin from "../src/legacy"
import terminal from "../src/terminal"
import { row } from "./fixture"

test("both host generations have server and terminal hooks", async () => {
  expect(typeof plugin.setup).toBe("function")
  expect(typeof terminal.setup).toBe("function")
  const hooks = await plugin.server({})
  expect(hooks.auth.provider).toBe("agentro")
  expect(hooks.auth.methods.map((m) => m.label)).toEqual(["browser", "API key"])
  let commands: unknown[] = []
  let message = ""
  await terminal.tui({
    command: {
      register: (fn) => {
        commands = fn()
      },
    },
    ui: {
      toast: (input) => {
        message = input.message
      },
    },
  })
  ;(commands[0] as { onSelect: () => void }).onSelect()
  expect(message).toContain("--provider agentro --method browser")
})
test("OpenCode 1 config preserves manual providers and registers only streaming chat", async () => {
  const original = globalThis.fetch
  let calls = 0
  try {
    globalThis.fetch = Object.assign(
      async () => {
        calls++
        return Response.json({
          data: [row, { ...row, id: "other", agentro: { ...row.agentro, modality: "video" } }],
        })
      },
      { preconnect: original.preconnect },
    ) as typeof fetch
    const hooks = await plugin.server({}, { routing: "fastest" })
    const manual = { provider: { agentro: { name: "Custom" } } }
    await hooks.config(manual)
    expect(calls).toBe(0)
    expect(manual.provider.agentro.name).toBe("Custom")
    const cfg = { provider: {} as Record<string, any> }
    await hooks.config(cfg)
    const info = cfg.provider.agentro
    expect(Object.keys(info.models)).toEqual([row.id])
    expect(info.options.headers["X-Routing-Mode"]).toBe("fastest")
    expect(info.models[row.id].limit.context).toBe(row.agentro.context_length)
    expect(info.models[row.id].cost.input).toBe(row.agentro.pricing.alternate.input)
  } finally {
    globalThis.fetch = original
  }
})
