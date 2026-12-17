"use strict";

// package.json
var version = "1.8.2";

// src/money.ts
function price(value) {
  const rounded = Math.round(Math.abs(value));
  if (value !== 0 && !rounded) return value < 0 ? ">-1" : "<1";
  return (value < 0 ? "-" : "") + String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
var money = (value) => price(value) + " Toman";

// src/market.ts
var marketSorts = {
  "Best price": "best_price",
  "Price \u2191": "price_asc",
  "Price \u2193": "price_desc",
  "Discount \u2193": "discount",
  "Discount \u2191": "discount_asc",
  "Recently added": "recently_added",
  Trending: "trending",
  "Requests \u2193": "active",
  "Requests \u2191": "active_asc",
  "Market demand": "credits",
  "Offers \u2193": "sellers",
  "Offers \u2191": "sellers_asc",
  "Intelligence \u2193": "intelligence",
  "Intelligence \u2191": "intelligence_asc",
  "Name A\u2013Z": "name_asc"
};
var format = typeof Intl === "undefined" ? { format: (v) => String(v) } : new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
function recent(m, now = Date.now()) {
  const age = now / 1e3 - (m.addedAt ?? 0);
  return m.addedAt != null && age >= 0 && age <= 30 * 86400 && m.offers !== 0;
}
function playgroundPath(m) {
  return "/app/playground?model=" + encodeURIComponent(m.id);
}
function mediaFacts(m) {
  return [
    m.endpoint && m.endpoint + (m.async ? " \xB7 async" : ""),
    m.operations?.join(" \xB7 "),
    m.ratios?.length && "Aspect ratios \xB7 " + m.ratios.join(", "),
    m.resolutions?.length && "Resolutions \xB7 " + m.resolutions.join(", "),
    m.durations?.length && "Durations (seconds) \xB7 " + m.durations.join(", "),
    ...(m.tiers ?? []).map((t) => t.label + " \xB7 " + money(t.price) + " / " + t.unit),
    m.cacheHit != null && "Cache hit rate \xB7 " + format.format(m.cacheHit) + "%"
  ].filter(Boolean);
}
var order = {
  Catalog: () => 0,
  "Lowest input price": (m) => m.inputPrice ?? Infinity,
  "Lowest output price": (m) => m.outputPrice ?? Infinity,
  "First token": (m) => m.ttft ?? Infinity,
  Throughput: (m) => -(m.tps ?? -Infinity),
  Uptime: (m) => -(m.uptime ?? -Infinity),
  Context: (m) => -(m.context ?? -Infinity)
};

// src/settings.ts
var amount = (value) => value == null ? "Unlimited" : money(value);
function editPath(w) {
  return w.keyID ? "/app/keys?edit=" + w.keyID : "/app/keys";
}
function preferences(state) {
  const w = state.auth === "connected" ? state.wallet : void 0;
  const p = state.preferences;
  const saved = w?.routing ? [
    "Routing \xB7 " + w.routing,
    "Minimum discount \xB7 " + (w.minDiscount == null ? "Account default" : w.minDiscount + "%"),
    "Zero data retention \xB7 " + (w.zdr ? "Required" : "Inherit"),
    "Daily cap \xB7 " + amount(w.daily),
    "Monthly cap \xB7 " + amount(w.monthly),
    "Lifetime cap \xB7 " + amount(w.limit || void 0),
    w.rpm ? w.rpm + " requests/min" : "Account rate limit"
  ] : [];
  const requests = [
    "Routing \xB7 " + (p?.routing ?? w?.routing ?? "Key default"),
    "Minimum discount \xB7 " + (state.minDiscount ? state.minDiscount + "% (plugin)" : w?.minDiscount != null ? w.minDiscount + "% (key)" : w?.accountDiscount != null ? w.accountDiscount + "% (account)" : "Account default"),
    "Zero data retention \xB7 " + (w?.accountZdr ? "Required by account" : w?.zdr ? "Required by key" : p?.zdr ? "Required by plugin" : "No plugin requirement"),
    "Secret masking \xB7 " + (p?.maskSecrets ? "Requested" : "Default"),
    "Media ceiling \xB7 " + (p?.mediaMaxCostToman ? amount(p.mediaMaxCostToman) : "Not set"),
    "Preferred model \xB7 " + (p?.defaultModel ?? "Catalog order")
  ];
  if (p?.routing) requests[0] += " (plugin)";
  const creation = [
    p?.dailyLimitToman && "Daily cap \xB7 " + amount(p.dailyLimitToman),
    p?.monthlyLimitToman && "Monthly cap \xB7 " + amount(p.monthlyLimitToman)
  ].filter((line) => typeof line === "string");
  return { saved, requests, creation };
}

// desktop/brands.ts
var brands = {
  openai: "openai",
  google: "gemini-color",
  anthropic: "claude-color",
  deepseek: "deepseek-color",
  alibaba: "qwen-color",
  qwen: "qwen-color",
  meta: "meta-color",
  mistral: "mistral-color",
  mistralai: "mistral-color",
  xai: "grok",
  moonshotai: "kimi-color",
  moonshot: "kimi-color",
  zai: "zai",
  zhipuai: "zhipu-color",
  minimax: "minimax-color",
  microsoft: "microsoft-color",
  nvidia: "nvidia-color",
  bytedance: "bytedance-color",
  cohere: "cohere-color",
  perplexity: "perplexity-color",
  stepfun: "stepfun-color",
  stabilityai: "stability-color",
  blackforestlabs: "flux",
  ideogram: "ideogram"
};

// desktop/visuals.ts
var ui = require("@opencode/ui");
var amount2 = (n) => {
  const [whole, fraction] = String(n).split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "");
};
var icon = (name, size = 16) => ui.image({ src: "icons/" + name + ".svg", w: size, h: size, fit: "contain" });
function logo(m) {
  const key = m.creator.toLowerCase().replace(/[^a-z0-9]/g, "");
  const brand = Object.prototype.hasOwnProperty.call(brands, key) ? brands[key] : null;
  return brand ? ui.col({ pad: 5, radius: 8, fill: "#f4f6fb" }, [icon(brand, 21)]) : ui.col({ w: 31, h: 31, center: true, radius: 8, fill: "status-info-bg" }, [
    ui.text((m.creator || m.name).slice(0, 2).toUpperCase(), { weight: "medium", color: "status-info" })
  ]);
}
var heading = (name, title) => ui.row({ align: "center", gap: 7 }, [
  icon(name),
  ui.text(title, { weight: "medium", color: "text-strong" })
]);
var tag = (text, good = false) => ui.col({ px: 7, py: 3, radius: 6, fill: good ? "status-success-bg" : "surface-2" }, [
  ui.text(text, { size: 11, color: good ? "status-success" : "text-base" })
]);
var stat = (title, value, color = "text-strong") => ui.col({ grow: 1, minW: 80, gap: 3 }, [
  ui.text(title, { size: 11, color: "text-muted" }),
  ui.text(value, { weight: "medium", size: 14, color })
]);
var ring = (label, value, color) => ui.row({ grow: 1, align: "center", gap: 8 }, [
  ui.progressCircle({ percentage: value, size: 30, progress: color, appearance: "indicator" }),
  stat(label, amount2(value) + "%")
]);
function action(name, title, onPress, primary = false) {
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
      label: title
    },
    [icon(name), ui.text(title, { weight: "medium", color: primary ? "#ffffff" : "text-strong" })]
  );
}
function history(series) {
  if (!series || series.length < 2) return null;
  const low = Math.min(...series), high = Math.max(...series);
  return ui.col({ gap: 6 }, [
    ui.row({ align: "center", gap: 8, wrap: true }, [
      heading("activity", "Discount history"),
      ui.spacer(),
      ui.text(low === high ? amount2(low) + "%" : amount2(low) + "\u2013" + amount2(high) + "%", {
        size: 12,
        color: "status-success"
      })
    ]),
    ui.row(
      { align: "end", gap: 3, h: 38, w: "full" },
      series.map(
        (value) => ui.col({
          grow: 1,
          radius: 3,
          h: high === low ? 18 : 5 + Math.round(33 * (value - low) / (high - low)),
          fill: "#23b69c",
          help: amount2(value) + "% off"
        })
      )
    )
  ]);
}

