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
      cache_read_toman: numeric,
      best_discount_pct: numeric,
      alternate: rates.optional().catch(undefined),
    }),
    media: z
      .object({ unit: z.string(), per_unit_toman: numeric, endpoint: z.string(), async: z.boolean() })
      .nullish(),
  }),
})
export const feed = z.object({ data: z.array(row) })
const metrics = z.object({
  slug: z.string(),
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

export function entries(catalog: Catalog): Entry[] {
  const stats = new Map(catalog.stats.map((m) => [m.slug, m]))
  return catalog.rows.map(({ id, agentro: m }) => {
    const s = stats.get(id)
    const p = m.pricing
    const features = m.supported_features ?? []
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
            : m.media?.endpoint === "/v1/images/generations"
              ? "image"
              : m.media?.endpoint === "/v1/audio/transcriptions"
                ? "transcription"
                : m.media?.endpoint === "/v1/audio/speech"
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
      ...(p.unit === "per_1m_tokens"
        ? {
            inputPrice: s?.input_price_per_1m_toman ?? p.input_toman,
            outputPrice: s?.output_price_per_1m_toman ?? p.output_toman,
            cachePrice: s?.cache_read_price_per_1m_toman ?? p.cache_read_toman,
          }
        : m.media
          ? {
              unitPrice: m.media.per_unit_toman,
              unit: m.media.unit.replace(/^per_/, "").replaceAll("_", " "),
            }
          : {}),
    }
    return {
      model,
      type,
      inputs: (m.input_modalities ?? ["text"]).map((i) => (i === "file" ? "pdf" : i)),
      outputs: m.output_modalities ?? ["text"],
      rates: p.unit === "per_1m_tokens" ? p.alternate : undefined,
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
