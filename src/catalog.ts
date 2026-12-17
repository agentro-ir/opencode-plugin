import { imageOperation } from "./image-model"
import { z } from "zod"
import type { Model, Wallet } from "./types"

const strings = z.array(z.string())
const numeric = z.number()
const optional = numeric.nullish()
const rates = z.object({
  currency: z.literal("USD"),
  input: numeric.nonnegative(),
  output: numeric.nonnegative(),
  cache_read: numeric.nonnegative(),
  cache_write: numeric.nonnegative(),
})
const row = z.object({
  id: z.string().min(1),
  created: z.int(),
  agentro: z.object({
    added_at: z.int().positive().max(8640000000000).optional().catch(undefined),
    usage_rank: z.int().positive().nullish(),
    requests_24h: z.int().nonnegative().nullish(),
    active_offers: z.int().nonnegative().nullish(),
    intelligence_index: optional,
    trending_score: optional,
    display_name: z.string(),
    creator: z.string(),
    modality: z.string(),
    operations: strings.nullish().catch(undefined),
    aspect_ratios: strings.nullish().catch(undefined),
    resolutions: strings.nullish().catch(undefined),
    input_modalities: strings.nullish(),
    output_modalities: strings.nullish(),
    supported_features: strings.nullish(),
    context_length: z.int(),
    max_output_tokens: z.int(),
    zdr_available: z.boolean(),
    pricing: z.object({
      currency: z.literal("IRT"),
      unit: z.string(),
      input_toman: numeric,
      output_toman: numeric,
      cache_write_toman: numeric.nonnegative().nullish().catch(undefined),
      cache_read_toman: numeric,
      best_discount_pct: numeric,
      alternate: rates.optional().catch(undefined),
    }),
    media: z
      .object({
        unit: z.string(),
        per_unit_toman: numeric,
        unit_seconds: z.int().positive().optional().catch(undefined),
        endpoint: z.string(),
        async: z.boolean(),
      })
      .nullish(),
  }),
})
export const feed = z.object({ data: z.array(row) })
const metrics = z.object({
  slug: z.string(),
  playground: z.boolean().nullish().catch(undefined),
  discount_sparkline: z.array(numeric.min(0).max(100)).max(16).nullish().catch(undefined),
  cache_hit_rate_pct: optional.catch(undefined),
  media: z
    .object({
      endpoint: z.string(),
      per_unit_toman: numeric.nonnegative().optional(),
      operations: strings.nullish(),
      durations: z.array(z.int().positive()).nullish(),
      by_resolution: z
        .array(z.object({ resolution: z.string(), per_unit_toman: numeric.nonnegative() }))
        .nullish(),
      by_duration: z
        .array(z.object({ seconds: z.int().positive(), per_clip_toman: numeric.nonnegative() }))
        .nullish(),
    })
    .nullish()
    .catch(undefined),
  supported_parameters: strings.nullish(),
  ttft_p50_ms: optional,
  tps_p50: optional,
  uptime_pct: optional,
  input_price_per_1m_toman: optional,
  output_price_per_1m_toman: optional,
  cache_read_price_per_1m_toman: optional,
})
export const page = z.object({
  data: z.array(metrics),
  meta: z.object({ last_page: z.int().min(1).max(100) }),
})
export type Catalog = { rows: z.infer<typeof row>[]; stats: z.infer<typeof metrics>[]; updatedAt: string }
export const cache = z.object({
  rows: feed.shape.data.nonempty(),
  stats: page.shape.data,
  updatedAt: z.iso.datetime(),
})

export interface Entry {
  model: Model
  type?: string
  inputs: string[]
  outputs: string[]
  rates?: z.infer<typeof rates>
}

// The gateway truncates to whole Toman. Only refine a matching quote with market decimals.
function tokenPrice(whole: number, detailed?: number | null) {
  return detailed != null && Math.floor(detailed) === whole ? detailed : whole
}

