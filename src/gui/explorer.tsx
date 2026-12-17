import {
  Activity,
  Sparkles,
  Bell,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  CreditCard,
  ExternalLink,
  KeyRound,
  Layers,
  ListFilter,
  MessageSquare,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Wallet,
} from "lucide-solid"
import { Usage } from "./usage"
import { editPath, preferences } from "../settings"
import type { Context, PanelProps, Persisted } from "@opencode/plugin/gui"
import { AgentRo } from "../rpc"
import { recent, mediaFacts, playgroundPath, marketSorts, marketFacts, highlight } from "../market"
import { createEffect, onCleanup, createMemo, createSignal, For, Show } from "solid-js"
import type { Model, State } from "../types"

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
const price = (n: number) => (n > 0 && n < 0.01 ? "<0.01" : format.format(n))
export const money = (n: number) => price(n) + " Toman"
const order = {
  Catalog: () => 0,
  "Lowest input price": (m: Model) => m.inputPrice ?? Infinity,
  "Lowest output price": (m: Model) => m.outputPrice ?? Infinity,
  "First token": (m: Model) => m.ttft ?? Infinity,
  Throughput: (m: Model) => -(m.tps ?? -Infinity),
  Uptime: (m: Model) => -(m.uptime ?? -Infinity),
  Context: (m: Model) => -(m.context ?? -Infinity),
}

