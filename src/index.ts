import { guardImageGeneration, imageTool } from "./images"
import { publicNotices } from "./notices"
import { Mcp } from "@opencode/schema/mcp"
import { z } from "zod"
import { Plugin } from "@opencode/plugin"
import { cache, entries, feed, page, wallet, type Catalog } from "./catalog"
import { authorize } from "./oauth"
import { inventory, options, provider } from "./provider"
import { marketSorts } from "./market"
import { AgentRo } from "./rpc"
import type { State } from "./types"

const key = "catalog-v2"
const ttl = 15 * 60_000
class HTTPError extends Error {
  constructor(readonly status: number) {
    super("AgentRo returned " + status)
  }
}

async function get(path: string, signal: AbortSignal, secret?: string) {
  const res = await fetch("https://agentro.ir" + path, {
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    headers: secret ? { Authorization: "Bearer " + secret } : {},
  })
  if (!res.ok) throw new HTTPError(res.status)
  return res.json()
}

async function markets(signal: AbortSignal) {
  const read = async (n: number) =>
    page.parse(await get("/api/models?sort=name_asc&per_page=100&page=" + n, signal))
  const first = await read(1)
  const result = first.data
  for (let n = 2; n <= first.meta.last_page; n += 3) {
    const pages = await Promise.all(
      Array.from({ length: Math.min(3, first.meta.last_page - n + 1) }, (_, i) => read(n + i)),
    )
    for (const part of pages) result.push(...part.data)
  }
  return result
}

