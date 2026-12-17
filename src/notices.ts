import { z } from "zod"

const notice = z.object({
  title: z.string().min(1),
  kind: z.enum(["info", "feature", "warning", "maintenance"]),
  body: z.string().max(64000),
  published_at: z.iso.datetime({ offset: true }),
  expires_at: z.iso.datetime({ offset: true }).nullish(),
  url: z.string().default(""),
  label: z.string().default(""),
})
interface Node {
  type: string
  text?: string
  content?: Node[]
}
function plain(node: Node, depth = 0): string {
  if (depth > 16) throw Error()
  if (node.type === "text") return typeof node.text === "string" ? node.text : ""
  if (node.type === "hardBreak") return "\n"
  const text = (node.content ?? []).map((child) => plain(child, depth + 1)).join("")
  if (node.type === "listItem") return "• " + text.trim() + "\n"
  return ["paragraph", "heading", "blockquote"].includes(node.type) ? text + "\n" : text
}
export function publicNotices(value: unknown) {
  const feed = z.object({ user: z.literal(0), notices: z.array(z.unknown()).max(30).nullable() }).parse(value)
  return (feed.notices ?? []).flatMap((raw) => {
    try {
      const n = notice.parse(raw)
      if (n.expires_at && Date.parse(n.expires_at) <= Date.now()) return []
      const root = JSON.parse(n.body)
      if (root.type !== "doc") return []
      const text = plain(root).trim()
      if (!text) return []
      let url = ""
      if (n.url && /^(\/[^/]|https:\/\/)/.test(n.url)) {
        const link = new URL(n.url, "https://agentro.ir")
        if (
          link.protocol === "https:" &&
          !link.username &&
          !link.password &&
          link.origin === "https://agentro.ir"
        )
          url = link.href
      }
      return [{ title: n.title, kind: n.kind, text, date: n.published_at.slice(0, 10), url, label: n.label }]
    } catch {
      return []
    }
  })
}
