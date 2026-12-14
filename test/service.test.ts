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
  let saved: unknown
  let handlers!: { list: () => Promise<State>; refresh: () => Promise<State> }
  let inventory!: () => string[]
  let updates = 0
  let reloads = 0
  const restricted = { ...row, id: "restricted" }
  const registration = { dispose: async () => {} }
  const host = {
    options: {},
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
      if (url.pathname === "/api/models") return Response.json({ data: [metrics], meta: { last_page: 1 } })
      return Response.json({ data: auth ? [row] : [row, restricted] })
    },
    { preconnect: original.preconnect },
  ) as typeof fetch
  let dispose
  try {
    dispose = await plugin.setup(host as never)
    expect((await handlers.list()).auth).toBe("disconnected")
    expect(inventory()).toHaveLength(2)
    credential = "private-example"
    const state = await handlers.list()
    expect(state.wallet?.available).toBe(1200)
    expect(state.wallet?.usage?.[6]).toEqual({ date: "2026-12-16", spend: 120, requests: 6, tokens: 600 })
    expect(JSON.stringify(saved)).not.toContain("spend_toman")
    expect(inventory()).toEqual([row.id])
    expect(JSON.stringify({ saved, state })).not.toContain(credential)
    expect(reloads).toBeGreaterThan(0)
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