export default Plugin.define({
  id: "agentro",
  async setup(ctx) {
    const config = options.parse(ctx.options)
    const lifetime = new AbortController()
    const { signal } = lifetime
    const saved = cache.safeParse(await ctx.storage.get(key).catch(() => undefined))
    let catalog: Catalog = saved.data ?? { rows: [], stats: [], updatedAt: "" }
    let data = entries(catalog)
    let catalogError: string | undefined
    let retryAt = 0
    const stale = () =>
      retryAt
        ? Date.now() >= retryAt
        : !catalog.updatedAt || Date.now() - Date.parse(catalog.updatedAt) >= ttl
    async function sync() {
      try {
        const { data: rows } = feed.parse(await get("/v1/models?currency=USD", signal))
        if (!rows.length) throw new Error()
        const stats = await markets(signal).catch(() => undefined)
        signal.throwIfAborted()
        retryAt = stats ? 0 : Date.now() + 60_000
        catalogError = stats ? undefined : "Live market metrics unavailable. Some figures may be stale."
        catalog = {
          rows,
          stats:
            stats ??
            catalog.stats.map(
              ({
                input_price_per_1m_toman,
                output_price_per_1m_toman,
                cache_read_price_per_1m_toman,
                media,
                ...facts
              }) => ({
                ...facts,
                media: media && {
                  endpoint: media.endpoint,
                  operations: media.operations,
                  durations: media.durations,
                },
              }),
            ),
          updatedAt: stats ? new Date().toISOString() : catalog.updatedAt,
        }
        data = entries(catalog)
        if (stats) await ctx.storage.set(key, JSON.parse(JSON.stringify(catalog))).catch(() => undefined)
      } catch {
        retryAt = Date.now() + 60_000
        catalogError = "Catalog unavailable. Check your connection and refresh."
      }
    }
    // A cold, short-lived CLI process must see models on its first inventory read.
    if (!data.length) await sync()
    // Key-scoped ranks can differ from public ranks. Keep them out of persistent storage.
    let scoped: Catalog["rows"] | undefined
    let paired = false
    const visible = () =>
      scoped ? (paired ? entries({ ...catalog, rows: scoped }) : entries(catalog, scoped)) : data
    const source = await ctx.provider.transform((editor) => {
      if (!editor.get("agentro"))
        editor.add({ info: provider(config), models: inventory(visible(), config.defaultModel) })
    })
    const mcp = config.mcp
      ? await ctx.mcp.transform((editor) => {
          const url = "https://mcp.agentro.ir/"
          if (
            editor.get("agentro") ||
            editor
              .list()
              .some(
                ([, server]) =>
                  server.type === "remote" && server.url.replace(/\/+$/, "") === "https://mcp.agentro.ir",
              )
          )
            return
          editor.set(
            "agentro",
            Mcp.RemoteConfig.make({
              type: "remote",
              url,
              oauth: Mcp.OAuthConfig.make({ scope: "catalog:read account:read" }),
            }),
          )
        })
      : undefined
    const auth = await ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID: "agentro",
        method: { type: "oauth", id: "browser", label: "Sign in with AgentRo · create an OpenCode key" },
        authorize: () => authorize(config, signal),
      })
      editor.method.update({
        integrationID: "agentro",
        method: { type: "key", label: "AgentRo API key (agr_live_…)" },
      })
      editor.update("agentro", (entry) => {
        entry.name = "AgentRo"
      })
    })

    async function activeSecret() {
      const connection = await ctx.integration.connection.active("agentro")
      const credential = connection && (await ctx.integration.connection.resolve(connection))
      return credential?.type === "key"
        ? credential.key
        : credential?.type === "oauth"
          ? credential.access
          : undefined
    }
    let lastSecret: string | undefined
    async function account(force: boolean): Promise<Pick<State, "auth" | "wallet" | "walletError">> {
      try {
        const secret = await activeSecret()
        if (secret !== lastSecret) {
          scoped = undefined
          lastSecret = secret
        }
        if (!secret) return { auth: "disconnected" }
        const [balance, models] = await Promise.all([
          get("/v1/me/balance?currency=USD&usage=7d", signal, secret),
          force || !scoped ? get("/v1/models?currency=USD", signal, secret) : undefined,
        ])
        if (models) scoped = feed.parse(models).data
        return { auth: "connected", wallet: wallet(balance) }
      } catch (error) {
        if (error instanceof HTTPError && error.status === 401) return { auth: "rejected" }
        return { auth: "unavailable", walletError: "Wallet unavailable. Try refreshing." }
      }
    }

    async function read(force: boolean): Promise<State> {
      const refresh = force || stale()
      const before = scoped
      const [profile] = await Promise.all([account(refresh), refresh ? sync() : undefined])
      if (refresh || before !== scoped) paired = refresh && !catalogError && before !== scoped
      if ((refresh || before !== scoped) && !signal.aborted) await ctx.provider.reload()
      return JSON.parse(
        JSON.stringify({
          ...profile,
          models: visible().map((e) => e.model),
          minDiscount: config.minDiscount,
          preferences: { ...config, imageTools: images !== undefined },
          updatedAt: catalog.updatedAt || undefined,
          catalogError,
        }),
      )
    }
    let pending: Promise<State> | undefined
    function load(force = false): Promise<State> {
      if (pending) return force ? pending.then(() => load(true)) : pending
      pending = read(force).finally(() => {
        pending = undefined
      })
      return pending
    }
    const registration = await ctx.rpc.register(AgentRo, {
      list: () => load(),
      notices: async () => ({ items: publicNotices(await get("/updates.json", signal)) }),
      async sort(input) {
        const { sort } = z.object({ sort: z.enum(Object.values(marketSorts)) }).parse(input)
        const secret = await activeSecret()
        const rows = feed.parse(await get("/v1/models?currency=USD&sort=" + sort, signal, secret)).data
        if (secret !== (await activeSecret())) throw Error("Connection changed")
        return JSON.parse(JSON.stringify({ models: entries(catalog, rows).map((e) => e.model) }))
      },
      refresh: async () => {
        const result = await load(true)
        await registration.events.emit("updated", { ...result })
        return result
      },
    })
    const update = async () => registration.events.emit("updated", { ...(await load()) })
    const guard = await ctx.permission.hook("evaluate", guardImageGeneration)
    const tool = imageTool(ctx, { secret: activeSecret, get, refresh: update, signal, config })
    const images =
      config.imageTools !== false && ctx.tool && ctx.session?.form
        ? await ctx.tool.transform((editor) => {
            editor.add(tool)
          })
        : undefined
    async function watchCredentials() {
      const changes = ctx.event.subscribe({ types: ["credential.updated", "credential.switched"], signal })
      for await (const change of changes) {
        if (change.data.integrationID !== "agentro") continue
        await pending?.catch(() => undefined)
        if (!signal.aborted) await update().catch(() => undefined)
      }
    }
    void watchCredentials().catch(() => undefined)
    void update().catch(() => undefined)
    const timer = setInterval(() => {
      if (stale()) void update().catch(() => undefined)
    }, 60_000)
    return async () => {
      lifetime.abort()
      clearInterval(timer)
      await Promise.all([
        registration.dispose(),
        auth.dispose(),
        source.dispose(),
        mcp?.dispose(),
        images?.dispose(),
        guard.dispose(),
      ])
    }
  },
})
