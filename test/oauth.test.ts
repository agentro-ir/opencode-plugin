import { test, expect } from "bun:test"
import { createHash } from "node:crypto"
import { authorize } from "../src/oauth"
import { options } from "../src/provider"

async function start(fail = false) {
  const events: string[] = []
  const controller = new AbortController()
  let challenge = ""
  const login = await authorize(
    options.parse({ dailyLimitToman: 50000, zdr: true }),
    controller.signal,
    async (url, init) => {
      expect(init.redirect).toBe("error")
      events.push(url)
      if (url.endsWith("/register")) {
        const registration = JSON.parse(String(init.body))
        expect(registration.token_endpoint_auth_method).toBe("none")
        expect(registration.redirect_uris[0]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/)
        return Response.json({ client_id: "client" })
      }
      if (url.endsWith("/token")) {
        const form = new URLSearchParams(String(init.body))
        challenge = createHash("sha256").update(form.get("code_verifier")!).digest("base64url")
        return Response.json({ access_token: "temporary", refresh_token: "never-store" })
      }
      if (url.endsWith("/revoke")) {
        expect(String(init.body)).toBe("token=temporary")
        return Response.json({ revoked: true })
      }
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer temporary")
      expect(JSON.parse(String(init.body)).params).toMatchObject({
        name: "create_api_key",
        arguments: { zdr_only: true, limit_daily_toman: 50000 },
      })
      return Response.json(
        fail
          ? { error: "private failure" }
          : { result: { structuredContent: { secret: "agr_live_" + "a".repeat(32) } } },
      )
    },
  )
  const params = new URL(login.url).searchParams
  const redirect = params.get("redirect_uri") + "?code=example&state=" + params.get("state")
  return { login, events, params, redirect, controller, challenge: () => challenge }
}

test("loopback rejects wrong state, exchanges PKCE once and drops the key management grant", async () => {
  const { login, events, params, redirect, challenge } = await start()
  expect(params.get("scope")).toBe("keys:write")
  expect(params.get("code_challenge_method")).toBe("S256")
  expect((await fetch(redirect + "wrong")).status).toBe(400)
  expect(events.length).toBe(1)
  expect((await fetch(redirect)).status).toBe(200)
  expect(challenge()).toBe(params.get("code_challenge")!)
  const value = await login.callback
  expect(value.access).toStartWith("agr_live_")
  expect(value.refresh).toBe("")
  await expect(login.submit(redirect)).rejects.toThrow()
  expect(events).toEqual([
    "https://agentro.ir/oauth/register",
    "https://agentro.ir/oauth/token",
    "https://mcp.agentro.ir/",
    "https://agentro.ir/oauth/revoke",
  ])
})
test("manual callback checks origin and revokes even after provisioning failure", async () => {
  const { login, redirect, events } = await start(true)
  await expect(login.submit(redirect.replace("127.0.0.1", "localhost"))).rejects.toThrow()
  await expect(login.submit(redirect)).rejects.toThrow("Sign-in failed")
  expect(events.at(-1)).toEndWith("/revoke")
})
test("denial and plugin unload stop before token exchange", async () => {
  for (const deny of [true, false]) {
    const { login, redirect, controller, events } = await start()
    if (deny) await fetch(redirect + "&error=access_denied")
    else controller.abort()
    await expect(login.callback).rejects.toThrow()
    expect(events.length).toBe(1)
  }
})
