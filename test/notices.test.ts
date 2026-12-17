import { expect, test } from "bun:test"
import { publicNotices } from "../src/notices"
const item = {
  title: "Catalog news",
  kind: "feature",
  published_at: "2026-12-01T10:00:00Z",
  body: JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hello" },
          { type: "hardBreak" },
          { type: "text", text: "<strong>World</strong>" },
        ],
      },
    ],
  }),
  url: "/models",
  label: "View models",
}
test("public notices are plain text with same-origin actions only", () => {
  const items = publicNotices({
    user: 0,
    notices: [
      item,
      { ...item, url: "//example.org" },
      { ...item, url: "javascript:alert(1)" },
      { ...item, url: "https://agentro.ir.other.invalid/" },
      { ...item, body: "bad" },
      { ...item, expires_at: "2020-01-01T00:00:00Z" },
    ],
  })
  expect(items.map((i) => i.url)).toEqual(["https://agentro.ir/models", "", "", ""])
  expect(items[0].text).toBe("Hello\n<strong>World</strong>")
  expect(publicNotices({ user: 0, notices: null })).toEqual([])
  expect(() => publicNotices({ user: 123, notices: [item] })).toThrow()
})
