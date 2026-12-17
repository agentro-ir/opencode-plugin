import { recent } from "../src/market"
import { expect, test } from "bun:test"
import plugin from "../src/tui"
import type { Model, State } from "../src/types"
import { balanceReport, details, market, modelOptions, search, status } from "../src/tui/view"

const chat: Model = {
  id: "flash-v1",
  name: "Flash",
  creator: "Example",
  modality: "text",
  selectable: true,
  features: ["vision", "tools"],
  parameters: [],
  inputPrice: 1245.5,
  cachePrice: 0,
  ttft: 1234,
  uptime: 99.3,
  discount: 10,
  context: 128000,
  zdr: true,
}
const image: Model = {
  id: "draw",
  name: "Draw",
  creator: "Example",
  modality: "image",
  selectable: false,
  features: [],
  parameters: [],
}
const state: State = {
  models: [chat, image],
  auth: "connected",
  minDiscount: 20,
  wallet: {
    balance: 10500,
    keyID: 42,
    routing: "balanced",
    available: 10000,
    availableUSD: 0.123456,
    reserved: 500,
    spent: 300,
    limit: 0,
    monthly: 50000,
    rpm: 30,
  },
}

test("footer shows spendable funds and distinguishes key limits from an empty wallet", () => {
  expect(status(state)).toBe("10,000 Toman")
  expect(status({ ...state, wallet: { ...state.wallet!, limit: 300 } })).toBe("Key limit reached")
  expect(status({ ...state, wallet: { ...state.wallet!, available: -1 } })).toBe("Add funds")
  expect(status({ ...state, auth: "disconnected" })).toBeUndefined()
  expect(status({ ...state, auth: "rejected" })).toBe("Reconnect AgentRo")
  expect(status({ ...state, auth: "unavailable" })).toBe("Wallet unavailable")
})

test("wallet includes only present limits and hides stale balances after disconnect or rejection", () => {
  const report = balanceReport(state)
  expect(report).toContain("0.123456 USD")
  for (const field of ["10,500 Toman", "Unlimited", "50,000 Toman", "30 requests/min", "/app/billing"]) {
    expect(report).toContain(field)
  }
  expect(report).not.toContain("Daily")
  for (const auth of ["disconnected", "rejected", "unavailable"] as const) {
    expect(balanceReport({ ...state, auth })).not.toContain("10,000")
  }
})

test("catalog searches combine vendor, feature, id and modality across prompt and media models", () => {
  expect([...search(state.models, "  ViSiON EXAMPLE v1 chat ")]).toEqual(["flash-v1"])
  expect([...search(state.models, "image")]).toEqual(["draw"])
  expect([...search(state.models, " ")]).toEqual(["flash-v1", "draw"])
  expect(modelOptions(state.models)[1].description).toContain("catalog only")
  expect(details(image, state)).not.toContain("/models")
  expect(market(image)).toBe("")
})

test("model details keep zero prices, units, routing preference and stale-catalog warning distinct", () => {
  const report = details(chat, { ...state, catalogError: "offline" })
  for (const field of [
    "128,000 context",
    "1,234 ms",
    "10% off",
    "20%",
    "Per million tokens",
    "1,245.5 Toman",
    "0 Toman",
    "/models",
    "/agentro-refresh",
  ]) {
    expect(report).toContain(field)
  }
  expect(report).not.toContain("Output")
  expect(details(chat, { ...state, auth: "disconnected" })).toContain("Connect AgentRo")
})

test("terminal registers the native slots and commands, changes a variant and unsubscribes", async () => {
  const commands = new Map<string, () => Promise<void>>()
  const slots: string[] = []
  const messages: string[] = []
  const variants: (string | undefined)[] = []
  let disposed = false
  let choice: string | undefined
  const host = {
    client: {
      rpc: () => ({
        sort: async ({ sort }: { sort: string }) => {
          expect(sort).toBe("credits")
          choice = chat.id
          return { models: [{ ...chat, usageRank: 1 }] }
        },
        list: async () => state,
        refresh: async () => ({ ...state, catalogError: "offline" }),
        events: {
          on: () => () => {
            disposed = true
          },
        },
      }),
    },
    keymap: {
      layer(
        factory: () => { commands: { title: string; slash: { name: string }; run: () => Promise<void> }[] },
      ) {
        for (const command of factory().commands) {
          expect(command.title).toMatch(/^[◇◈⚙↻◫] /)
          commands.set(command.slash.name, command.run)
        }
      },
    },
    ui: {
      slot: ({ append }: { append: string }) => slots.push(append),
      model: {
        current: () => ({ providerID: "agentro", modelID: chat.id }),
        variant: { list: () => ["high"], set: (v?: string) => variants.push(v) > 0 },
      },
      toast: { show: ({ message }: { message: string }) => messages.push(message) },
      dialog: {
        select: async () => choice,
        show: (render: unknown) => {
          expect(typeof render).toBe("function")
          messages.push("report")
        },
      },
    },
  }
  const cleanup = await plugin.setup(host as unknown as Parameters<typeof plugin.setup>[0])
  try {
    expect(slots).toEqual(["prompt.footer.status", "home.footer.status", "sidebar.content"])
    await commands.get("agentro-balance")!()
    expect(messages.pop()).toBe("report")
    await commands.get("agentro-updates")!()
    expect(messages.pop()).toBe("report")
    await commands.get("agentro-key")!()
    expect(messages.pop()).toBe("report")
    choice = "credits"
    await commands.get("agentro-sort")!()
    expect(messages.pop()).toBe("report")
    choice = chat.id
    await commands.get("agentro")!()
    expect(messages.pop()).toBe("report")
    for (choice of ["high", undefined, ""]) await commands.get("agentro-variant")!()
    expect(variants).toEqual(["high", undefined])
    await commands.get("agentro-refresh")!()
    expect(messages.pop()).toContain("refresh failed")
  } finally {
    await cleanup?.()
  }
  expect(disposed).toBe(true)
})

test("market descriptions keep zero values and distinguish missing scores", () => {
  expect(modelOptions([{ ...chat, discount: 0 }], "discount_asc")[0]?.description).toBe("0% off")
  expect(modelOptions([chat], "intelligence")[0]?.description).toBe("Not reported")
  expect(modelOptions([{ ...chat, inputPrice: 100, outputPrice: 300 }], "best_price")[0]?.description).toBe(
    "103 Toman / 1M",
  )
})

test("recent listings exclude future, unavailable and old models", () => {
  const now = 1800000000
  for (const [age, offers, expected] of [
    [-1, 1, false],
    [0, 0, false],
    [30 * 86400, 1, true],
    [30 * 86400 + 1, 1, false],
  ] as const)
    expect(recent({ ...chat, addedAt: now - age, offers }, now * 1000)).toBe(expected)
})