interface Props {
  login: () => import("solid-js").JSX.Element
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
  type Sort = keyof typeof order | keyof typeof marketSorts
  const [sort, sortBy] = createSignal<Sort>("Catalog")
  const remote = () => marketSorts[sort() as keyof typeof marketSorts]
  const [ranked, setRanked] = createSignal<Model[]>()
  const [notice, setNotice] = createSignal("")
  createEffect(() => {
    const name = remote()
    setRanked(undefined)
    setNotice("")
    if (!name || !props.state || props.error) return
    let current = true
    onCleanup(() => {
      current = false
    })
    setNotice("Loading market order…")
    void props.ctx.client
      .rpc(AgentRo)
      .sort({ sort: name })
      .then((result) => {
        if (!current) return
        setRanked((result as { models: Model[] }).models)
        setNotice("")
      })
      .catch(() => {
        if (current) setNotice("Market order unavailable. Showing catalog order. Try Refresh.")
      })
  })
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
    const rank = order[sort() as keyof typeof order]
    const filtered = (ranked() ?? props.state?.models ?? []).filter((m) => {
      if (filter() === "New" && !recent(m)) return false
      if (filter() === "Chat" && !m.selectable) return false
      if (filter() === "Starred" && !favorite(m.id)) return false
      const text = [
        m.id,
        m.name,
        m.creator,
        m.modality,
        ...m.features,
        m.endpoint,
        ...(m.operations ?? []),
        ...m.parameters,
        m.zdr ? "zdr" : "",
      ]
        .join(" ")
        .toLowerCase()
      return terms.every((term) => text.includes(term))
    })
    return remote() ? filtered : filtered.sort((a, b) => rank(a) - rank(b))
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
      <div class="ar-account">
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
          <button class="ar-end ar-refresh" disabled={props.busy} onClick={props.refresh}>
            <RefreshCw class={props.busy ? "ar-spin" : ""} /> Refresh
          </button>
        </div>
        <Show when={props.error}>
          <p role="alert">AgentRo is unreachable. Refresh to try again.</p>
        </Show>
        <Show when={props.state}>
          {(data) => (
            <>
              <Show when={data().auth === "disconnected" || data().auth === "rejected"}>
                <Show when={data().auth === "rejected"}>
                  <p role="alert">Credential rejected. Sign in again.</p>
                </Show>
                <props.login />
              </Show>
              <Show when={key()}>
                {(w) => (
                  <details class="ar-wallet">
                    <summary>
                      <Wallet />
                      <strong aria-label={"Available credit " + money(w().available)}>
                        {money(w().available)}
                      </strong>
                      <ChevronDown class="ar-chevron" />
                      <Show when={w().availableUSD != null}>
                        {" "}
                        <span class="ar-equivalent">
                          {w().availableUSD!.toLocaleString("en-US", { maximumFractionDigits: 6 })} USD
                        </span>
                      </Show>
                    </summary>
                    <p>Total {money(w().balance)}</p>
                    <p>Reserved {money(w().reserved)}</p>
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
              <Show
                when={key() && key()!.limit > 0 && key()!.spent >= key()!.limit}
                fallback={
                  <Show when={key() && key()!.available <= 0}>
                    <p class="ar-warning">
                      <CircleAlert />
                      No credit available
                    </p>
                  </Show>
                }
              >
                <p class="ar-warning">
                  <CircleAlert />
                  Key limit reached
                </p>
              </Show>
              <Show when={data().walletError || data().auth === "unavailable"}>
                <p role="alert">{data().walletError || "Wallet unavailable."}</p>
              </Show>
              <Show when={data().catalogError}>
                <p role="alert">{data().catalogError}</p>
              </Show>
              <Show when={key()?.usage}>{(days) => <Usage days={days()} daily={key()?.daily} />}</Show>
              <Show when={settings()}>
                {(info) => (
                  <details class="ar-settings">
                    <summary>
                      <Settings2 />
                      Key settings
                      <ChevronDown class="ar-chevron" />
                    </summary>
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
        <div class="ar-actions">
          <button onClick={() => props.open("/app/billing")}>
            <CreditCard />
            Add funds
          </button>
          <button onClick={() => props.open("/app/activity")}>
            <Activity />
            Activity
          </button>
          <button onClick={() => props.open(key() ? editPath(key()!) : "/app/keys")}>
            <KeyRound />
            {key()?.keyID ? "Edit key" : "Keys"}
          </button>
        </div>
      </div>
      <div class="ar-tools">
        <div class="ar-actions ar-updates">
          <button onClick={() => props.open("/?updates=models")}>
            <Sparkles />
            New models
          </button>
          <button onClick={() => props.open("/?updates=notices")}>
            <Bell />
            Public notices
          </button>
          <button onClick={() => props.open("/app?updates=notices")}>
            <Bell />
            My notices
          </button>
        </div>
        <label class="ar-search">
          <Search />
          <input
            type="search"
            aria-label="Search models"
            placeholder="Search models"
            onInput={(e) => search(e.currentTarget.value)}
          />
        </label>
        <div class="ar-filters">
          <For each={["Chat", "Starred", "New", "All"]}>
            {(name) => (
              <button aria-pressed={filter() === name} onClick={() => show(name)}>
                {name === "Chat" ? (
                  <MessageSquare />
                ) : name === "Starred" ? (
                  <Star />
                ) : name === "New" ? (
                  <Sparkles />
                ) : (
                  <Layers />
                )}
                {name}
              </button>
            )}
          </For>
        </div>
        <div class="ar-line ar-note">
          <span>
            {models().length} models{filter() === "New" ? " · 30 days" : ""}
          </span>
          <label class="ar-sort ar-end">
            <ListFilter />
            <select aria-label="Sort models by" onChange={(e) => sortBy(e.currentTarget.value as Sort)}>
              <For each={[...Object.keys(order), ...Object.keys(marketSorts)]}>
                {(name) => <option value={name}>{name}</option>}
              </For>
            </select>
            <ChevronDown />
          </label>
        </div>
      </div>
      <div class="ar-results">
        <Show when={notice()}>
          <p role="status">{notice()}</p>
        </Show>
        <Show when={ranked() && remote() === "best_price"}>
          <p>98.5% input + 1.5% output, or media starting price.</p>
        </Show>
        <For
          each={models()}
          fallback={
            <p>
              {props.busy
                ? "Loading models…"
                : !props.state?.models.length
                  ? "No models available. Try Refresh."
                  : "No matching models. Try All or clear the search."}
            </p>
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
                  {active(m.id) ? <Check /> : m.selectable ? <MessageSquare /> : <Layers />}
                  <span>{m.name}</span>
                </button>
                <button
                  class="ar-star ar-end"
                  aria-label={"Favorite " + m.name}
                  aria-pressed={favorite(m.id)}
                  onClick={() => toggle(m.id)}
                >
                  <Star fill={favorite(m.id) ? "currentColor" : "none"} />
                </button>
              </div>
              <Show when={ranked() && highlight(m, remote())}>
                {(value) => (
                  <p class="ar-highlight">
                    <Activity />
                    {value()}
                  </p>
                )}
              </Show>
              <div class="ar-line ar-meta">
                <span>
                  {m.selectable
                    ? m.context && format.format(m.context) + " context"
                    : m.modality + " · Browse only"}
                </span>
                <Show
                  when={m.offers === 0}
                  fallback={
                    <Show when={m.discount != null && m.discount > 0}>
                      <b class="ar-discount">{format.format(m.discount!)}% off</b>
                    </Show>
                  }
                >
                  <span class="ar-warning">
                    <CircleAlert />
                    No offers
                  </span>
                </Show>
              </div>
              <Show when={m.unitPrice != null && m.unit}>
                <p>
                  {m.startingPrice ? "From " : ""}
                  {money(m.unitPrice!)} / {m.unit}
                </p>
              </Show>
              <Show when={m.inputPrice != null || m.outputPrice != null}>
                <div class="ar-prices">
                  <Show when={m.inputPrice != null}>
                    <div>
                      <span>
                        <ArrowDownLeft />
                        Input
                      </span>
                      <strong>{price(m.inputPrice!)}</strong>
                    </div>
                  </Show>
                  <Show when={m.outputPrice != null}>
                    <div>
                      <span>
                        <ArrowUpRight />
                        Output
                      </span>
                      <strong>{price(m.outputPrice!)}</strong>
                    </div>
                  </Show>
                </div>
                <p class="ar-unit">Toman per 1M tokens</p>
              </Show>
              <div class="ar-line ar-metrics">
                {m.ttft != null && (
                  <span>
                    <b>{format.format(m.ttft)} ms</b>First token
                  </span>
                )}
                {m.tps != null && (
                  <span>
                    <b>{format.format(m.tps)}</b>Tokens/s
                  </span>
                )}
                {m.uptime != null && (
                  <span>
                    <b>{format.format(m.uptime)}%</b>Uptime
                  </span>
                )}
              </div>
              <details>
                <summary>
                  Details
                  <ChevronDown class="ar-chevron" />
                </summary>
                <p>{m.id}</p>
                <Show when={m.addedAt}>
                  {(timestamp) => (
                    <p>
                      Added to upstream catalog{" "}
                      {new Date(timestamp() * 1000).toLocaleDateString("en-US", {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      })}
                    </p>
                  )}
                </Show>
                <Show when={m.output}>
                  <p>{format.format(m.output!)} max output tokens</p>
                </Show>
                <Show when={m.cachePrice != null}>
                  <p>Cache read {money(m.cachePrice!)} / 1M tokens</p>
                </Show>
                <Show when={m.cacheWritePrice != null}>
                  <p>Cache write {money(m.cacheWritePrice!)} / 1M tokens</p>
                </Show>
                <For each={mediaFacts(m)}>{(fact) => <p>{fact}</p>}</For>
                <Show when={m.playground}>
                  <button onClick={() => props.open(playgroundPath(m))}>
                    <ExternalLink />
                    Image Playground
                  </button>
                </Show>
                <For each={Object.values(marketFacts(m)).filter(Boolean)}>{(fact) => <p>{fact}</p>}</For>
                <p>{[...m.features, ...(m.zdr ? ["Zero data retention available"] : [])].join(" · ")}</p>
                <button
                  onClick={() => props.open("/models/" + m.id.split("/").map(encodeURIComponent).join("/"))}
                >
                  <ExternalLink />
                  Model page
                </button>
              </details>
            </article>
          )}
        </For>
      </div>
      <Show when={props.state?.updatedAt}>
        {(time) => (
          <p class="ar-updated">
            Updated {new Date(time()).toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" })}
          </p>
        )}
      </Show>
    </section>
  )
}
