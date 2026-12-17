/** @jsxImportSource @opentui/solid */
import { useTerminalDimensions } from "@opentui/solid"
import { Plugin } from "@opencode/plugin/tui"
import { createSignal, Show } from "solid-js"
import { keyReport } from "./settings"
import { recent, marketSorts, type MarketSort } from "./market"
import { AgentRo } from "./rpc"
import type { State } from "./types"
import { balanceReport, details, market, modelOptions, search, status } from "./tui/view"

export default Plugin.define({
  id: "agentro",
  setup(ctx) {
    const client = ctx.client.rpc(AgentRo)
    const [state, setState] = createSignal<State>()
    const { dialog, toast, model } = ctx.ui
    const warn = (message: string) => toast.show({ title: "AgentRo", message, variant: "warning" })

    let revision = 0
    const unsubscribe = client.events.on("updated", (event) => {
      revision++
      setState(event.data as unknown as State)
    })
    async function read(action: "list" | "refresh", quiet = false) {
      const current = ++revision
      try {
        const next = (await client[action]({})) as State
        if (current === revision) setState(next)
        return state()
      } catch {
        if (current === revision) setState(undefined)
        if (!quiet) warn("Could not reach AgentRo. Try /agentro-refresh.")
      }
    }
    void read("list", true)
    const timer = setInterval(() => void read("list", true), 300_000)

    const active = () => {
      const ref = model.current()
      return ref?.providerID === "agentro" ? state()?.models.find((m) => m.id === ref.modelID) : undefined
    }
    function report(title: string, message: string) {
      dialog.show(() => {
        const size = useTerminalDimensions()
        return (
          <box paddingX={2} gap={1}>
            <text fg={ctx.theme.text.base} truncate>
              <b>{title}</b>
            </text>
            <scrollbox focused scrollX={false} height={Math.max(2, Math.min(22, size().height - 12))}>
              <text fg={ctx.theme.text.base} wrapMode="word" flexShrink={0}>
                {message}
              </text>
            </scrollbox>
            <text fg={ctx.theme.text.muted}>↑↓ Scroll Esc Close</text>
          </box>
        )
      })
    }
    const Footer = () => {
      const size = useTerminalDimensions()
      return (
        <Show when={status(state())}>
          {(label) => (
            <text
              fg={label().endsWith(" Toman") ? ctx.theme.text.muted : ctx.theme.text.feedback.warning.base}
            >
              {size().width < 64 ? "◈ " + label() : "AgentRo · " + label()}
            </text>
          )}
        </Show>
      )
    }
    ctx.ui.slot({
      append: "prompt.footer.status",
      render: (input) => (
        <Show when={input.sessionID && input.showDetails}>
          <Footer />
        </Show>
      ),
    })
    ctx.ui.slot({ append: "home.footer.status", render: () => <Footer /> })
    ctx.ui.slot({
      append: "sidebar.content",
      render: () => (
        <Show when={status(state())}>
          {(label) => (
            <box>
              <text fg={ctx.theme.text.base}>
                <b>AgentRo</b>
              </text>
              <text fg={ctx.theme.text.muted}>{label()}</text>
              <Show when={active()}>
                {(m) => <text fg={ctx.theme.text.muted}>{market(m()).split(" · ").join("\n")}</text>}
              </Show>
              <Show when={state()?.catalogError}>
                <text fg={ctx.theme.text.feedback.warning.base}>Stale · /agentro-refresh</text>
              </Show>
            </box>
          )}
        </Show>
      ),
    })

    async function sortedBrowse() {
      const sort = await dialog.select({
        title: "◇ Sort AgentRo models",
        placeholder: "Search market sorts",
        options: Object.entries(marketSorts).map(([label, value]) => ({ title: "◇ " + label, value })),
      })
      if (sort) await browse(sort)
    }
    async function browse(sort?: MarketSort) {
      const data = state() ?? (await read("list"))
      if (!data) return
      let models = data.models
      if (sort)
        try {
          models = ((await client.sort({ sort })) as Pick<State, "models">).models
        } catch {
          return warn("Market order unavailable. Use /agentro for the cached catalog.")
        }
      if (!models.length) return warn("No models yet. Try /agentro-refresh.")
      const id = await dialog.select({
        title: sort
          ? "◇ " +
            Object.keys(marketSorts).find((label) => marketSorts[label as keyof typeof marketSorts] === sort)
          : data.catalogError
            ? "◇ Cached catalog"
            : "◇ AgentRo models",
        placeholder: "Search models or features",
        current: sort ? undefined : active()?.id,
        options: modelOptions(models, sort),
        search(query, options) {
          const ids = search(models, query)
          return options.filter((o) => ids.has(o.value))
        },
      })
      const chosen = models.find((m) => m.id === id)
      if (chosen) report("◇ Model details", chosen.name + "\n" + details(chosen, data))
    }

    async function balance() {
      const data = await read("list")
      if (data) report("◈ Wallet and limits", balanceReport(data))
    }

    async function keySettings() {
      const data = await read("list")
      if (data) report("⚙ Key and request settings", keyReport(data))
    }

    async function refresh() {
      const data = await read("refresh")
      if (!data) return
      if (data.catalogError) return warn("Catalog refresh failed. Try again later.")
      if (data.auth === "rejected") return warn("Reconnect AgentRo in Settings → AgentRo.")
      if (data.walletError || data.auth === "unavailable")
        return warn("Catalog refreshed. Wallet unavailable.")
      toast.show({ title: "AgentRo", message: `Refreshed ${data.models.length} models.`, variant: "success" })
    }

    async function variant() {
      const ref = model.current()
      if (ref?.providerID !== "agentro") return warn("Select an AgentRo model with /models first.")
      const variants = model.variant.list()
      if (!variants.length) return warn("This model has no variants.")
      const value = await dialog.select({
        title: `◫ AgentRo variants`,
        current: ref.variant ?? "",
        options: [
          { title: "○ Model default", value: "" },
          ...variants.map((value) => ({ title: "◫ " + value, value })),
        ],
      })
      if (value === undefined) return
      const now = model.current()
      if (
        now?.providerID !== ref.providerID ||
        now.modelID !== ref.modelID ||
        !model.variant.set(value || undefined)
      ) {
        warn("Variant unavailable for the current model.")
      }
    }

    ctx.keymap.layer(() => ({
      mode: "global",
      commands: [
        { id: "agentro.models", title: "◇ Browse models", slash: { name: "agentro" }, run: () => browse() },
        {
          id: "agentro.updates",
          title: "◇ New models and notices",
          slash: { name: "agentro-updates" },
          run: async () => {
            const data = state() ?? (await read("list"))
            const names = data?.models
              .filter((m) => recent(m))
              .sort((a, b) => b.addedAt! - a.addedAt!)
              .map((m) => m.name + " · " + m.id)
            report(
              "◇ New models and notices",
              [
                "Public notices · https://agentro.ir/?updates=notices",
                "My notices · https://agentro.ir/app?updates=notices",
                "New models · https://agentro.ir/?updates=models",
                "",
                "Last 30 days",
                ...(names?.length ? names : ["No recent models in this catalog."]),
              ].join("\n"),
            )
          },
        },
        { id: "agentro.sort", title: "◇ Sort models", slash: { name: "agentro-sort" }, run: sortedBrowse },
        {
          id: "agentro.balance",
          title: "◈ Wallet and limits",
          slash: { name: "agentro-balance" },
          run: balance,
        },
        {
          id: "agentro.key",
          title: "⚙ Key settings",
          slash: { name: "agentro-key" },
          run: keySettings,
        },
        {
          id: "agentro.refresh",
          title: "↻ Refresh data",
          slash: { name: "agentro-refresh" },
          run: refresh,
        },
        {
          id: "agentro.variant",
          title: "◫ Select variant",
          slash: { name: "agentro-variant" },
          run: variant,
        },
      ].map((command) => ({ ...command, group: "AgentRo", palette: true as const })),
    }))

    return () => {
      revision++
      clearInterval(timer)
      unsubscribe()
    }
  },
})
