import { price as rate, money } from "./money"
import type { PermissionEvaluation } from "@opencode/plugin/promise/permission"
import { setTimeout as delay } from "node:timers/promises"
import { join } from "node:path"
import type * as Tool from "@opencode/plugin/promise/tool"
import type { Plugin } from "@opencode/plugin"
import { z } from "zod"
import { entries, feed, wallet } from "./catalog"
import { randomUUID } from "node:crypto"
import { destination, resultImage, sourceImage } from "./image-files"
import { requestHeaders, type Options } from "./provider"
import type { Model } from "./types"

// Also cover a manually configured AgentRo image model, even with imageTools disabled.
export function guardImageGeneration(event: PermissionEvaluation) {
  if (event.action !== "generate_image" || !event.resources.some((id) => id.startsWith("agentro/"))) return
  if (event.effect === "deny") return
  event.effect = "deny"
  event.message = "AgentRo images require a price review. Use agentro_image if enabled."
}

const input = z.strictObject({
  action: z.enum(["list", "generate", "edit"]),
  model: z
    .string()
    .min(1)
    .max(200)
    .optional()
    .describe("Exact AgentRo slug. For list, optional search text."),
  prompt: z.string().trim().min(1).max(4000).optional(),
  source: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[^\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/)
    .optional()
    .describe("For edits only. Workspace-relative PNG, JPEG or WebP up to 5 MiB."),
  shape: z.enum(["square", "landscape", "portrait"]).optional(),
  name: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/)
    .optional()
    .describe("Output filename stem, no folder or extension."),
})
const shapes = {
  square: ["1:1", "1024x1024"],
  landscape: ["3:2", "1536x1024"],
  portrait: ["2:3", "1024x1536"],
} as const
// Desktop formats the description as Markdown. Keep user-controlled text inside one literal.
function literal(text: string) {
  return (
    "`" +
    JSON.stringify(text).replace(
      /[`\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    ) +
    "`"
  )
}
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 })
function estimate(m: Model, size?: string) {
  if (m.unitPrice && (m.unit === "image" || m.unit === "megapixel")) {
    if (m.unit === "megapixel" && m.ratios?.length)
      return {
        unitRate: m.unitPrice,
        text: "Variable · " + rate(m.unitPrice) + " Toman per megapixel. Total depends on output dimensions.",
      }
    const [width, height] = (size ?? "1024x1024").split("x").map(Number)
    const mp = m.unit === "megapixel" ? (width * height) / 1e6 : 1
    const price = m.unitPrice * mp
    return {
      price,
      text: "From " + rate(price) + " Toman" + (m.unit === "megapixel" ? " (" + fmt(mp) + " MP)" : ""),
    }
  }
  if (m.inputPrice != null && m.outputPrice != null && (m.inputPrice || m.outputPrice))
    return {
      tokenRates: [m.inputPrice, m.outputPrice],
      text:
        "Variable · " +
        rate(m.inputPrice) +
        " input / " +
        rate(m.outputPrice) +
        " output Toman per 1M tokens. Total unknown.",
    }
}
type Host = Pick<Plugin.Context, "session" | "permission" | "location">
type Services = {
  secret: () => Promise<string | undefined>
  get: (path: string, signal: AbortSignal, key: string) => Promise<unknown>
  refresh: () => Promise<void>
  signal: AbortSignal
  config: Options
}
async function approval(
  host: Host,
  sessionID: string,
  title: string,
  description: string,
  signal: AbortSignal,
) {
  const forms = host.session.form
  signal.throwIfAborted()
  const form = await forms.create({
    sessionID,
    title,
    fields: [
      {
        type: "string",
        key: "decision",
        title: "Approve this one image?",
        description,
        required: true,
        custom: false,
        options: [
          { label: "Cancel", value: "cancel" },
          { label: "Approve one paid image", value: "approve" },
        ],
      },
    ],
  })
  const ref = { sessionID, formID: form.id }
  let settled = false
  try {
    while (!signal.aborted) {
      const { state } = await forms.get(ref)
      if (state.status !== "pending") {
        settled = true
        return state.status === "answered" && state.answer.decision === "approve" ? form.id : undefined
      }
      await delay(500, undefined, { signal })
    }
  } finally {
    if (!settled) await forms.cancel(ref).catch(() => undefined)
  }
}