// desktop/init.ts
var plugin = require("@opencode/plugin");
var ui2 = require("@opencode/ui");
var caption = (s) => ui2.text(s, { size: 12, color: "text-muted" });
var button = (text, onPress, pressed = false) => ui2.button({ text, variant: pressed ? "neutral" : "ghost", size: "small", onPress, pressed });
var row = (...nodes) => ui2.row({ gap: 4, align: "center", wrap: true }, nodes);
module.exports = plugin.defineWindow((ctx) => {
  let page = 0, pageKey = "";
  const pageSize = 16;
  const server = ctx.GetService("Server"), servers = ctx.GetService("Servers"), system = ctx.GetService("System");
  const composer = ctx.GetService("Composer"), layout = ctx.GetService("Layout");
  const favorites = ctx.GetService("Store").Value("favorites", []);
  const editor = ctx.CreateEditor();
  const changed = ctx.CreateSignal();
  const redraw = () => changed.Fire();
  const open = (path) => system.OpenExternal("https://agentro.ir" + path);
  let state, source = null, revision = 0, busy = false, error = "", filter = "Chat", sort = "Catalog", expanded = "", section = "Models";
  let loginError = "", cancel;
  const current = () => source === servers.Current() ? state : void 0;
  let notices = [];
  let noticeStatus = "Loading notices\u2026";
  let noticeVersion = 0;
  async function loadNotices() {
    const target = servers.Current();
    const version2 = ++noticeVersion;
    noticeStatus = "Loading notices\u2026";
    notices = [];
    redraw();
    if (!target) {
      noticeStatus = "Connect to an OpenCode server to see notices.";
      redraw();
      return;
    }
    try {
      const response = await server.RpcAsync("agentro", "notices", {}, { server: target, timeout: 15 });
      const items = (response.json?.output ?? response.json)?.items;
      if (!response.ok || !Array.isArray(items)) throw Error();
      if (version2 !== noticeVersion || target !== servers.Current()) return;
      notices = items;
      noticeStatus = items.length ? "" : "No public notices right now.";
    } catch {
      if (version2 === noticeVersion) noticeStatus = "Notices unavailable. Try Refresh.";
    } finally {
      if (version2 === noticeVersion) redraw();
    }
  }
  async function read(force = false) {
    const target = servers.Current();
    if (target !== source) {
      cancel?.();
      source = target;
      state = void 0;
      expanded = "";
      loginError = "";
    }
    if (section === "Updates") void loadNotices();
    const version2 = ++revision;
    busy = true;
    error = "";
    redraw();
    try {
      if (!target) throw Error();
      const call = async (method, input) => {
        const result = await server.RpcAsync("agentro", method, input, { server: target, timeout: 45 });
        if (!result.ok) throw Error();
        return result.json?.output ?? result.json;
      };
      const next = await call(force ? "refresh" : "list", {});
      if (!Array.isArray(next?.models)) throw Error();
      if (version2 !== revision || target !== servers.Current()) return;
      if (Object.prototype.hasOwnProperty.call(marketSorts, sort)) {
        try {
          const ranked = await call("sort", { sort: marketSorts[sort] });
          if (!Array.isArray(ranked?.models)) throw Error();
          next.models = ranked.models;
        } catch {
          if (version2 === revision) {
            sort = "Catalog";
            error = "Market order unavailable. Showing catalog order.";
          }
        }
      }
      if (version2 === revision && target === servers.Current()) state = next;
    } catch {
      if (version2 === revision) {
        state = void 0;
        error = "AgentRo unavailable. Check your connection and refresh.";
      }
    } finally {
      if (version2 === revision) {
        busy = false;
        redraw();
      }
    }
  }
  async function login() {
    if (cancel) {
      cancel();
      return;
    }
    const target = servers.Current();
    if (!target) return;
    const path = "/api/integration/agentro/connect/oauth";
    let attempt = "", stopped = false;
    const stop = () => {
      stopped = true;
      if (attempt) void server.RequestAsync("DELETE", attempt, void 0, { server: target }).catch(() => {
      });
      if (cancel === stop) cancel = void 0;
      redraw();
    };
    cancel = stop;
    loginError = "";
    redraw();
    try {
      const result = await server.RequestAsync("POST", path, { methodID: "browser" }, { server: target });
      const data = result.json;
      if (!result.ok || !data?.attemptID) throw Error();
      attempt = path + "/" + encodeURIComponent(data.attemptID);
      if (stopped || target !== servers.Current()) {
        stop();
        return;
      }
      if (data.mode !== "auto" || typeof data.url !== "string" || !data.url.startsWith("https://agentro.ir/oauth/authorize?"))
        throw Error();
      system.OpenExternal(data.url);
      while (!stopped && system.Now() < data.time.expires) {
        const status = await server.RequestAsync("GET", attempt, void 0, { server: target });
        if (stopped) return;
        if (!status.ok) throw Error();
        if (status.json?.status === "complete") {
          attempt = "";
          await read(true);
          return;
        }
        if (status.json?.status !== "pending") throw Error();
        await task.wait(1);
      }
      if (!stopped) throw Error();
    } catch {
      if (!stopped) {
        loginError = "Sign-in failed. Check your keys before retrying.";
        stop();
      }
    } finally {
      if (cancel === stop) {
        cancel = void 0;
        redraw();
      }
    }
  }
  function account() {
    const data = current(), wallet = data?.wallet;
    return ui2.col({ gap: 6 }, [
      row(
        icon("agentro", 36),
        ui2.col({ gap: 2 }, [
          caption("Available balance \xB7 v" + version),
          ui2.text(wallet ? money(wallet.available) : data?.auth === "connected" ? "Connected" : "AgentRo", {
            weight: "medium",
            size: 18,
            color: "text-strong"
          })
        ]),
        ui2.spacer(),
        ui2.button({ text: "Refresh", icon: "refresh", loading: busy, onPress: () => void read(true) })
      ),
      data && (data.auth === "disconnected" || data.auth === "rejected" || !!cancel) && ui2.button({
        text: cancel ? "Cancel sign-in" : "Sign in with AgentRo",
        variant: "primary",
        onPress: () => void login()
      }),
      cancel && caption("Approve key management in your browser to create one OpenCode key."),
      ...[error, loginError, data?.walletError, data?.catalogError].filter(Boolean).map((s) => caption(s))
    ]);
  }
  let metric = "spend";
  let day = "";
  function chart(wallet) {
    const days = wallet.usage;
    if (!days?.length) return null;
    const today = days[days.length - 1];
    const selected = days.find((d) => d.date === day) ?? today;
    const peak = Math.max(1, ...days.map((d) => d[metric]));
    const total = days.reduce((sum, d) => sum + d[metric], 0);
    return ui2.col({ gap: 9, fill: "surface-1", pad: 12, radius: 10 }, [
      heading("chart-no-axes-column", "Key usage \xB7 7 days (UTC)"),
      row(
        ...["spend", "requests", "tokens"].map(
          (key) => button(
            key[0].toUpperCase() + key.slice(1),
            () => {
              metric = key;
              redraw();
            },
            metric === key
          )
        )
      ),
      caption("Total \xB7 " + (metric === "spend" ? money(total) : amount2(total) + " " + metric)),
      ui2.row(
        { w: "full", gap: 3, align: "end" },
        days.map(
          (d) => ui2.col(
            {
              grow: 1,
              align: "center",
              gap: 3,
              onPress: () => {
                day = d.date;
                redraw();
              },
              help: d.date + " \xB7 " + (metric === "spend" ? money(d.spend) : amount2(d[metric]))
            },
            [
              ui2.col({
                w: "65%",
                h: d[metric] ? Math.max(4, Math.round(76 * d[metric] / peak)) : 2,
                fill: d === selected ? "#23b69c" : "#488bdd",
                radius: 3
              }),
              caption(d.date.slice(-2))
            ]
          )
        )
      ),
      ui2.text(selected.date + " \xB7 " + money(selected.spend)),
      caption(amount2(selected.requests) + " requests \xB7 " + amount2(selected.tokens) + " tokens"),
      wallet.daily ? ui2.col({ gap: 4 }, [
        caption("Today \xB7 " + money(today.spend) + " of " + money(wallet.daily)),
        ui2.col({ w: "full", h: 5, fill: "surface-selected", radius: 3 }, [
          ui2.col({
            w: `${Math.min(100, today.spend / wallet.daily * 100)}%`,
            h: 5,
            fill: "#23b69c",
            radius: 3
          })
        ])
      ]) : null
    ]);
  }
  function walletView() {
    const data = current(), w = data?.wallet;
    const settings = data && preferences(data);
    return ui2.col({ gap: 8 }, [
      row(
        action("plus", "Add funds", () => open("/app/billing"), true),
        action("activity", "Activity", () => open("/app/activity")),
        action("key-round", w?.keyID ? "Edit key" : "Keys", () => open(w ? editPath(w) : "/app/keys"))
      ),
      w && ui2.row({ gap: 12, pad: 12, radius: 10, fill: "surface-1", wrap: true }, [
        stat("Balance", money(w.balance)),
        stat("Reserved", money(w.reserved)),
        stat("Key spend", money(w.spent))
      ]),
      w && chart(w),
      ...(settings ? [
        ["Saved key", settings.saved],
        ["OpenCode requests", settings.requests],
        ["New browser keys", settings.creation]
      ] : []).flatMap(
        ([title, lines]) => lines.length ? [
          ui2.col({ gap: 8, pad: 12, radius: 10, fill: "surface-1" }, [
            heading(title === "Saved key" ? "key-round" : "settings-2", title),
            ...lines.map((line) => {
              const [key, value] = line.split(" \xB7 ");
              if (!value)
                return row(
                  caption("Rate limit"),
                  ui2.spacer(),
                  ui2.text(key, { weight: "medium", size: 12 })
                );
              return row(
                caption(key),
                ui2.spacer(),
                ui2.text(
                  value.replace(/^(\d+) Toman$/, (_, n) => money(Number(n))),
                  { weight: "medium", size: 12 }
                )
              );
            })
          ])
        ] : []
      )
    ]);
  }
  function modelRow(m) {
    const active = composer.Model();
    const selected = active?.providerId === "agentro" && active.modelId === m.id;
    const starred = favorites.Get().includes(m.id);
    const details = expanded === m.id;
    const op = current()?.preferences?.imageTools ? m.imageAction : void 0;
    const draft = () => {
      if (!op || !composer.Active()) return;
      composer.InsertText(
        (composer.Text() ? " " : "") + "Use agentro_image with " + m.id + " to " + (op === "edit" ? "edit [workspace image path] as follows: " : "generate an image of ")
      );
      composer.Focus();
    };
    return ui2.col({ gap: 9, pad: 12, fill: selected ? "surface-selected" : "surface-1", radius: 10 }, [
      ui2.row({ gap: 9, align: "center" }, [
        logo(m),
        ui2.col({ grow: 1, minW: 0, gap: 2 }, [
          ui2.text(m.name, { truncate: true, weight: "medium", size: 14, color: "text-strong", help: m.name }),
          caption(
            [m.modality, m.context && amount2(m.context) + " context", m.tps != null && m.tps + " tok/s"].filter(Boolean).join(" \xB7 ")
          )
        ]),
        ui2.button({
          text: starred ? "\u2605" : "\u2606",
          label: (starred ? "Unstar " : "Star ") + m.name,
          variant: "ghost",
          onPress: () => favorites.Set(starred ? favorites.Get().filter((id) => id !== m.id) : [...favorites.Get(), m.id])
        })
      ]),
      m.inputPrice != null && ui2.row({ gap: 10, wrap: true, align: "center" }, [
        stat("Input", price(m.inputPrice), "status-info"),
        stat("Output", m.outputPrice == null ? "\u2014" : price(m.outputPrice), "text-strong"),
        caption("Toman / 1M tokens")
      ]),
      m.unitPrice != null && ui2.text((m.startingPrice ? "From " : "") + money(m.unitPrice) + " / " + m.unit, {
        color: "status-info",
        weight: "medium"
      }),
      row(
        op ? ui2.button({
          text: op === "edit" ? "Draft edit" : "Draft image",
          variant: "outline",
          disabled: !composer.Active() || current()?.auth !== "connected" || !!current()?.preferences?.mediaMaxCostToman,
          onPress: draft,
          help: "Insert an editable request into chat. Nothing is sent."
        }) : ui2.button({
          text: selected ? "Selected" : m.selectable ? "Use model" : "Catalog only",
          variant: selected ? "neutral" : "outline",
          disabled: !!selected || !m.selectable || current()?.auth !== "connected" || !composer.Active(),
          onPress: () => {
            composer.SetModel("agentro", m.id);
            redraw();
          }
        }),
        button(details ? "Hide details" : "Details", () => {
          expanded = details ? "" : m.id;
          redraw();
        }),
        ui2.spacer(),
        m.offers === 0 ? tag("No offers") : m.discount ? tag(m.discount + "% off", true) : ui2.spacer()
      ),
      op && details && caption(
        current()?.preferences?.mediaMaxCostToman ? "Image requests cannot enforce the configured spending cap." : "Draft in chat, then review pricing before approving one image."
      ),
      details && modelDetails(m)
    ]);
  }
  function modelDetails(m) {
    return ui2.col({ gap: 12 }, [
      ui2.divider(),
      row(heading("zap", "Performance"), ui2.spacer(), caption(m.id)),
      row(
        ...[
          m.ttft != null && stat("First token", amount2(m.ttft) + " ms"),
          m.tps != null && stat("Throughput", m.tps + " tok/s"),
          m.output && stat("Max output", amount2(m.output))
        ].filter((v) => !!v)
      ),
      row(
        ...[
          m.uptime != null && ring("Uptime", m.uptime, "#23b69c"),
          m.cacheHit != null && ring("Cache hits", m.cacheHit, "#729bfa")
        ].filter((v) => !!v)
      ),
      m.cachePrice != null && row(
        stat("Cache read / 1M", money(m.cachePrice)),
        ...m.cacheWritePrice != null ? [stat("Cache write / 1M", money(m.cacheWritePrice))] : []
      ),
      history(m.discounts),
      row(
        ...[
          m.usageRank && stat("Demand", "#" + m.usageRank),
          m.requests24h != null && stat("Requests \xB7 24h", amount2(m.requests24h)),
          m.offers != null && stat("Active offers", amount2(m.offers)),
          m.intelligence != null && stat("Intelligence", amount2(m.intelligence)),
          m.trend != null && stat("Trend", amount2(m.trend))
        ].filter((v) => !!v)
      ),
      m.addedAt && caption("Added " + new Date(m.addedAt * 1e3).toISOString().slice(0, 10)),
      ...mediaFacts({ ...m, cacheHit: void 0 }).map((s) => caption(String(s))),
      row(
        ...m.features.map((f) => tag(f.replace(/_/g, " "))),
        ...m.zdr ? [tag("ZDR available", true)] : []
      ),
      row(
        ...m.playground ? [action("sparkles", "Image Playground", () => open(playgroundPath(m)))] : [],
        action(
          "arrow-up-right",
          "Model page",
          () => open("/models/" + m.id.split("/").map(encodeURIComponent).join("/"))
        )
      )
    ]);
  }
  function updates() {
    const list = (current()?.models ?? []).filter((m) => recent(m, system.Now())).sort((a, b) => b.addedAt - a.addedAt);
    return ui2.col({ scrollY: true, grow: 1, minH: 0, gap: 10 }, [
      row(
        heading("megaphone", "Notices"),
        ui2.spacer(),
        button("My notices \u2197", () => open("/app?updates=notices"))
      ),
      noticeStatus && ui2.col({ fill: "surface-1", radius: 8, pad: 12 }, [caption(noticeStatus)]),
      ...notices.map(
        (n) => ui2.col({ fill: "surface-1", pad: 12, gap: 7, radius: 10, dir: "auto" }, [
          row(tag(n.kind, n.kind === "feature"), ui2.spacer(), caption(n.date)),
          ui2.text(n.title, { weight: "medium", size: 14, dir: "auto" }),
          ui2.text(n.text, { dir: "auto" }),
          n.url.startsWith("https://agentro.ir/") && button(n.label || "View on AgentRo", () => system.OpenExternal(n.url))
        ])
      ),
      row(heading("sparkles", "New models"), ui2.spacer(), caption("Last 30 days")),
      !list.length && caption("No recent models in this catalog."),
      ...list.map(
        (m) => ui2.row(
          {
            gap: 10,
            pad: 10,
            radius: 9,
            fill: "surface-1",
            align: "center",
            cursor: "pointer",
            focusable: true,
            onPress: () => {
              section = "Models";
              filter = "All";
              editor.SetText(m.id);
              expanded = m.id;
              redraw();
            }
          },
          [
            logo(m),
            ui2.col({ gap: 3, minW: 0, grow: 1 }, [
              ui2.text(m.name, { truncate: true, weight: "medium" }),
              caption(m.modality + " \xB7 " + new Date(m.addedAt * 1e3).toISOString().slice(0, 10))
            ]),
            m.discount ? tag(m.discount + "% off", true) : null,
            icon("chevron-right")
          ]
        )
      )
    ]);
  }
  function panel() {
    const terms = editor.Text().toLowerCase().trim().split(/\s+/);
    const stars = favorites.Get();
    const models = (current()?.models ?? []).filter((m) => {
      if (filter === "Chat" && !m.selectable || filter === "Images" && m.modality !== "image" || filter === "New" && !recent(m, system.Now()) || filter === "Starred" && !stars.includes(m.id))
        return false;
      const text = [
        m.name,
        m.id,
        m.creator,
        m.modality,
        ...m.features,
        ...m.parameters,
        ...m.operations ?? [],
        m.endpoint,
        m.zdr ? "zdr" : ""
      ].join(" ").toLowerCase();
      return terms.every((q) => text.includes(q));
    });
    const key = JSON.stringify([filter, sort, terms]);
    if (key !== pageKey) {
      pageKey = key;
      page = 0;
    }
    page = Math.min(page, Math.max(0, Math.ceil(models.length / pageSize) - 1));
    const start = page * pageSize;
    const rank = order[sort];
    if (rank) models.sort((a, b) => rank(a) - rank(b));
    return ui2.col({ gap: 8, pad: 10, w: "full", h: "full" }, [
      account(),
      row(
        ...["Models", "Wallet", "Updates"].map(
          (name) => button(
            name,
            () => {
              section = name;
              if (section === "Updates") void loadNotices();
              redraw();
            },
            section === name
          )
        )
      ),
      section === "Wallet" ? ui2.col({ grow: 1, minH: 0, scrollY: true }, [walletView()]) : section === "Updates" ? updates() : ui2.col({ gap: 6, grow: 1, minH: 0 }, [
        ui2.field({
          w: "full",
          editor,
          placeholder: "Search models and capabilities",
          clearable: true
        }),
        row(
          ...["Chat", "Images", "Starred", "New", "All"].map(
            (name) => button(
              name,
              () => {
                filter = name;
                redraw();
              },
              filter === name
            )
          )
        ),
        row(
          caption(
            models.length + (models.length === 1 ? " model" : " models") + (filter === "New" ? " \xB7 30 days" : "")
          ),
          ui2.spacer(),
          ...models.length > pageSize ? [
            ui2.button({
              text: "\u2039",
              disabled: !page,
              onPress: () => {
                page--;
                redraw();
              }
            }),
            caption(page + 1 + " / " + Math.ceil(models.length / pageSize)),
            ui2.button({
              text: "\u203A",
              disabled: start + pageSize >= models.length,
              onPress: () => {
                page++;
                redraw();
              }
            })
          ] : [],
          ui2.select({
            value: sort,
            options: [...Object.keys(order), ...Object.keys(marketSorts)].map((label) => ({
              label,
              value: label
            })),
            onChange: (e) => {
              sort = e.value ?? "Catalog";
              void read();
            }
          })
        ),
        models.length ? ui2.col(
          { key: key + page, scrollY: true, grow: 1, minH: 0, gap: 8 },
          models.slice(start, start + pageSize).map(modelRow)
        ) : caption(busy ? "Loading models\u2026" : "No matching models.")
      ])
    ]);
  }
  ctx.AddPanel({ id: "models", title: "AgentRo", width: 340, render: panel });
  ctx.AddCommand({ id: "explore", title: "AgentRo: Explore models", run: () => layout.TogglePanel("models") });
  ctx.AddSettingsPage({
    id: "agentro",
    title: "AgentRo",
    render: () => ui2.col({ gap: 12 }, [account(), walletView()])
  });
  ctx.AddComposerPill({
    id: "balance",
    show: () => {
      const wallet = current()?.wallet;
      return {
        label: wallet ? "AgentRo \xB7 " + money(wallet.available) : "AgentRo",
        rows: [
          {
            id: "models",
            label: "Explore models",
            run: () => {
              section = "Models";
              layout.OpenPanel("models");
              redraw();
            }
          },
          {
            id: "usage",
            label: "Wallet and usage",
            run: () => {
              section = "Wallet";
              layout.OpenPanel("models");
              redraw();
            }
          },
          ...wallet ? [{ id: "key", label: "Edit this key", run: () => open(editPath(wallet)) }] : [{ id: "account", label: "Account settings", run: () => layout.OpenSettings("agentro") }],
          { id: "refresh", label: "Refresh", run: () => void read(true) },
          { id: "billing", label: "Add funds", run: () => open("/app/billing") }
        ]
      };
    },
    run: () => layout.OpenPanel("models")
  });
  editor.Changed.Connect(redraw);
  favorites.Changed.Connect(redraw);
  servers.Changed.Connect(() => {
    if (source !== servers.Current()) void read();
  });
  server.OnEvent("credential.").Connect(() => {
    state = void 0;
    void read();
  });
  ctx.Disposing.Connect(() => {
    revision++;
    cancel?.();
  });
  task.spawn(async () => {
    while (true) {
      await read();
      await task.wait(120);
    }
  });
});
