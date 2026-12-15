import type { Context } from "@opencode/plugin/gui"
import { createSignal, onCleanup } from "solid-js"

export function browserLogin(ctx: Context, refresh: () => Promise<void>) {
  const [pending, setPending] = createSignal(false)
  const [error, setError] = createSignal("")
  let stop: (() => void) | undefined
  onCleanup(() => stop?.())
  async function start() {
    if (pending()) return
    setPending(true)
    setError("")
    const oauth = ctx.client.integration.oauth
    const input = { integrationID: "agentro", methodID: "browser" } as Parameters<typeof oauth.connect>[0]
    let cancelled = false
    let cancelAttempt: (() => void) | undefined
    const cancel = () => {
      cancelled = true
      cancelAttempt?.()
      setPending(false)
    }
    stop = cancel
    try {
      const { data } = await oauth.connect(input)
      const ref = { integrationID: input.integrationID, attemptID: data.attemptID }
      cancelAttempt = () => void oauth.cancel(ref).catch(() => undefined)
      if (cancelled) {
        cancelAttempt()
        return
      }
      const url = new URL(data.url)
      if (url.origin !== "https://agentro.ir" || url.pathname !== "/oauth/authorize" || data.mode !== "auto")
        throw Error()
      ctx.system.openExternal(data.url)
      while (!cancelled && Date.now() < data.time.expires) {
        const result = await oauth.status(ref)
        if (cancelled) return
        if (result.data.status === "complete") {
          cancelAttempt = undefined
          await refresh()
          return
        }
        if (result.data.status !== "pending") throw Error()
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
      if (!cancelled) throw Error()
    } catch {
      if (!cancelled) {
        cancelAttempt?.()
        setError("Sign-in did not finish. Check your AgentRo keys before retrying.")
      }
    } finally {
      if (stop === cancel) {
        stop = undefined
        setPending(false)
      }
    }
  }
  return { start, pending, error, cancel: () => stop?.() }
}
