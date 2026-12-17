import { row } from "./fixture"
export const pixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
export function imageRow(edit = false) {
  return {
    ...row,
    id: edit ? "canvas-edit" : "canvas",
    agentro: {
      ...row.agentro,
      modality: "image",
      input_modalities: ["text"],
      output_modalities: ["image"],
      operations: [edit ? "edit" : "generate"],
      display_name: "Canvas",
      pricing: { ...row.agentro.pricing, unit: "per_image" },
      media: {
        unit: "per_image",
        per_unit_toman: 12.34,
        endpoint: edit ? "/v1/images/edits" : "/v1/images/generations",
        async: false,
      },
    },
  }
}
