import { editPath, preferences } from "../settings"
import type { Context, PanelProps, Persisted } from "@opencode/plugin/gui"
import { createMemo, createSignal, For, Show } from "solid-js"
import type { Model, State } from "../types"

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
const price = (n: number) => (n > 0 && n < 0.01 ? "<0.01" : format.format(n))
export const money = (n: number) => price(n) + " Toman"
export const metrics = (m: Model) =>
  [
    m.ttft != null && format.format(m.ttft) + " ms TTFT",
    m.tps != null && format.format(m.tps) + " tok/s",
    m.uptime != null && format.format(m.uptime) + "% uptime",
  ]
    .filter(Boolean)
    .join(" · ")

const order = {
  Catalog: () => 0,
  "Lowest input price": (m: Model) => m.inputPrice ?? Infinity,
  "Lowest output price": (m: Model) => m.outputPrice ?? Infinity,
  "First token": (m: Model) => m.ttft ?? Infinity,
  Throughput: (m: Model) => -(m.tps ?? -Infinity),
  Uptime: (m: Model) => -(m.uptime ?? -Infinity),
  Discount: (m: Model) => -(m.discount ?? -Infinity),
  Context: (m: Model) => -(m.context ?? -Infinity),
}

interface Props {
  panel: PanelProps
  ctx: Context
  favorites: Persisted<readonly string[], readonly string[]>
  state?: State
  busy: boolean
  error: boolean
  refresh(): void
  open(path: string): void
}

