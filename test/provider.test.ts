import { test, expect } from "bun:test"
import { entries, feed, page, wallet } from "../src/catalog"
import { options, inventory, provider } from "../src/provider"
import { balance, metrics, row } from "./fixture"

function models() {
  const rows = feed.parse({ data: [row] }).data
  return entries({ rows, stats: page.parse({ data: [metrics], meta: { last_page: 1 } }).data, updatedAt: "" })
}
test("standard provider model preserves limits and maps files, effort, tools and usage", () => {
  const [m] = inventory(models())
  expect(m.limit).toEqual({ context: 1048576, output: 384000 })
  expect(m.capabilities).toMatchObject({ tools: true, input: ["text", "image", "pdf"] })
  expect(m.variants.map((v) => String(v.id))).toEqual(["low", "medium", "high"])
  expect(m.variants[1].body).toEqual({ reasoning_effort: "medium" })
  expect(m.compatibility).toMatchObject({ streamUsage: true, maxTokensField: "max_completion_tokens" })
  expect(JSON.parse(JSON.stringify(m.cost))).toEqual([
    { input: 1.234567, output: 2, cache: { read: 0.000001, write: 0.02 } },
  ])
  const legacy = models()
  delete legacy[0].rates
  expect(inventory(legacy)[0].cost).toEqual([])
})
test("non-chat inventory stays separate and nonstreaming text is browse-only", () => {
  const rows = feed.parse({
    data: ["embedding", "decisions", "video", "text"].map((modality) => ({
      ...row,
      id: modality,
      agentro: { ...row.agentro, modality, supported_features: [] },
    })),
  }).data
  const items = entries({ rows, stats: [], updatedAt: "" })
  expect(items.some((e) => e.model.selectable)).toBe(false)
  expect(inventory(items).map((m) => m.type)).toEqual(["embedding", "decision"])
})
test("routing is explicit and invalid limits fail closed", () => {
  expect(provider(options.parse({})).headers).toEqual({})
  expect(
    provider(
      options.parse({
        routing: "fastest",
        zdr: true,
        minDiscount: 20,
        maskSecrets: true,
        mediaMaxCostToman: 50,
      }),
    ).headers,
  ).toEqual({
    "X-Routing-Mode": "fastest",
    "X-ZDR": "true",
    "X-Min-Discount": "20",
    "X-Agentro-Mask-Secrets": "on",
    "X-Agentro-Max-Cost-Toman": "50",
  })
  for (const input of [{ minDiscount: 101 }, { dailyLimitToman: -5 }, { routing: "other" }])
    expect(options.safeParse(input).success).toBe(false)
})
test("wallet strips secret fields, preserves limits and rejects a different currency", () => {
  expect(wallet({ ...balance, key_prefix: "private", daily_limit_toman: 500, rpm_limit: 20 })).toEqual({
    available: 1200,
    balance: 1400,
    reserved: 200,
    spent: 30,
    limit: 1000,
    daily: 500,
    rpm: 20,
    monthly: undefined,
  })
  expect(wallet({ ...balance, alternate: { currency: "USD", available: 0.000001 } }).availableUSD).toBe(
    0.000001,
  )
  expect(() => wallet({ ...balance, currency: "other" })).toThrow()
})

test("Desktop can list every undated chat model while the preferred slug leads the inventory", () => {
  const rows = ["first", "second", "third"].map((id, i) => ({ ...row, id, created: 1700000000 + i * 86400 }))
  const items = entries({
    rows: feed.parse({
      data: rows.map((r, i) => ({
        ...r,
        agentro: { ...r.agentro, added_at: i === 0 ? 1794992425 : undefined },
      })),
    }).data,
    stats: [],
    updatedAt: "",
  })
  expect(items[0].model.addedAt).toBe(1794992425)
  expect(items[1].model.addedAt).toBeUndefined()
  for (const preferred of [undefined, "third", "missing"]) {
    const list = inventory(items, preferred)
    expect(list.map((m) => String(m.id))).toEqual(
      preferred === "third" ? ["third", "first", "second"] : ["first", "second", "third"],
    )
    expect(list.every((m) => m.enabled && m.time.released === 0)).toBe(true)
  }
})
