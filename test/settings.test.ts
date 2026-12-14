import { expect, test } from "bun:test"
import { wallet } from "../src/catalog"
import { options } from "../src/provider"
import { keyReport, preferences } from "../src/settings"
import { balance } from "./fixture"
import type { State } from "../src/types"

const state: State = {
  auth: "connected",
  models: [],
  minDiscount: 35,
  preferences: options.parse({
    routing: "fastest",
    minDiscount: 35,
    dailyLimitToman: 9000,
    maskSecrets: true,
  }),
  wallet: wallet({
    ...balance,
    key_id: 18,
    routing_mode: "balanced",
    min_discount_pct: 20,
    zdr_only: false,
    account_zdr_only: true,
    daily_limit_toman: 2000,
  }),
}
test("saved caps, request preferences and new-key defaults remain distinct", () => {
  const view = preferences(state)
  expect(view.saved).toContain("Daily cap · 2,000 Toman")
  expect(view.saved).toContain("Routing · balanced")
  expect(view.saved).toContain("Minimum discount · 20%")
  expect(view.requests).toContain("Routing · fastest (plugin)")
  expect(view.requests).toContain("Minimum discount · 35% (plugin)")
  expect(view.requests).toContain("Zero data retention · Required by account")
  expect(view.creation).toEqual(["Daily cap · 9,000 Toman"])
  expect(keyReport(state)).toContain("https://agentro.ir/app/keys?edit=18")
})
test("disconnected reports cannot link to the previous account", () => {
  const report = keyReport({ ...state, auth: "disconnected" })
  expect(report).not.toContain("edit=18")
  expect(report).not.toContain("2,000 Toman")
})

test("missing, incomplete or malformed usage never hides a valid balance", () => {
  const day = { date: "2026-12-10", requests: 1, spend_toman: 3, tokens: 4 }
  for (const usage of [
    undefined,
    [],
    [day],
    Array(7).fill(day),
    Array(7).fill({ ...day, date: "invalid" }),
  ]) {
    const parsed = wallet({ ...balance, key_id: 42, usage })
    expect(parsed.available).toBe(balance.available_toman)
    expect(parsed.usage).toBeUndefined()
  }
})
