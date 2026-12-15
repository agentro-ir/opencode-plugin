import {
  SettingsPage,
  ComposerPill,
  MenuItem,
  Panel,
  Plugin,
  Store,
  Style,
  type ComposerPillRow,
} from "@opencode/plugin/gui"
import { Schema } from "effect"
import { LogIn, X, KeyRound, RefreshCw } from "lucide-solid"
import { browserLogin } from "./gui/login"
import { Show, createEffect, createSignal, onCleanup, untrack } from "solid-js"
import { editPath } from "./settings"
import { AgentRo } from "./rpc"
import type { State } from "./types"
import { Explorer, money } from "./gui/explorer"
import css from "./gui/style.css?inline"

export default Plugin.define({
  stores: { favorites: Store.global(Schema.Array(Schema.String), []) },
  setup(ctx) {
    const [state, setState] = createSignal<State>()
    const [error, setError] = createSignal(false)
    const [busy, setBusy] = createSignal(false)
    const open = (path: string) => ctx.system.openExternal("https://agentro.ir" + path)
    const panelID = ctx.id + ":models"
    let revision = 0

    async function read(force = false) {
      if (busy() || ctx.signal.aborted) return
      const version = ++revision
      setBusy(true)
      try {
        const rpc = ctx.client.rpc(AgentRo)
        const data = await (force ? rpc.refresh({}) : rpc.list({}))
        if (version === revision) {
          setState(data as State)
          setError(false)
        }
      } catch {
        if (version === revision) setError(true)
      } finally {
        if (version === revision) setBusy(false)
      }
    }

    // Rebind after a server restart. Events supersede any older reads in flight.
    createEffect(() => {
      const rpc = ctx.client.rpc(AgentRo)
      const off = rpc.events.on("updated", (event) => {
        revision++
        setState(event.data as unknown as State)
        setError(false)
        setBusy(false)
      })
      untrack(() => void read())
      const timer = setInterval(() => {
        if (!document.hidden && ctx.sessions.current()) void read()
      }, 120_000)
      onCleanup(() => {
        revision++
        off()
        clearInterval(timer)
        setBusy(false)
      })
    })

    const login = browserLogin(ctx, () => read(true))
    const needsLogin = () => state()?.auth === "disconnected" || state()?.auth === "rejected"
    const LoginAction = () => (
      <div class="ar-login">
        <button type="button" onClick={() => (login.pending() ? login.cancel() : void login.start())}>
          <Show
            when={login.pending()}
            fallback={
              <>
                <LogIn size={16} /> Sign in with AgentRo
              </>
            }
          >
            <X size={16} /> Cancel sign-in
          </Show>
        </button>
        <Show when={login.pending()}>
          <p role="status">Approve key management in your browser to create one OpenCode key.</p>
        </Show>
        <Show when={login.error()}>
          <p role="alert">{login.error()}</p>
        </Show>
      </div>
    )
    ctx.add(Style, css)
    ctx.add(SettingsPage, {
      id: "agentro",
      title: "AgentRo",
      icon: "key",
      render: () => (
        <ctx.ui.SettingsLayout title="AgentRo" description="Connect OpenCode to your AgentRo account.">
          <ctx.ui.SettingsSection title="Account">
            <ctx.ui.SettingsRow
              title={
                needsLogin()
                  ? "Browser sign-in"
                  : state()?.auth === "connected" && !error()
                    ? "Connected"
                    : "Check connection"
              }
              description={
                needsLogin()
                  ? "Approval creates a dedicated OpenCode key. To reuse an existing key, run opencode auth login agentro --method key."
                  : !error() && state()?.wallet
                    ? money(state()!.wallet!.available) + " available"
                    : "Refresh to check your wallet."
              }
            >
              <Show
                when={needsLogin()}
                fallback={
                  <Show
                    when={!error() && state()?.wallet}
                    fallback={
                      <ctx.ui.Button onClick={() => void read(true)}>
                        <RefreshCw size={16} /> Refresh
                      </ctx.ui.Button>
                    }
                  >
                    <ctx.ui.Button onClick={() => open(editPath(state()!.wallet!))}>
                      <KeyRound size={16} /> Manage key
                    </ctx.ui.Button>
                  </Show>
                }
              >
                <LoginAction />
              </Show>
            </ctx.ui.SettingsRow>
          </ctx.ui.SettingsSection>
        </ctx.ui.SettingsLayout>
      ),
    })
    ctx.add(MenuItem, (): MenuItem => {
      const session = ctx.sessions.current()
      return {
        menu: "session.panel",
        id: "open",
        title: "AgentRo",
        icon: "models",
        opened: !!session && ctx.layout.state(panelID, session) !== "closed",
        run() {
          if (session) ctx.layout.open(panelID, session)
        },
      }
    })
    ctx.add(Panel, {
      id: "models",
      region: "side",
      width: "narrow",
      list: (input) =>
        input.open.includes("models") ? [{ id: "models", title: "AgentRo", fallback: true }] : [],
      render: (panel) => (
        <Explorer
          login={LoginAction}
          panel={panel}
          ctx={ctx}
          favorites={ctx.stores.favorites}
          state={state()}
          error={error()}
          busy={busy()}
          refresh={() => void read(true)}
          open={open}
        />
      ),
    })
    ctx.add(ComposerPill, {
      id: "agentro",
      show(input) {
        const data = state()
        if (!data) return
        if (needsLogin())
          return {
            icon: "key",
            label: "AgentRo · Sign in",
            rows: [
              {
                id: "login",
                label: login.pending() ? "Cancel sign-in" : "Sign in with AgentRo",
                icon: "key",
                run: () => (login.pending() ? login.cancel() : void login.start()),
              },
              {
                id: "explore",
                label: "Browse models",
                icon: "models",
                run: () => ctx.layout.open(panelID, input.session),
              },
            ],
          }
        const current = input.screen.composer.model()
        const model = current?.providerID === "agentro" && data.models.find((m) => m.id === current.modelID)
        const wallet = !error() && data.wallet
        const warning = !wallet || wallet.available <= 0 || (wallet.limit > 0 && wallet.spent >= wallet.limit)
        const rows: ComposerPillRow[] = []
        if (model)
          rows.push({
            id: "model",
            label: model.name.length > 29 ? model.name.slice(0, 28) + "…" : model.name,
            icon: "check",
          })
        if (wallet && wallet.keyID)
          rows.push({
            id: "key",
            label: "Edit this key",
            icon: "key",
            run: () => open(editPath(wallet)),
          })
        rows.push(
          {
            id: "explore",
            label: "Browse models",
            icon: "models",
            run: () => ctx.layout.open(panelID, input.session),
          },
          { id: "refresh", label: "Refresh data", icon: "refresh", run: () => void read(true) },
          { id: "billing", label: "Add funds", icon: "credit-card", run: () => open("/app/billing") },
        )
        return {
          icon: "status",
          tone: warning ? "warning" : undefined,
          rows,
          label:
            "AgentRo · " +
            (wallet ? money(wallet.available) : data.auth === "rejected" ? "Reconnect" : "Unavailable"),
        }
      },
    })
  },
})
