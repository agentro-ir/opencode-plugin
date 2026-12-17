import { price } from "../money"
import { Activity, ChartColumn, ChevronDown, Coins, Layers } from "lucide-solid"
import { createMemo, createSignal, For, Show } from "solid-js"
import type { UsageDay } from "../types"

const metrics = [
  { id: "spend", label: "Spend", icon: Coins },
  { id: "requests", label: "Requests", icon: Activity },
  { id: "tokens", label: "Tokens", icon: Layers },
] as const
type Metric = (typeof metrics)[number]["id"]
const number = new Intl.NumberFormat("en-US")
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
const value = (amount: number, metric: Metric) =>
  (metric === "spend" ? price(amount) : number.format(amount)) +
  " " +
  (metric === "spend" ? "Toman" : amount === 1 ? metric.slice(0, -1) : metric)

export function Usage(props: { days: UsageDay[]; daily?: number }) {
  const [metric, setMetric] = createSignal<Metric>("spend")
  const [selected, selectDay] = createSignal<string>()
  const day = () => props.days.find((d) => d.date === selected()) ?? props.days[6]
  const today = () => props.days[6]
  const total = (key: Metric) => props.days.reduce((sum, d) => sum + d[key], 0)
  const peak = createMemo(() => Math.max(1, ...props.days.map((d) => d[metric()])))
  const height = (d: UsageDay) => (d[metric()] ? Math.max(4, (d[metric()] / peak()) * 100) + "%" : "0%")
  const cap = () => (props.daily ? today().spend / props.daily : 0)
  return (
    <details class="ar-usage" data-metric={metric()}>
      <summary>
        <ChartColumn />
        Key usage · 7 days
        <span class="ar-spark" aria-hidden="true">
          <For each={props.days}>{(d) => <i style={{ height: height(d) }} />}</For>
        </span>
        <ChevronDown class="ar-chevron" />
      </summary>
      <Show when={total("requests") > 0} fallback={<p>No requests on this key in the last 7 days.</p>}>
        <div class="ar-switch">
          <For each={metrics}>
            {(m) => (
              <button
                aria-pressed={metric() === m.id}
                onClick={() => setMetric(m.id)}
                aria-label={m.label + " · " + value(total(m.id), m.id)}
              >
                <m.icon />
                {m.label}
                <b>{m.id === "spend" ? price(total(m.id)) : compact.format(total(m.id))}</b>
              </button>
            )}
          </For>
        </div>
        <div class="ar-line ar-week">
          <strong>{value(total(metric()), metric())}</strong>
          <span>7 days</span>
        </div>
        <div class="ar-bars" role="group" aria-label="Daily key usage in UTC">
          <For each={props.days}>
            {(d) => (
              <button
                aria-pressed={day().date === d.date}
                aria-label={d.date + " · " + value(d[metric()], metric())}
                onClick={() => selectDay(d.date)}
                onFocus={() => selectDay(d.date)}
              >
                <span>
                  <i style={{ height: height(d) }} />
                </span>
                {weekday.format(Date.parse(d.date))}
              </button>
            )}
          </For>
        </div>
        <div class="ar-line ar-day" aria-live="polite">
          <span>{date.format(Date.parse(day().date))} UTC</span>
          <b>{value(day()[metric()], metric())}</b>
        </div>
      </Show>
      <Show when={props.daily && props.daily > 0}>
        <div class="ar-budget" classList={{ "ar-limit": cap() >= 1 }}>
          <div class="ar-line">
            <span>Today’s cap</span>
            <b>
              {price(today().spend)} / {price(props.daily!)} Toman
            </b>
          </div>
          <div>
            <i style={{ width: Math.min(100, cap() * 100) + "%" }} />
          </div>
        </div>
      </Show>
    </details>
  )
}
