import type { Model } from "./types"

export function imageOperation(m: Model) {
  if (m.modality !== "image" || m.async || m.offers === 0) return
  if (m.unitPrice && !["image", "megapixel"].includes(m.unit ?? "")) return
  if (!(m.unitPrice && m.unitPrice > 0) && !m.inputPrice && !m.outputPrice) return
  const allowed = (op: string) => !m.operations?.length || m.operations.includes(op)
  if (m.endpoint === "/v1/images/edits" && allowed("edit")) return "edit"
  if (m.endpoint === "/v1/images/generations" && allowed("generate")) return "generate"
  // Token-priced images have no media record. Require one explicit operation.
  if (!m.endpoint && m.inputPrice != null && m.operations?.length === 1) {
    if (m.operations[0] === "generate") return "generate"
    if (m.operations[0] === "edit") return "edit"
  }
}
