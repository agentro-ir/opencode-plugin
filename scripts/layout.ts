import { chromium } from "playwright"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const bundle = readFileSync("dist/gui-experimental.cjs", "utf8")
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.setContent(`<style>
 *{box-sizing:border-box;margin:0;padding:0;border:0}
 body{font-family:system-ui;background:light-dark(#fff,#161616);color:light-dark(#222,#eee);--text-strong:currentColor;--text-weak:#777;--border-base:light-dark(#ddd,#484848);--background-base:light-dark(#fff,#161616)}
 main{height:100vh;display:flex;flex-direction:column;overflow:hidden}
 </style><main></main>`)
  const solid = readFileSync("node_modules/solid-js/dist/solid.cjs", "utf8")
  const web = readFileSync("node_modules/solid-js/web/dist/web.cjs", "utf8")
  await page.addScriptTag({
    content: `(()=>{
 const modules={}
 function load(id,code){const exports={};new Function("exports","require",code)(exports,id=>modules[id]);return modules[id]=exports}
 const solid=load("solid-js",${JSON.stringify(solid)})
 load("solid-js/web",${JSON.stringify(web)})
 const Plugin={define:x=>x}
 modules.effect={Schema:{Array:()=>[]}}
 modules["@opencode/plugin/rpc"]={Rpc:Plugin}
 modules["@opencode/plugin/gui"]={Plugin,Store:{global:()=>[]},SettingsPage:"settings",Style:"style",Panel:"panel",MenuItem:"menu",ComposerPill:"pill"}
 const plugin=load("plugin",${JSON.stringify(bundle)}).default
 const example={id:"model",name:"OpenAI: GPT-6.2 Astra",creator:"OpenAI",modality:"text",selectable:true,features:["tools","vision","reasoning"],parameters:[],inputPrice:162814.12,outputPrice:814069.7,context:1050000,discount:93.27,ttft:5546,tps:98.9,uptime:95.1,offers:40,cachePrice:1234}
 const state={models:Array.from({length:228},(_,i)=>({...example,id:"model-"+i,name:i===0?example.name:i===1?"DeepSeek: DeepSeek V4.1 Flash 1017":i===2?"Example".repeat(12):"Model "+i,...(i===2?{inputPrice:123456789.45,offers:0}: {})})),auth:"connected",updatedAt:"2026-12-14T11:30:00Z",wallet:{usage:[6000,13000,0,18000,8700,25000,15700].map((spend,i)=>({date:"2026-12-"+(10+i),spend,requests:spend/100,tokens:spend*10})),daily:50000,available:1450000,balance:1500000,reserved:50000,availableUSD:6.15236,keyID:22,routing:"balanced",spent:123400,limit:0,rpm:120}}
 const rpc={sort:async()=>({models:state.models.map(m=>({...m,intelligence:99.75}))}),list:async()=>state,events:{on:(_,fn)=>{window.update=data=>fn({data:{...state,...data}});return ()=>{}}}}
 const registry={}
 solid.createRoot(()=>{
 plugin.setup({id:"agentro",signal:new AbortController().signal,client:{rpc:()=>rpc},stores:{favorites:{value:[]}},add:(k,v)=>registry[k]=v})
 const style=document.createElement("style");style.textContent=registry.style;document.head.append(style)
 document.querySelector("main").append(registry.panel.render({screen:{composer:{model:()=>undefined}}}))
 })
 })()`,
  })
  assert.deepEqual(errors, [])
  await page.waitForSelector("article", { timeout: 3000 })
  await page.selectOption("select", "Intelligence ↓")
  await page.waitForSelector(".ar-highlight")
  for (const [width, height] of [
    [312, 768],
    [240, 360],
    [420, 600],
    [190, 260],
    [660, 320],
  ]) {
    await page.setViewportSize({ width, height })
    for (const mode of ["dark", "light"]) {
      await page.evaluate((mode) => (document.documentElement.style.colorScheme = mode), mode)
      if (process.env.SHOTS) await page.screenshot({ path: `/tmp/agentro-${width}-${mode}.png` })
      for (const expanded of [true, false]) {
        const issues = await page.evaluate((expanded) => {
          document.querySelectorAll("details").forEach((el, i) => (el.open = expanded && i < 4))
          const panel = document.querySelector<HTMLElement>(".ar-explorer")!
          panel.scrollTop = 0
          const bounds = (selector: string) => panel.querySelector(selector)!.getBoundingClientRect()
          if (
            panel.clientHeight > innerHeight ||
            panel.clientHeight < innerHeight - 1 ||
            bounds(".ar-account").bottom > bounds(".ar-tools").top ||
            bounds(".ar-tools").bottom > bounds("article").top
          )
            return ["overlapping sections"]
          panel.scrollTop = panel.scrollHeight
          if (bounds("article:last-child").bottom > innerHeight + 1) return ["last model unreachable"]
          panel.scrollTop = 0
          return Array.from(document.querySelectorAll<HTMLElement>(".ar-explorer, .ar-explorer *"))
            .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
            .map(
              (el) =>
                el.tagName +
                "." +
                el.className +
                " " +
                el.clientWidth +
                " " +
                el.scrollWidth +
                " " +
                el.textContent?.slice(0, 20),
            )
            .slice(0, 6)
        }, expanded)
        if (process.env.SHOTS && expanded)
          await page.screenshot({ path: `/tmp/agentro-open-${width}-${mode}.png` })
        assert.deepEqual(issues, [], width + "px " + mode + " expanded=" + expanded + " overflow " + issues)
      }
    }
  }
  await page.setViewportSize({ width: 240, height: 360 })
  await page.selectOption("select", "Catalog")
  for (const auth of ["disconnected", "rejected", "unavailable", "connected"]) {
    await page.evaluate((auth) => {
      const update = (window as unknown as { update: (data: object) => void }).update
      update({ auth, models: [], wallet: undefined, catalogError: "Catalog offline. Try refreshing." })
    }, auth)
    assert.equal(await page.locator("article,.ar-wallet").count(), 0)
    assert.equal(
      await page.locator(".ar-login button").count(),
      auth === "disconnected" || auth === "rejected" ? 1 : 0,
    )
    assert.equal(await page.locator(".ar-explorer").evaluate((el) => el.scrollWidth <= el.clientWidth), true)
    assert.match(await page.locator(".ar-results").innerText(), /No models/)
  }
  assert.deepEqual(errors, [])
  console.log("Chromium layout checks passed")
} finally {
  await browser.close()
}
