import { Plugin } from "@opencode/plugin"
import { cache, entries, feed, page, wallet, type Catalog } from "./catalog"
import { authorize } from "./oauth"
import { inventory, options, provider } from "./provider"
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
    const stale = () => !catalog.updatedAt || Date.now() - Date.parse(catalog.updatedAt) > ttl
    async function sync() {
      try {
        const { data: rows } = feed.parse(await get("/v1/models?currency=USD", signal))
        if (!rows.length) throw new Error()
        const stats = await markets(signal).catch(() => undefined)
        signal.throwIfAborted()
        catalogError = stats ? undefined : "Live market metrics unavailable. Some figures may be stale."
        catalog = { rows, stats: stats ?? catalog.stats, updatedAt: new Date().toISOString() }
        data = entries(catalog)
        if (stats) await ctx.storage.set(key, JSON.parse(JSON.stringify(catalog))).catch(() => undefined)
      } catch {
        catalogError = "Catalog unavailable. Check your connection and refresh."
      }
    }
    // A cold, short-lived CLI process must see models on its first inventory read.
    if (!data.length) await sync()
    let allowed: Set<string> | undefined
    const visible = () => (allowed ? data.filter((e) => allowed!.has(e.model.id)) : data)
    const source = await ctx.provider.transform((editor) => {
      if (!editor.get("agentro"))
        editor.add({ info: provider(config), models: inventory(visible(), config.defaultModel) })
    })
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

    let lastSecret: string | undefined
    async function account(force: boolean): Promise<Pick<State, "auth" | "wallet" | "walletError">> {
      try {
        const connection = await ctx.integration.connection.active("agentro")
        const credential = connection && (await ctx.integration.connection.resolve(connection))
        const secret =
          credential?.type === "key"
            ? credential.key
            : credential?.type === "oauth"
              ? credential.access
              : undefined
        if (secret !== lastSecret) {
          allowed = undefined
          lastSecret = secret
        }
        if (!secret) return { auth: "disconnected" }
        const [balance, models] = await Promise.all([
          get("/v1/me/balance?currency=USD&usage=7d", signal, secret),
          force || !allowed ? get("/v1/models?currency=USD", signal, secret) : undefined,
        ])
        if (models) allowed = new Set(feed.parse(models).data.map((m) => m.id))
        return { auth: "connected", wallet: wallet(balance) }
      } catch (error) {
        if (error instanceof HTTPError && error.status === 401) return { auth: "rejected" }
        return { auth: "unavailable", walletError: "Wallet unavailable. Try refreshing." }
      }
    }

    async function read(force: boolean): Promise<State> {
      const refresh = force || stale()
      const before = allowed
      const [profile] = await Promise.all([account(refresh), refresh ? sync() : undefined])
      if ((refresh || before !== allowed) && !signal.aborted) await ctx.provider.reload()
      return JSON.parse(
        JSON.stringify({
          ...profile,
          models: visible().map((e) => e.model),
          minDiscount: config.minDiscount,
          preferences: config,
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
      refresh: async () => {
        const result = await load(true)
        await registration.events.emit("updated", { ...result })
        return result
      },
    })
    const update = async () => registration.events.emit("updated", { ...(await load()) })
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
    const timer = setInterval(() => void update().catch(() => undefined), ttl)
    return async () => {
      lifetime.abort()
      clearInterval(timer)
      await Promise.all([registration.dispose(), auth.dispose(), source.dispose()])
    }
  },
})
