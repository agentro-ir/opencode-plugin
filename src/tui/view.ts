import { mediaFacts, playgroundPath, marketFacts, highlight, type MarketSort } from "../market"
import type { Model, State } from "../types"

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 })
const toman = (value: number) => `${number.format(value)} Toman`
const facts = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" · ")

export function status(state?: State) {
  if (!state || state.auth === "disconnected") return
  if (state.auth === "rejected") return "Reconnect AgentRo"
  if (state.auth !== "connected" || !state.wallet) return "Wallet unavailable"
  const { available, limit, spent } = state.wallet
  if (limit > 0 && spent >= limit) return "Key limit reached"
  if (available <= 0) return "Add funds"
  return toman(available)
}

export function balanceReport(state: State) {
  const w = state.wallet
  if (state.auth === "disconnected" || state.auth === "rejected") {
    return "Connect AgentRo in Settings → AgentRo.\nManage keys at https://agentro.ir/app/keys"
  }
  if (state.auth !== "connected" || !w) return "Wallet unavailable. Try /agentro-refresh."
  return [
    `Available   ${toman(w.available)}`,
    ...(w.availableUSD !== undefined
      ? [`Equivalent  ${w.availableUSD.toLocaleString("en-US", { maximumFractionDigits: 6 })} USD`]
      : []),
    `Reserved    ${toman(w.reserved)}`,
    `Balance     ${toman(w.balance)}`,
    "",
    `Key spend   ${toman(w.spent)}`,
    `Key limit   ${w.limit > 0 ? toman(w.limit) : "Unlimited"}`,
    ...(w.daily !== undefined ? [`Daily cap   ${toman(w.daily)}`] : []),
    ...(w.monthly !== undefined ? [`Monthly cap ${toman(w.monthly)}`] : []),
    ...(w.rpm ? [`Rate limit  ${w.rpm} requests/min`] : []),
    "",
    "↗ Top up at https://agentro.ir/app/billing",
  ].join("\n")
}

export function market(m: Model) {
  return facts(
    m.offers === 0 && "No offers",
    m.discount !== undefined && `${m.discount}% off`,
    m.tps !== undefined && `${m.tps} tok/s`,
    m.uptime !== undefined && `${m.uptime}% uptime`,
  )
}

export function details(m: Model, state: State) {
  const prices = [
    m.inputPrice !== undefined && `Input  ${toman(m.inputPrice)}`,
    m.outputPrice !== undefined && `Output ${toman(m.outputPrice)}`,
    m.cacheWritePrice !== undefined && `Cache write ${toman(m.cacheWritePrice)}`,
    m.cachePrice !== undefined && `Cached ${toman(m.cachePrice)}`,
  ].filter(Boolean)
  return [
    facts(m.id, m.modality),
    facts(
      m.context !== undefined && `${number.format(m.context)} context`,
      m.output !== undefined && `${number.format(m.output)} max output`,
    ),
    ...mediaFacts(m),
    m.playground && "Image Playground · https://agentro.ir" + playgroundPath(m),
    m.features.join(" · "),
    m.zdr && "Zero data retention available",
    market(m),
    m.unitPrice !== undefined &&
      m.unit &&
      `${m.startingPrice ? "From " : ""}${toman(m.unitPrice)} per ${m.unit}`,
    m.ttft !== undefined && `First token ${number.format(m.ttft)} ms`,
    ...Object.values(marketFacts(m)),
    m.addedAt && "Added " + highlight(m, "recently_added"),
    prices.length > 0 && `\nPer million tokens\n${prices.join("\n")}`,
    state.minDiscount > 0 && m.selectable && `Minimum discount requested: ${state.minDiscount}%`,
    state.catalogError && "Catalog may be stale. Try /agentro-refresh.",
    !m.selectable
      ? "\nCatalog only. Unavailable in the prompt."
      : state.auth !== "connected"
        ? "\nConnect AgentRo in Settings → AgentRo."
        : `\nUse /models to select this model.`,
  ]
    .filter(Boolean)
    .join("\n")
}

function sortedMetric(m: Model, sort?: MarketSort) {
  if (sort === "discount" || sort === "discount_asc")
    return m.discount == null ? "Not reported" : number.format(m.discount) + "% off"
  if (sort === "price_asc" || sort === "price_desc" || sort === "best_price") {
    if (m.unitPrice != null) return (m.startingPrice ? "From " : "") + toman(m.unitPrice) + " / " + m.unit
    const price =
      sort === "best_price" && m.inputPrice != null && m.outputPrice != null
        ? 0.985 * m.inputPrice + 0.015 * m.outputPrice
        : (m.inputPrice ?? m.outputPrice)
    return price == null ? "Not reported" : toman(price) + " / 1M"
  }
  return highlight(m, sort)
}

export function modelOptions(models: Model[], sort?: MarketSort) {
  return models.map((m) => ({
    title: (m.selectable ? "◇ " : "▧ ") + m.name,
    value: m.id,

    description:
      sortedMetric(m, sort) ??
      (m.selectable
        ? m.offers === 0
          ? "No offers"
          : m.discount
            ? m.discount + "% off"
            : undefined
        : `${m.modality} · catalog only`),
  }))
}

export function search(models: Model[], query: string) {
  const words = query.toLowerCase().trim().split(/\s+/)
  return new Set(
    models
      .filter((m) => {
        const text = [
          m.id,
          m.name,
          m.creator,
          m.modality,
          ...m.features,
          m.endpoint,
          ...(m.operations ?? []),
          ...m.parameters,
          m.selectable ? "chat" : "catalog",
        ]
          .join(" ")
          .toLowerCase()
        return words.every((word) => text.includes(word))
      })
      .map((m) => m.id),
  )
}
