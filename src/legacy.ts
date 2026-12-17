// OpenCode 1 discovers a server plugin through the ./server export.
import plugin from "./index"
import { entries, feed } from "./catalog"
import { authorize } from "./oauth"
import { options, provider } from "./provider"

interface LegacyConfig {
  provider?: Record<string, unknown>
}
export default {
  ...plugin,
  async server(_input: unknown, raw?: unknown) {
    const config = options.parse(raw ?? {})
    return {
      auth: {
        provider: "agentro",
        methods: [
          {
            type: "oauth",
            label: "browser",
            async authorize() {
              const attempt = await authorize(config, new AbortController().signal)
              return {
                url: attempt.url,
                instructions: attempt.instructions,
                method: "auto",
                async callback() {
                  try {
                    return { type: "success", key: (await attempt.callback).access }
                  } catch {
                    return { type: "failed" }
                  }
                },
              }
            },
          },
          { type: "api", label: "API key" },
        ],
      },
      async config(cfg: LegacyConfig) {
        if (cfg.provider?.agentro) return
        const models: Record<string, unknown> = {}
        try {
          const response = await fetch("https://agentro.ir/v1/models?currency=USD", {
            signal: AbortSignal.timeout(8000),
            redirect: "error",
          })
          if (!response.ok) return
          const rows = feed.parse(await response.json()).data
          for (const { model: m, inputs, outputs, rates } of entries({ rows, stats: [], updatedAt: "" })) {
            if (!m.selectable) continue
            models[m.id] = {
              name: m.name,
              limit: { context: m.context, output: m.output },
              tool_call: m.features.includes("tools"),
              reasoning: m.features.includes("reasoning"),
              attachment: inputs.includes("image") || inputs.includes("pdf"),
              modalities: { input: inputs, output: outputs },
              cost: rates && {
                input: rates.input,
                output: rates.output,
                cache_read: rates.cache_read,
                cache_write: rates.cache_write,
              },
            }
          }
        } catch {
          return
        }
        cfg.provider ??= {}
        cfg.provider.agentro = {
          npm: "@ai-sdk/openai-compatible",
          name: "AgentRo",
          options: { baseURL: "https://agentro.ir/v1", headers: provider(config).headers },
          models,
        }
      },
    }
  },
}
