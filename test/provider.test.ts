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

test("token images require an explicit generation route and keep token pricing", () => {
  const rows = feed.parse({
    data: [undefined, "/v1/images/edits", "/v1/images/generations"].map((endpoint, i) => ({
      ...row,
      id: String(i),
      agentro: {
        ...row.agentro,
        modality: "image",
        media: endpoint ? { endpoint, unit: "per_image", per_unit_toman: 33, async: false } : undefined,
        pricing: {
          ...row.agentro.pricing,
          unit: endpoint ? "per_image" : "per_1m_tokens",
          cache_write_toman: 24,
        },
      },
    })),
  }).data
  const items = entries({ rows, stats: [{ slug: "0", playground: true }], updatedAt: "" })
  expect(items[0].model).toMatchObject({
    playground: true,
    selectable: false,
    inputPrice: 1500,
    cacheWritePrice: 24,
  })
  expect(items.map((i) => i.type)).toEqual([undefined, undefined, "image"])
  expect(inventory(items)).toEqual([])
  expect(items[2].model.imageAction).toBe("generate")
})
test("media tiers keep clip and resolution prices separate from chat", () => {
  const endpoint = "/v1/video/generations"
  const rows = feed.parse({
    data: [
      {
        ...row,
        agentro: {
          ...row.agentro,
          modality: "video",
          media: { unit: "per_generation", endpoint, async: true, per_unit_toman: 0 },
          pricing: { ...row.agentro.pricing, unit: "per_generation" },
        },
      },
    ],
  }).data
  const stats = page.parse({
    data: [
      {
        slug: row.id,
        media: {
          endpoint,
          operations: ["video"],
          by_duration: [{ seconds: 5, per_clip_toman: 42.35 }],
          by_resolution: [{ resolution: "720p", per_unit_toman: 61 }],
        },
      },
    ],
    meta: { last_page: 1 },
  }).data
  const [item] = entries({ rows, stats, updatedAt: "" })
  expect(item.type).toBeUndefined()
  expect(item.model.unitPrice).toBe(42.35)
  expect(item.model.unit).toBe("clip")
  expect(item.model.tiers).toEqual([
    { label: "720p", price: 61, unit: "generation" },
    { label: "5s", price: 42.35, unit: "clip" },
  ])
  const catalog = { rows, stats, updatedAt: "" }
  expect(entries(catalog, [...rows])[0].model.unitPrice).toBeUndefined()
  stats[0].media!.per_unit_toman = 44
  const sorted = structuredClone(rows)
  sorted[0].agentro.media!.per_unit_toman = 88
  const fresh = entries(catalog, sorted)[0].model
  expect(fresh.unitPrice).toBe(88)
  expect(fresh.tiers).toBeUndefined()
  expect(fresh.startingPrice).toBe(true)
  expect(entries({ ...catalog, stats: [] }, sorted)[0].model.startingPrice).toBe(true)
})
test("temperature support follows market parameters when available", () => {
  const rows = feed.parse({ data: [row] }).data
  const [model] = inventory(
    entries({ rows, stats: [{ slug: row.id, supported_parameters: ["temperature"] }], updatedAt: "" }),
  )
  expect(model.capabilities.temperature).toBe(true)
  expect(inventory(models())[0].capabilities.temperature).toBe(false)
})

test("media prices never mix seconds and clips or fall through to token rates", () => {
  const endpoint = "/v1/video/generations"
  for (const unit of ["per_second", "per_1m_tokens"]) {
    const rows = feed.parse({
      data: [
        {
          ...row,
          agentro: {
            ...row.agentro,
            modality: "video",
            media: { unit, endpoint, async: true, per_unit_toman: 0 },
          },
        },
      ],
    }).data
    const media = {
      endpoint,
      by_duration: [{ seconds: 4, per_clip_toman: 7 }],
      by_resolution: unit === "per_second" ? [{ resolution: "720p", per_unit_toman: 22 }] : [],
    }
    const [item] = entries({ rows, stats: [{ slug: row.id, media }], updatedAt: "" })
    expect(item.rates).toBeUndefined()
    expect(item.model.inputPrice).toBeUndefined()
    expect(item.model.startingPrice).toBe(false)
    expect(item.model.unitPrice).toBe(unit === "per_second" ? 22 : 7)
    expect(item.model.unit).toBe(unit === "per_second" ? "second" : "clip")
  }
})
