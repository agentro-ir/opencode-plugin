import { Integration, Model, Provider } from "@opencode/plugin"
import { Money } from "@opencode/schema/money"
import { z } from "zod"
import type { Entry } from "./catalog"

export const options = z.object({
  mcp: z.boolean().optional(),
  routing: z.enum(["fastest", "balanced", "cheapest"]).optional(),
  minDiscount: z.int().min(0).max(100).default(0),
  zdr: z.boolean().default(false),
  maskSecrets: z.boolean().optional(),
  mediaMaxCostToman: z.int().positive().optional(),
  defaultModel: z.string().optional(),
  dailyLimitToman: z.int().positive().optional(),
  monthlyLimitToman: z.int().positive().optional(),
})
export type Options = z.infer<typeof options>
const id = Provider.ID.make("agentro")
export function provider(o: Options): Provider.Info {
  const headers: Record<string, string> = {}
  if (o.routing) headers["X-Routing-Mode"] = o.routing
  if (o.minDiscount) headers["X-Min-Discount"] = String(o.minDiscount)
  if (o.zdr) headers["X-ZDR"] = "true"
  if (o.maskSecrets) headers["X-Agentro-Mask-Secrets"] = "on"
  if (o.mediaMaxCostToman) headers["X-Agentro-Max-Cost-Toman"] = String(o.mediaMaxCostToman)
  return Provider.Info.make({
    id,
    name: "AgentRo",
    integrationID: Integration.ID.make(id),
    activation: "auto",
    package: "@opencode/ai/providers/openai-compatible",
    settings: { baseURL: "https://agentro.ir/v1" },
    headers,
  })
}

export function inventory(entries: Entry[], preferred?: string): Model.Info[] {
  const rank = (e: Entry) => Number(e.model.selectable && e.model.id === preferred)
  return entries
    .filter((e) => e.type)
    .sort((a, b) => rank(b) - rank(a))
    .map(({ model: m, type, inputs, outputs, rates }) => {
      const modelID = Model.ID.make(m.id)
      const flat = m.parameters.includes("reasoning_effort")
      const effort = flat || m.parameters.includes("reasoning")
      const variants =
        type === "chat" && effort
          ? ["low", "medium", "high"].map((level) => ({
              id: Model.VariantID.make(level),
              body: flat ? { reasoning_effort: level } : { reasoning: { effort: level } },
            }))
          : []
      return Model.Info.make({
        id: modelID,
        modelID,
        providerID: id,
        type,
        name: m.name,
        capabilities: {
          temperature:
            type === "chat" && m.parameters.length ? m.parameters.includes("temperature") : undefined,
          tools: m.features.includes("tools"),
          input: inputs,
          output: outputs,
        },
        variants,
        compatibility:
          type === "chat"
            ? {
                streamUsage: true,
                maxTokensField: m.parameters.includes("max_completion_tokens")
                  ? "max_completion_tokens"
                  : "max_tokens",
              }
            : undefined,
        limit: { context: m.context ?? 0, output: m.output ?? 0 },
        // AgentRo's created timestamp marks catalog import. Desktop hides all but
        // the latest dated model per family. Zero means the release date is unknown.
        time: { released: 0 },
        cost:
          rates && (rates.input || rates.output)
            ? [
                {
                  input: Money.USDPerMillionTokens.make(rates.input),
                  output: Money.USDPerMillionTokens.make(rates.output),
                  cache: {
                    read: Money.USDPerMillionTokens.make(rates.cache_read),
                    write: Money.USDPerMillionTokens.make(rates.cache_write),
                  },
                },
              ]
            : [],
        status: "active",
        enabled: true,
      })
    })
}
