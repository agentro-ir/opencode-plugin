import { money } from "./money"
import type { Model } from "./types"

export const marketSorts = {
  "Best price": "best_price",
  "Price ↑": "price_asc",
  "Price ↓": "price_desc",
  "Discount ↓": "discount",
  "Discount ↑": "discount_asc",
  "Recently added": "recently_added",
  Trending: "trending",
  "Requests ↓": "active",
  "Requests ↑": "active_asc",
  "Market demand": "credits",
  "Offers ↓": "sellers",
  "Offers ↑": "sellers_asc",
  "Intelligence ↓": "intelligence",
  "Intelligence ↑": "intelligence_asc",
  "Name A–Z": "name_asc",
} as const
export type MarketSort = (typeof marketSorts)[keyof typeof marketSorts]

const format =
  typeof Intl === "undefined"
    ? { format: (v: number) => String(v) }
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 })
export function marketFacts(m: Model) {
  return {
    credits: m.usageRank == null ? undefined : "Demand #" + format.format(m.usageRank),
    active:
      m.requests24h == null
        ? undefined
        : format.format(m.requests24h) + (m.requests24h === 1 ? " request" : " requests") + " · 24h",
    sellers:
      m.offers == null
        ? undefined
        : format.format(m.offers) + (m.offers === 1 ? " active offer" : " active offers"),
    intelligence: m.intelligence == null ? undefined : "Intelligence " + format.format(m.intelligence),
    trending: m.trend == null ? undefined : "Trend " + format.format(m.trend),
  }
}

export function highlight(m: Model, sort?: MarketSort) {
  if (!sort) return
  const key = sort.replace(/_asc$/, "")
  const facts = marketFacts(m)
  if (key === "recently_added")
    return m.addedAt
      ? new Date(m.addedAt * 1000).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" })
      : "Date unavailable"
  if (Object.hasOwn(facts, key)) return facts[key as keyof typeof facts] ?? "Not reported"
}

export function recent(m: Model, now = Date.now()) {
  const age = now / 1000 - (m.addedAt ?? 0)
  return m.addedAt != null && age >= 0 && age <= 30 * 86400 && m.offers !== 0
}
export function playgroundPath(m: Model) {
  return "/app/playground?model=" + encodeURIComponent(m.id)
}
export function mediaFacts(m: Model) {
  return [
    m.endpoint && m.endpoint + (m.async ? " · async" : ""),
    m.operations?.join(" · "),
    m.ratios?.length && "Aspect ratios · " + m.ratios.join(", "),
    m.resolutions?.length && "Resolutions · " + m.resolutions.join(", "),
    m.durations?.length && "Durations (seconds) · " + m.durations.join(", "),
    ...(m.tiers ?? []).map((t) => t.label + " · " + money(t.price) + " / " + t.unit),
    m.cacheHit != null && "Cache hit rate · " + format.format(m.cacheHit) + "%",
  ].filter(Boolean)
}

export const order = {
  Catalog: () => 0,
  "Lowest input price": (m: Model) => m.inputPrice ?? Infinity,
  "Lowest output price": (m: Model) => m.outputPrice ?? Infinity,
  "First token": (m: Model) => m.ttft ?? Infinity,
  Throughput: (m: Model) => -(m.tps ?? -Infinity),
  Uptime: (m: Model) => -(m.uptime ?? -Infinity),
  Context: (m: Model) => -(m.context ?? -Infinity),
}