export function Explorer(props: Props) {
  const settings = createMemo(() => (props.state && !props.error ? preferences(props.state) : undefined))
  const key = () => (!props.error && props.state?.auth === "connected" ? props.state.wallet : undefined)
  const [query, search] = createSignal("")
  const [sort, sortBy] = createSignal<keyof typeof order>("Catalog")
  const [filter, show] = createSignal("Chat")
  const favorite = (id: string) => props.favorites.value.includes(id)
  function toggle(id: string) {
    props.favorites.update((ids) => {
      if (ids.includes(id)) ids.splice(ids.indexOf(id), 1)
      else ids.push(id)
    })
  }
  const active = (id: string) => {
    const model = props.panel.screen.composer.model()
    return model?.providerID === "agentro" && model.modelID === id
  }
  const models = createMemo(() => {
    const terms = query().trim().toLowerCase().split(/\s+/)
    const rank = order[sort()]
    return (props.state?.models ?? [])
      .filter((m) => {
        if (filter() === "Chat" && !m.selectable) return false
        if (filter() === "Starred" && !favorite(m.id)) return false
        const text = [m.id, m.name, m.creator, m.modality, ...m.features, ...m.parameters, m.zdr ? "zdr" : ""]
          .join(" ")
          .toLowerCase()
        return terms.every((term) => text.includes(term))
      })
      .sort((a, b) => rank(a) - rank(b))
  })
  function choose(modelID: string) {
    if (!props.panel.screen.composer.setModel({ providerID: "agentro", modelID })) {
      props.ctx.toast.show({
        variant: "error",
        title: "Model unavailable",
        description: "Check your provider connection and refresh the catalog.",
      })
    }
  }

  return (
    <section class="ar-explorer" aria-label="AgentRo">
      <header>
        <div class="ar-line">
          <svg width="26" height="26" viewBox="0 0 48 48" aria-hidden="true">
            <rect width="48" height="48" rx="12" fill="#0b1220" />
            <path
              d="M10 32 Q17 16 24 24 T38 16"
              fill="none"
              stroke="#fff"
              stroke-width="3.2"
              stroke-linecap="round"
            />
            <circle cx="10" cy="32" r="3" fill="#fff" />
            <circle cx="24" cy="24" r="3" fill="#38bdf8" />
            <circle cx="38" cy="16" r="3" fill="#fff" />
          </svg>
          <strong>AgentRo</strong>
          <button class="ar-end" disabled={props.busy} onClick={props.refresh}>
            {props.busy ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        <Show when={props.error}>
          <p role="alert">AgentRo is unreachable. Refresh to try again.</p>
        </Show>
        <Show when={props.state}>
          {(data) => (
            <>
              <Show when={data().auth === "disconnected" || data().auth === "rejected"}>
                <p>
                  {data().auth === "rejected" && "Credential rejected. "}Connect AgentRo in Settings →
                  Providers.
                </p>
              </Show>
              <Show when={!props.error && data().wallet}>
                {(w) => (
                  <details class="ar-wallet">
                    <summary>
                      <strong>{money(w().available)}</strong> available
                      <Show when={w().availableUSD != null}>
                        {" "}
                        · {w().availableUSD!.toLocaleString("en-US", { maximumFractionDigits: 6 })} USD
                      </Show>
                    </summary>
                    <p>
                      {money(w().balance)} total · {money(w().reserved)} reserved
                    </p>
                    <p>
                      Key spend {money(w().spent)}
                      {w().limit > 0 && " of " + money(w().limit)}
                    </p>
                    <Show when={w().daily}>
                      <p>Daily limit {money(w().daily!)}</p>
                    </Show>
                    <Show when={w().monthly}>
                      <p>Monthly limit {money(w().monthly!)}</p>
                    </Show>
                    <Show when={w().rpm}>
                      <p>{w().rpm} requests/min</p>
                    </Show>
                  </details>
                )}
              </Show>
              <Show when={data().walletError || data().auth === "unavailable"}>
                <p role="alert">{data().walletError || "Wallet unavailable."}</p>
              </Show>
              <Show when={data().catalogError}>
                <p role="alert">{data().catalogError}</p>
              </Show>
              <Show when={settings()}>
                {(info) => (
                  <details class="ar-settings">
                    <summary>Key and request settings</summary>
                    <Show when={key()?.keyID}>
                      <b>Saved on key #{key()?.keyID}</b>
                      <For each={info().saved}>{(line) => <p>{line}</p>}</For>
                    </Show>
                    <b>OpenCode requests</b>
                    <For each={info().requests}>{(line) => <p>{line}</p>}</For>
                    <Show when={info().creation.length > 0}>
                      <b>New browser keys only</b>
                      <For each={info().creation}>{(line) => <p>{line}</p>}</For>
                    </Show>
                    <p>Refresh after editing to reload your key settings.</p>
                  </details>
                )}
              </Show>
            </>
          )}
        </Show>
        <div class="ar-line">
          <button onClick={() => props.open("/app/billing")}>Add funds ↗</button>
          <button onClick={() => props.open("/app/activity")}>Activity ↗</button>
          <button onClick={() => props.open(key() ? editPath(key()!) : "/app/keys")}>
            {key()?.keyID ? "Edit this key ↗" : "Keys ↗"}
          </button>
        </div>
        <input
          type="search"
          aria-label="Search models"
          placeholder="Search models, creators, features…"
          onInput={(e) => search(e.currentTarget.value)}
        />
        <div class="ar-line">
          <For each={["Chat", "Starred", "All"]}>
            {(name) => (
              <button aria-pressed={filter() === name} onClick={() => show(name)}>
                {name}
              </button>
            )}
          </For>
          <select
            class="ar-end"
            aria-label="Sort models by"
            onChange={(e) => sortBy(e.currentTarget.value as keyof typeof order)}
          >
            <For each={Object.keys(order)}>{(name) => <option value={name}>{name}</option>}</For>
          </select>
        </div>
        <div class="ar-line ar-note">
          {models().length} models
          <Show when={props.state?.updatedAt}>
            {(time) => (
              <span class="ar-end">
                Catalog ·{" "}
                {new Date(time()).toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" })}
              </span>
            )}
          </Show>
        </div>
      </header>
      <div class="ar-results">
        <For
          each={models()}
          fallback={
            <p>{props.busy ? "Loading models…" : "No matching models. Try All or clear the search."}</p>
          }
        >
          {(m) => (
            <article data-active={active(m.id)}>
              <div class="ar-line">
                <button
                  class="ar-name"
                  disabled={!m.selectable || props.error || props.state?.auth !== "connected" || active(m.id)}
                  onClick={() => choose(m.id)}
                >
                  {active(m.id) && "✓ "}
                  {m.name}
                </button>
                <button
                  class="ar-star ar-end"
                  aria-label={"Favorite " + m.name}
                  aria-pressed={favorite(m.id)}
                  onClick={() => toggle(m.id)}
                >
                  {favorite(m.id) ? "★" : "☆"}
                </button>
              </div>
              <p>
                {m.selectable
                  ? m.context && format.format(m.context) + " context"
                  : m.modality + " · Not a chat model"}
                {m.discount != null && m.discount > 0 && <b> {format.format(m.discount)}% off</b>}
              </p>
              <Show when={m.unitPrice != null && m.unit}>
                <p>
                  {money(m.unitPrice!)} / {m.unit}
                </p>
              </Show>
              <Show when={m.inputPrice != null && m.outputPrice != null}>
                <p>
                  {price(m.inputPrice!)} in · {price(m.outputPrice!)} out · Toman / 1M tokens
                </p>
              </Show>
              <Show when={metrics(m)}>
                <p>{metrics(m)}</p>
              </Show>
              <details>
                <summary>Details</summary>
                <p>{m.id}</p>
                <Show when={m.output}>
                  <p>{format.format(m.output!)} max output tokens</p>
                </Show>
                <Show when={m.cachePrice != null}>
                  <p>Cache read {money(m.cachePrice!)} / 1M tokens</p>
                </Show>
                <Show when={m.offers != null}>
                  <p>{m.offers} active offers</p>
                </Show>
                <p>{[...m.features, ...(m.zdr ? ["Zero data retention available"] : [])].join(" · ")}</p>
                <button
                  onClick={() => props.open("/models/" + m.id.split("/").map(encodeURIComponent).join("/"))}
                >
                  Model page ↗
                </button>
              </details>
            </article>
          )}
        </For>
      </div>
    </section>
  )
}
