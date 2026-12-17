import ui = require("@opencode/ui")
import { brands } from "./brands"
import type { Model } from "../src/types"
export const amount = (n: number) => {
  const [whole, fraction] = String(n).split(".")
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "")
}
export const money = (n: number) => amount(n) + " Toman"
export const icon = (name: string, size = 16) =>
  ui.image({ src: "icons/" + name + ".svg", w: size, h: size, fit: "contain" })
export function logo(m: Model) {
  const key = m.creator.toLowerCase().replace(/[^a-z0-9]/g, "")
  const brand = Object.prototype.hasOwnProperty.call(brands, key) ? brands[key] : null
  return brand
    ? ui.col({ pad: 5, radius: 8, fill: "#f4f6fb" }, [icon(brand, 21)])
    : ui.col({ w: 31, h: 31, center: true, radius: 8, fill: "status-info-bg" }, [
        ui.text((m.creator || m.name).slice(0, 2).toUpperCase(), { weight: "medium", color: "status-info" }),
      ])
}
export const heading = (name: string, title: string) =>
  ui.row({ align: "center", gap: 7 }, [
    icon(name),
    ui.text(title, { weight: "medium", color: "text-strong" }),
  ])
export const tag = (text: string, good = false) =>
  ui.col({ px: 7, py: 3, radius: 6, fill: good ? "status-success-bg" : "surface-2" }, [
    ui.text(text, { size: 11, color: good ? "status-success" : "text-base" }),
  ])
export const stat = (title: string, value: string, color: ui.Color = "text-strong") =>
  ui.col({ grow: 1, minW: 80, gap: 3 }, [
    ui.text(title, { size: 11, color: "text-muted" }),
    ui.text(value, { weight: "medium", size: 14, color }),
  ])
export const ring = (label: string, value: number, color: ui.Color) =>
  ui.row({ grow: 1, align: "center", gap: 8 }, [
    ui.progressCircle({ percentage: value, size: 30, progress: color, appearance: "indicator" }),
    stat(label, amount(value) + "%"),
  ])
export function action(name: string, title: string, onPress: () => void, primary = false) {
  return ui.row(
    {
      align: "center",
      justify: "center",
      grow: 1,
      gap: 7,
      px: 11,
      py: 9,
      fill: primary ? "#176e64" : "surface-2",
      hover: primary ? "#178274" : "surface-hover",
      radius: 8,
      cursor: "pointer",
      focusable: true,
      onPress,
      label: title,
    },
    [icon(name), ui.text(title, { weight: "medium", color: primary ? "#ffffff" : "text-strong" })],
  )
}
export function history(series?: number[]) {
  if (!series || series.length < 2) return null
  const low = Math.min(...series),
    high = Math.max(...series)
  return ui.col({ gap: 6 }, [
    ui.row({ align: "center", gap: 8, wrap: true }, [
      heading("activity", "Discount history"),
      ui.spacer(),
      ui.text(low === high ? amount(low) + "%" : amount(low) + "–" + amount(high) + "%", {
        size: 12,
        color: "status-success",
      }),
    ]),
    ui.row(
      { align: "end", gap: 3, h: 38, w: "full" },
      series.map((value) =>
        ui.col({
          grow: 1,
          radius: 3,
          h: high === low ? 18 : 5 + Math.round((33 * (value - low)) / (high - low)),
          fill: "#23b69c",
          help: amount(value) + "% off",
        }),
      ),
    ),
  ])
}