export function imageTool(host: Host, services: Services): Tool.Info<typeof input> {
  const pending = new Set<string>()
  return {
    name: "agentro_image",
    description:
      "List AgentRo image models for free, generate one image, or edit a workspace image. Use list for exact slugs. Only request a render when the user asks for an image. An interactive form shows pricing and requires separate approval. Never retry a render automatically. Returns a new local file path.",
    input,
    options: { codemode: false },
    async execute(args, call) {
      const { sessionID, agent, messageID, id } = call
      const { action, model, prompt, source, shape, name } = args
      const render = action !== "list"
      const { config } = services
      if (render && (call.automation || call.codemode))
        return { content: "Images require an interactive chat." }
      if (render && config.mediaMaxCostToman)
        return { content: "Image requests cannot guarantee your mediaMaxCostToman limit. No request sent." }
      if (render && (!model || !prompt || Boolean(source) !== (action === "edit")))
        return { content: "Provide a model and prompt. Include a workspace source file only for edits." }
      if (pending.has(sessionID))
        return { content: "An image request is already in progress in this session." }
      const signal = AbortSignal.any([call.signal, services.signal])
      let denied = false
      const permission = (action: string, path: string) =>
        host.permission
          .assert({
            sessionID,
            agent,
            action,
            resources: [path],
            source: { type: "tool", messageID, id },
          })
          .catch((error) => {
            denied = true
            throw error
          })
      pending.add(sessionID)
      let submitted = false,
        receipt = ""
      try {
        await permission("agentro_image", action)
        const secret = await services.secret()
        if (!secret) return { content: "Connect AgentRo before using image tools." }
        const catalog = async () => {
          const rows = feed.parse(await services.get("/v1/models", signal, secret)).data
          return entries({ rows, stats: [], updatedAt: "" })
            .map((e) => e.model)
            .filter((m) => m.imageAction && estimate(m))
        }
        const models = await catalog()
        if (!render) {
          const matches = models.filter(
            (m) =>
              (m.id + " " + m.name + " " + m.imageAction)
                .toLowerCase()
                .includes(model?.toLowerCase() ?? "") &&
              (!config.zdr || m.zdr),
          )
          return {
            content:
              matches
                .map((m) =>
                  [m.id, m.imageAction, estimate(m)?.text, m.ratios?.join(", ")].filter(Boolean).join(" · "),
                )
                .join("\n") || "No matching image models.",
          }
        }
        const m = models.find((m) => m.id === model && m.imageAction === action)
        if (!m)
          return { content: "Model unavailable for this operation. Use action=list for available slugs." }
        const session = await host.session.get({ sessionID })
        if (session.parentID) return { content: "Request images in the main session." }
        const folder = session.location.directory ?? host.location.directory
        const target = await destination(folder, name ?? "agentro")
        const canvas = shape ?? (m.unit === "megapixel" && !m.ratios?.length ? "square" : undefined)
        const [ratio, size] = canvas ? shapes[canvas] : []
        const ratios = !!m.ratios?.length
        if (ratio && ratios && !m.ratios?.includes(ratio))
          return { content: "Unsupported shape. Choose a supported ratio or omit shape." }
        const resolution = ratios ? m.resolutions?.[0] : undefined
        const options = ratios
          ? { resolution, aspect_ratio: ratio }
          : { size, n: 1, response_format: "b64_json" }
        const quote = estimate(m, size)!
        const w = wallet(await services.get("/v1/me/balance", signal, secret))
        if ((config.zdr || w.zdr || w.accountZdr) && !m.zdr)
          return { content: "Choose an image model with zero data retention." }
        const credit = w.limit > 0 ? Math.min(w.available, w.limit - w.spent) : w.available
        if (credit <= 0 || credit < (quote.price ?? 0))
          return { content: "Insufficient available balance or key credit for this estimate." }
        let image: string | undefined
        if (source) {
          try {
            image = await sourceImage(target.root, source, (file) => permission("read", file))
          } catch (error) {
            if (denied) throw error
            return {
              content:
                "Use a regular PNG, JPEG or WebP file up to 5 MiB inside this workspace. Hidden paths and links are unsupported.",
            }
          }
        }
        const output = join(target.root, target.stem)
        await permission("edit", output + ".*")
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(180000)])
        const details = [
          quote.text + " · One paid " + (source ? "edit" : "image"),
          "Actual cost can be higher. No hard cap. Available " + rate(w.available) + " Toman.",
          [literal(m.id), (ratios ? ratio : size) ?? "Default shape", resolution && literal(resolution)]
            .filter(Boolean)
            .join(" · "),
          source && "Upload to AgentRo: " + literal(source),
          "Save new file: " +
            literal(output) +
            " (format detected). If saving fails, use a private temporary folder.",
          "Prompt sent to AgentRo: " + literal(prompt!),
        ]
          .filter(Boolean)
          .join("  \n")
        const key = await approval(
          host,
          sessionID,
          action === "edit" ? "AgentRo · Edit image" : "AgentRo · Generate image",
          details,
          deadline,
        )
        if (!key) return { content: "Image cancelled. No charge. Do not retry." }
        const fresh = (await catalog()).find((row) => row.id === model)
        if (
          !fresh ||
          fresh.imageAction !== action ||
          JSON.stringify(estimate(fresh, size)) !== JSON.stringify(quote) ||
          JSON.stringify([fresh.ratios, fresh.resolutions, fresh.zdr]) !==
            JSON.stringify([m.ratios, m.resolutions, m.zdr]) ||
          secret !== (await services.secret()) ||
          (await host.session.get({ sessionID })).location.directory !== session.location.directory
        )
          return {
            content:
              "The model, price, workspace or account changed. No request sent. Request a fresh quote.",
          }
        await call.progress({ title: "Rendering one image · " + model })
        deadline.throwIfAborted()
        submitted = true
        const response = await fetch(
          "https://agentro.ir/v1/images/" + (action === "edit" ? "edits" : "generations"),
          {
            method: "POST",
            headers: {
              ...requestHeaders(config),
              "Content-Type": "application/json",
              Authorization: "Bearer " + secret,
              "Idempotency-Key": randomUUID(),
            },
            body: JSON.stringify({ model, prompt, image, ...options }),
            redirect: "error",
            signal: AbortSignal.any([signal, AbortSignal.timeout(300000)]),
          },
        )
        const cost = response.headers.get("X-Agentro-Cost-Toman"),
          request = response.headers.get("X-Agentro-Request-Id")
        receipt = [
          cost && /^\d+(\.\d+)?$/.test(cost) ? money(Number(cost)) : "Check Activity for the final charge",
          request && /^[a-zA-Z0-9_-]{1,128}$/.test(request) ? "Request " + request : "",
        ]
          .filter(Boolean)
          .join(" · ")
        if (response.status === 402 && !cost) {
          return {
            content:
              "HTTP 402 · Insufficient credit for the required reservation, which may exceed the estimate. No image submitted for rendering. Check your wallet before trying again.",
          }
        }
        if (!response.ok) {
          receipt = "HTTP " + response.status + " · " + receipt
          throw Error()
        }
        const result = await resultImage(
          response,
          secret,
          AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        )
        const { file, temporary } = await target.save(result)
        return {
          content:
            (temporary
              ? "Workspace save failed. Move this temporary recovery file before cleanup: "
              : "Saved ") +
            file +
            " · " +
            model +
            " · " +
            receipt,
        }
      } catch (error) {
        if (denied) throw error
        return {
          content: submitted
            ? "Image not saved. You may have been charged. Check AgentRo Activity before trying again. Do not retry automatically. " +
              receipt
            : "Image request stopped before submission. Check access, wallet and session approval. No charge.",
        }
      } finally {
        pending.delete(sessionID)
        if (submitted) void services.refresh().catch(() => undefined)
      }
    },
  }
}
