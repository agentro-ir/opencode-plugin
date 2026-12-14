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

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 })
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
