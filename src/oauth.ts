import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { once } from "node:events"
import { Integration, type Credential } from "@opencode/plugin"
import type { Options } from "./provider"

const site = "https://agentro.ir"
const resource = "https://mcp.agentro.ir/"
const random = () => randomBytes(32).toString("base64url")
type Request = (url: string, init: RequestInit) => Promise<Response>

async function post(request: Request, url: string, body: URLSearchParams | object, token?: string) {
  const form = body instanceof URLSearchParams
  const response = await request(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: form ? body : JSON.stringify(body),
  })
  if (!response.ok) throw new Error("AgentRo sign-in failed (" + response.status + ").")
  return response.json()
}

async function provision(
  request: Request,
  params: URLSearchParams,
  options: Options,
): Promise<Credential.OAuth> {
  const { access_token: token } = await post(request, site + "/oauth/token", params)
  if (typeof token !== "string" || !token) throw new Error("Missing authorization.")
  try {
    const reply = await post(
      request,
      resource,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "create_api_key",
          arguments: {
            name: "OpenCode",
            routing_mode: options.routing,
            zdr_only: options.zdr,
            min_discount_pct: options.minDiscount || undefined,
            limit_daily_toman: options.dailyLimitToman,
            limit_monthly_toman: options.monthlyLimitToman,
          },
        },
      },
      token,
    )
    const access = reply?.result?.structuredContent?.secret
    if (typeof access !== "string" || !/^agr_live_[a-f0-9]{32}$/.test(access))
      throw new Error("Key creation failed.")
    // Only the newly minted inference key survives sign-in. It has no refresh token or scheduled expiry.
    return {
      type: "oauth",
      methodID: Integration.MethodID.make("browser"),
      access,
      refresh: "",
      expires: 8640000000000000,
    }
  } finally {
    await post(request, site + "/oauth/revoke", new URLSearchParams({ token })).catch(() => undefined)
  }
}

export async function authorize(options: Options, signal: AbortSignal, request: Request = fetch) {
  const verifier = random(),
    state = random()
  const server = createServer()
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("Cannot start sign-in.")
  const redirect_uri = "http://127.0.0.1:" + address.port + "/callback"
  const close = () => {
    server.close()
    server.closeAllConnections()
  }
  let client_id: string
  try {
    const registration = await post(request, site + "/oauth/register", {
      client_name: "AgentRo for OpenCode",
      redirect_uris: [redirect_uri],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
    })
    client_id = registration.client_id
    if (!client_id || typeof client_id !== "string") throw new Error()
    signal.throwIfAborted()
  } catch {
    close()
    throw new Error("Cannot register AgentRo sign-in. Try again or connect with an API key.")
  }
  const url = new URL(site + "/oauth/authorize")
  url.search = new URLSearchParams({
    client_id,
    redirect_uri,
    response_type: "code",
    scope: "keys:write",
    resource,
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString()
  const ttl = 5 * 60_000
  let used = false
  let accept!: (code: string) => void
  let cancel!: () => void
  const pending = new Promise<string>((resolve, reject) => {
    accept = resolve
    cancel = () => reject(new Error("AgentRo sign-in cancelled or expired."))
  })
  const timer = setTimeout(cancel, ttl)
  signal.addEventListener("abort", cancel, { once: true })
  const callback = pending
    .finally(() => {
      clearTimeout(timer)
      signal.removeEventListener("abort", cancel)
      server.close()
    })
    .then((code) =>
      provision(
        request,
        new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id,
          redirect_uri,
          code_verifier: verifier,
        }),
        options,
      ),
    )
    .catch(() => {
      throw new Error("Sign-in failed or cancelled. Check AgentRo → API keys before retrying.")
    })
  void callback.catch(() => undefined)

  async function submit(raw: string) {
    const target = new URL(raw)
    if (
      used ||
      target.origin + target.pathname !== redirect_uri ||
      target.searchParams.get("state") !== state
    )
      throw new Error("Invalid sign-in callback.")
    used = true
    const code = target.searchParams.get("code")
    if (!code || target.searchParams.has("error")) cancel()
    else accept(code)
    await callback
  }
  server.on("request", async (req, res) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("Connection", "close")
    res.setHeader("Content-Type", "text/plain; charset=utf-8")
    try {
      if (req.method !== "GET" || req.headers.host !== new URL(redirect_uri).host) throw new Error()
      await submit(new URL(req.url ?? "/", redirect_uri).href)
      res.end("AgentRo key created. Return to OpenCode to finish connecting.")
    } catch {
      res.writeHead(400).end("Sign-in failed or cancelled. Return to OpenCode.")
    }
  })
  return {
    mode: "auto" as const,
    url: url.href,
    expiresAt: Date.now() + ttl,
    callback,
    submit,
    instructions:
      "Approve key management to create an OpenCode API key. Disconnect removes it locally. Revoke it at agentro.ir/app/keys.",
  }
}
