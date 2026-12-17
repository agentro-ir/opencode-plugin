import { expect, test } from "bun:test"
import plugin from "../src"
import { row, metrics, balance } from "./fixture"
import type { State } from "../src/types"

test("credential switches filter inventory, stale catalogs survive and RPC/storage exclude secrets", async () => {
  const usage = Array.from({ length: 7 }, (_, i) => ({
    date: "2026-12-" + (10 + i),
    spend_toman: i * 20,
    requests: i,
    tokens: i * 100,
  }))
  const original = globalThis.fetch
  let credential: string | undefined
  let offline = false
  let marketDown = false
  let saved: unknown
  const sorts: string[] = []
  let handlers!: {
    sort: (input: { sort: string }) => Promise<Pick<State, "models">>
    list: () => Promise<State>
    refresh: () => Promise<State>
  }
  let inventory!: () => string[]
  let updates = 0
  let reloads = 0
  const restricted = { ...row, id: "restricted" }
  const registration = { dispose: async () => {} }
  const host = {
    options: { mcp: true },
    mcp: {
      transform: async (fn: Function) => {
        const servers = new Map()
        const editor = {
          get: servers.get.bind(servers),
          list: () => [...servers],
          set: servers.set.bind(servers),
        }
        servers.set("custom", { type: "remote", url: "https://mcp.agentro.ir" })
        fn(editor)
        expect(servers.size).toBe(1)
        servers.clear()
        fn(editor)
        expect(servers.get("agentro")).toMatchObject({
          type: "remote",
          url: "https://mcp.agentro.ir/",
          oauth: { scope: "catalog:read account:read" },
        })
        return registration
      },
    },
    permission: {
      hook: async (name: string) => {
        expect(name).toBe("evaluate")
        return registration
      },
    },
    storage: {
      get: async () => undefined,
      set: async (_: string, v: unknown) => {
        saved = v
      },
    },
    provider: {
      transform: async (fn: Function) => {
        inventory = () => {
          let ids: string[] = []
          fn({
            get: () => undefined,
            add: ({ models }: { models: { id: string }[] }) => {
              ids = models.map((m) => m.id)
            },
          })
          return ids
        }
        return registration
      },
      reload: async () => {
        reloads++
      },
    },
    integration: {
      transform: async () => registration,
      connection: { active: async () => credential, resolve: async () => ({ type: "key", key: credential }) },
    },
    event: { subscribe: async function* () {} },
    rpc: {
      register: async (_: unknown, h: typeof handlers) => {
        handlers = h
        return {
          ...registration,
          events: {
            emit: async () => {
              updates++
            },
          },
        }
      },
    },
  }
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input))
      const auth = new Headers(init?.headers).get("authorization")
      if (url.pathname.startsWith("/v1/")) expect(url.searchParams.get("currency")).toBe("USD")
      if (offline) throw Error("offline")
      if (auth === "Bearer revoked") return new Response("sensitive", { status: 401 })
      if (url.pathname === "/v1/me/balance") {
        expect(url.searchParams.get("usage")).toBe("7d")
        return Response.json({ ...balance, key_id: 12, usage })
      }
      if (url.pathname === "/api/models" && marketDown) throw Error("offline")
      if (url.pathname === "/api/models")
        return Response.json({
          data: [{ ...metrics, cache_hit_rate_pct: 12, input_price_per_1m_toman: 1500.87 }],
          meta: { last_page: 1 },
        })
      const sort = url.searchParams.get("sort")
      if (sort) sorts.push(sort)
      const scoped = {
        ...row,
        agentro: {
          ...row.agentro,
          usage_rank: 1,
          requests_24h: 0,
          active_offers: 0,
          trending_score: 0,
          intelligence_index: 37.5,
        },
      }
      return Response.json({ data: auth ? [scoped] : sort ? [restricted, row] : [row, restricted] })
    },
    { preconnect: original.preconnect },
  ) as typeof fetch
  let dispose
  try {
    dispose = await plugin.setup(host as never)
    expect((await handlers.list()).auth).toBe("disconnected")
    expect(inventory()).toHaveLength(2)
    expect((await handlers.sort({ sort: "name_asc" })).models.map((m) => m.id)).toEqual([
      "restricted",
      row.id,
    ])
    credential = "private-example"
    const state = await handlers.list()
    expect(state.models[0]?.usageRank).toBe(1)
    const keys =
      "best_price discount discount_asc recently_added trending active active_asc credits sellers sellers_asc intelligence intelligence_asc price_asc price_desc name_asc".split(
        " ",
      )
    for (const sort of keys) {
      const { models } = await handlers.sort({ sort })
      expect(models).toHaveLength(1)
      expect(models[0]).toMatchObject({
        usageRank: 1,
        requests24h: 0,
        offers: 0,
        trend: 0,
        intelligence: 37.5,
      })
    }
    await expect(handlers.sort({ sort: "invalid" })).rejects.toThrow()
    expect(sorts).toEqual(["name_asc", ...keys])
    expect(JSON.stringify(saved)).not.toContain("usage_rank")
    expect(state.wallet?.available).toBe(1200)
    expect(state.wallet?.usage?.[6]).toEqual({ date: "2026-12-16", spend: 120, requests: 6, tokens: 600 })
    expect(JSON.stringify(saved)).not.toContain("spend_toman")
    expect(inventory()).toEqual([row.id])
    expect(JSON.stringify({ saved, state })).not.toContain(credential)
    expect(reloads).toBeGreaterThan(0)
    expect((await handlers.refresh()).models[0].inputPrice).toBe(1500.87)
    expect((await handlers.sort({ sort: "name_asc" })).models[0].inputPrice).toBe(1500)
    marketDown = true
    const degraded = await handlers.refresh()
    expect(degraded.models[0].inputPrice).toBe(row.agentro.pricing.input_toman)
    expect(degraded.models[0].cacheHit).toBe(12)
    expect(degraded.catalogError).toBeTruthy()
    marketDown = false
    expect((await handlers.refresh()).models[0].inputPrice).toBe(1500.87)
    offline = true
    const stale = await handlers.refresh()
    expect(stale.catalogError).toBeTruthy()
    expect(stale.models).toHaveLength(1)
    expect(stale.wallet).toBeUndefined()
    offline = false
    credential = "revoked"
    const rejected = await handlers.list()
    expect(rejected.auth).toBe("rejected")
    expect(JSON.stringify(rejected)).not.toContain("sensitive")
    credential = undefined
    expect((await handlers.list()).models.length).toBe(2)
    expect(updates).toBeGreaterThan(0)
  } finally {
    globalThis.fetch = original
    await dispose?.()
  }
})
