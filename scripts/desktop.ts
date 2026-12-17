import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs"
import { brands } from "../desktop/brands"
const root = "dist/desktop"
mkdirSync(root + "/icons", { recursive: true })
copyFileSync("desktop/plugin.toml", root + "/plugin.toml")
copyFileSync("mark.svg", root + "/icons/agentro.svg")
copyFileSync("LICENSE-lobe-icons", root + "/LICENSE-lobe-icons")
for (const name of new Set(Object.values(brands))) {
  const source = readFileSync("node_modules/@lobehub/icons-static-svg/icons/" + name + ".svg", "utf8")
  writeFileSync(
    root + "/icons/" + name + ".svg",
    source.replaceAll("1em", "32").replaceAll("currentColor", "#191d27"),
  )
}
for (const [name, color] of Object.entries({
  wallet: "#23b69c",
  plus: "#ffffff",
  activity: "#4698f0",
  "key-round": "#a783f7",
  megaphone: "#ff9959",
  boxes: "#419af3",
  "chart-no-axes-column": "#23b69c",
  sparkles: "#b28aff",
  clock: "#52b3ed",
  "arrow-up-right": "#8294a8",
  "shield-check": "#23b69c",
  star: "#edaa30",
  "chevron-right": "#8294a8",
  "settings-2": "#a783f7",
  zap: "#e7ab36",
  layers: "#758cff",
})) {
  const source = readFileSync("node_modules/lucide-static/icons/" + name + ".svg", "utf8")
  writeFileSync(root + "/icons/" + name + ".svg", source.replaceAll("currentColor", color))
}
