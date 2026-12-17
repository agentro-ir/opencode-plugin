import { money } from "./money"
import type { State, Wallet } from "./types"

const amount = (value?: number) => (value == null ? "Unlimited" : money(value))

export function editPath(w: Wallet) {
  return w.keyID ? "/app/keys?edit=" + w.keyID : "/app/keys"
}

export function preferences(state: State) {
  const w = state.auth === "connected" ? state.wallet : undefined
  const p = state.preferences
  const saved = w?.routing
    ? [
        "Routing · " + w.routing,
        "Minimum discount · " + (w.minDiscount == null ? "Account default" : w.minDiscount + "%"),
        "Zero data retention · " + (w.zdr ? "Required" : "Inherit"),
        "Daily cap · " + amount(w.daily),
        "Monthly cap · " + amount(w.monthly),
        "Lifetime cap · " + amount(w.limit || undefined),
        w.rpm ? w.rpm + " requests/min" : "Account rate limit",
      ]
    : []
  const requests = [
    "Routing · " + (p?.routing ?? w?.routing ?? "Key default"),
    "Minimum discount · " +
      (state.minDiscount
        ? state.minDiscount + "% (plugin)"
        : w?.minDiscount != null
          ? w.minDiscount + "% (key)"
          : w?.accountDiscount != null
            ? w.accountDiscount + "% (account)"
            : "Account default"),
    "Zero data retention · " +
      (w?.accountZdr
        ? "Required by account"
        : w?.zdr
          ? "Required by key"
          : p?.zdr
            ? "Required by plugin"
            : "No plugin requirement"),
    "Secret masking · " + (p?.maskSecrets ? "Requested" : "Default"),
    "Media ceiling · " + (p?.mediaMaxCostToman ? amount(p.mediaMaxCostToman) : "Not set"),
    "Preferred model · " + (p?.defaultModel ?? "Catalog order"),
  ]
  if (p?.routing) requests[0] += " (plugin)"
  const creation = [
    p?.dailyLimitToman && "Daily cap · " + amount(p.dailyLimitToman),
    p?.monthlyLimitToman && "Monthly cap · " + amount(p.monthlyLimitToman),
  ].filter((line): line is string => typeof line === "string")
  return { saved, requests, creation }
}

export function keyReport(state: State) {
  const { saved, requests, creation } = preferences(state)
  const w = state.auth === "connected" ? state.wallet : undefined
  return [
    ...(w ? ["https://agentro.ir" + editPath(w), ""] : []),
    ...(w && saved.length ? ["Saved on key #" + w.keyID, ...saved, ""] : []),
    "OpenCode requests",
    ...requests,
    ...(creation.length ? ["", "New browser keys only", ...creation] : []),
    "",
    w ? "Edit and run /agentro-refresh" : "Connect AgentRo in Settings → AgentRo.",
  ].join("\n")
}