export function entries(catalog: Catalog, rows = catalog.rows): Entry[] {
  const stats = new Map(catalog.stats.map((m) => [m.slug, m]))
  return rows.map(({ id, agentro: m }) => {
    const s = stats.get(id)
    const p = m.pricing
    const features = m.supported_features ?? []
    const endpoint = m.media?.endpoint
    // Scoped and sorted rows can be newer than the market snapshot. Zero is
    // also used for tier-only media, where there is no base quote to compare.
    const base = m.media?.per_unit_toman
    const capabilities = s?.media?.endpoint === endpoint ? s?.media : undefined
    const media =
      capabilities && (capabilities.per_unit_toman ?? 0) === base && (base !== 0 || rows === catalog.rows)
        ? capabilities
        : undefined
    const unit = m.media?.unit.replace(/^per_/, "").replaceAll("_", " ") || "unit"
    const tiers = [
      ...(media?.by_resolution ?? []).map((t) => ({ label: t.resolution, price: t.per_unit_toman, unit })),
      ...(media?.by_duration ?? []).map((t) => ({
        label: t.seconds + "s",
        price: t.per_clip_toman,
        unit: "clip",
      })),
    ].filter((t) => t.price > 0)
    // Duration tiers quote whole clips. Compare only prices in the same unit.
    const perClip =
      !!media?.by_duration?.length && (unit === "generation" || (!base && !media.by_resolution?.length))
    const displayUnit = perClip ? "clip" : unit
    const prices = tiers
      .filter((t) => t.unit === displayUnit || (perClip && t.unit === "generation"))
      .map((t) => t.price)
    if (base && base > 0) prices.push(base)
    const tokenPriced = !m.media && p.unit === "per_1m_tokens"
    const quote = rows === catalog.rows ? s : undefined
    const selectable =
      m.modality === "text" &&
      features.includes("streaming") &&
      m.context_length > 0 &&
      m.max_output_tokens > 0
    const type = selectable
      ? "chat"
      : m.modality === "embedding"
        ? "embedding"
        : m.modality === "decisions"
          ? "decision"
          : m.media?.async
            ? undefined
            : endpoint === "/v1/images/generations"
              ? "image"
              : endpoint === "/v1/audio/transcriptions"
                ? "transcription"
                : endpoint === "/v1/audio/speech"
                  ? "speech"
                  : undefined
    const model: Model = {
      id,
      addedAt: m.added_at,
      name: m.display_name || id,
      creator: m.creator,
      modality: m.modality,
      selectable,
      features,
      parameters: s?.supported_parameters ?? [],
      endpoint: endpoint ?? undefined,
      async: m.media?.async,
      playground: m.modality === "image" && s?.playground === true,
      operations: m.operations ?? capabilities?.operations ?? undefined,
      ratios: m.aspect_ratios ?? undefined,
      resolutions: m.resolutions ?? undefined,
      durations: capabilities?.durations ?? undefined,
      tiers: tiers.length ? tiers : undefined,
      discounts: s?.discount_sparkline ?? undefined,
      cacheHit: s?.cache_hit_rate_pct ?? undefined,
      context: m.context_length || undefined,
      output: m.max_output_tokens || undefined,
      discount: p.best_discount_pct,
      zdr: m.zdr_available,
      uptime: s?.uptime_pct ?? undefined,
      ttft: s?.ttft_p50_ms ?? undefined,
      tps: s?.tps_p50 ?? undefined,
      offers: m.active_offers ?? undefined,
      usageRank: m.usage_rank ?? undefined,
      requests24h: m.requests_24h ?? undefined,
      intelligence: m.intelligence_index ?? undefined,
      trend: m.trending_score ?? undefined,
      ...(tokenPriced
        ? {
            inputPrice: tokenPrice(p.input_toman, quote?.input_price_per_1m_toman),
            outputPrice: tokenPrice(p.output_toman, quote?.output_price_per_1m_toman),
            cacheWritePrice: p.cache_write_toman || undefined,
            cachePrice: tokenPrice(p.cache_read_toman, quote?.cache_read_price_per_1m_toman),
          }
        : m.media
          ? {
              startingPrice: !media || new Set(prices).size > 1,
              unitPrice: prices.length ? Math.min(...prices) : undefined,
              unit:
                m.media.unit_seconds && !tiers.length
                  ? displayUnit + " (" + m.media.unit_seconds + "s)"
                  : displayUnit,
            }
          : {}),
    }
    // Only the key-scoped gateway quote can authorize a draft. Public tiers can be stale.
    if (m.modality === "image")
      model.imageAction = imageOperation({
        ...model,
        operations: m.operations ?? undefined,
        unitPrice: base,
        inputPrice: tokenPriced ? p.input_toman : undefined,
        outputPrice: tokenPriced ? p.output_toman : undefined,
      })
    return {
      model,
      type,
      inputs: (m.input_modalities ?? ["text"]).map((i) => (i === "file" ? "pdf" : i)),
      outputs: m.output_modalities ?? ["text"],
      rates: tokenPriced ? p.alternate : undefined,
    }
  })
}

const usage = z
  .array(
    z.object({
      date: z.iso.date(),
      spend_toman: z.int().nonnegative(),
      requests: z.int().nonnegative(),
      tokens: z.int().nonnegative(),
    }),
  )
  .length(7)
  .refine((days) => days.every((day, i) => Date.parse(day.date) === Date.parse(days[0].date) + i * 86400000))
const balance = z.object({
  usage: usage.optional().catch(undefined),
  currency: z.literal("IRT"),
  key_id: z.int().positive().optional(),
  routing_mode: z.string().optional(),
  zdr_only: z.boolean().optional(),
  min_discount_pct: z.int().optional(),
  account_zdr_only: z.boolean().optional(),
  account_min_discount_pct: z.int().optional(),
  balance_toman: z.int(),
  alternate: z
    .object({ currency: z.literal("USD"), available: numeric })
    .optional()
    .catch(undefined),
  reserved_toman: z.int(),
  available_toman: z.int(),
  spend_limit_toman: z.int(),
  spent_toman: z.int(),
  daily_limit_toman: z.int().optional(),
  monthly_limit_toman: z.int().optional(),
  rpm_limit: z.int().optional(),
})
export function wallet(value: unknown): Wallet {
  const b = balance.parse(value)
  return {
    ...(b.key_id
      ? {
          keyID: b.key_id,
          usage: b.usage?.map(({ date, spend_toman, requests, tokens }) => ({
            date,
            spend: spend_toman,
            requests,
            tokens,
          })),
          routing: b.routing_mode,
          zdr: b.zdr_only,
          minDiscount: b.min_discount_pct,
          accountZdr: b.account_zdr_only,
          accountDiscount: b.account_min_discount_pct,
        }
      : {}),
    balance: b.balance_toman,
    ...(b.alternate ? { availableUSD: b.alternate.available } : {}),
    reserved: b.reserved_toman,
    available: b.available_toman,
    spent: b.spent_toman,
    limit: b.spend_limit_toman,
    daily: b.daily_limit_toman,
    monthly: b.monthly_limit_toman,
    rpm: b.rpm_limit,
  }
}
