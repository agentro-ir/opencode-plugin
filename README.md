<div align="center">
  <img src="./mark.svg" width="72" alt="">
  <h1>AgentRo for OpenCode</h1>
  <p>Sign in once. Pick a model in OpenCode. Track your wallet in Toman.</p>
  <a href="https://github.com/agentro-ir/opencode-plugin/actions/workflows/check.yml"><img alt="Checks" src="https://github.com/agentro-ir/opencode-plugin/actions/workflows/check.yml/badge.svg"></a>
  <a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-0284c7"></a>
  <p><a href="#install">Install</a> · <a href="#update">Update</a> · <a href="#images-in-chat">Images</a> · <a href="#gallery">Gallery</a> · <a href="./INSTALL.md">Agent instructions</a> · <a href="#track-key-usage">Usage</a> · <a href="#model-limits">Model limits</a> · <a href="#options-for-opencode-2">Options</a> · <a href="https://agentro.ir/models">Live catalog</a></p>
  <a href="./docs/screenshots/details.png"><img src="./docs/screenshots/details.png" width="47%" alt="Model performance, uptime, cache hits and discount history"></a>
  <a href="./docs/screenshots/usage.png"><img src="./docs/screenshots/usage.png" width="47%" alt="Seven days of spending, today’s cap and wallet controls"></a>
  <p>OpenCode Desktop 2.6.1 · Sample wallet data · Click any screenshot to enlarge</p>
</div>

## Install

Run `opencode --version` and `opencode plugin --help` first. Choose **one** of the following paths. Use the same account and machine as the OpenCode client you want to connect.

### OpenCode 1.x · `plugin <module>`

Tested on 1.19.6. Use the global flag so the plugin is available outside the current project.

```sh
opencode plugin --global 'git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.2'
opencode auth login --provider agentro --method browser
```

For an existing key, use `opencode auth login --provider agentro --method 'API key'`. Restart OpenCode and check `opencode models agentro`. This version supports authentication, chat models and `/agentro-login` help. The Desktop panel, wallet, market rankings and other plugin commands below require OpenCode 2.

**Got “URL is invalid” or “Detected tui target”?** OpenCode 1 treats the first positional login argument as a URL. Use `--provider agentro`. If an earlier install only added a TUI entry, remove just that old AgentRo entry from the `tui.json` or `tui.jsonc` path printed by the installer. Preserve other plugins. Install the pinned version above and confirm the installer detects **server + tui**.

### OpenCode 2.x · `plugin add`

Tested on 2.6.1. Install the prebuilt Desktop panel and terminal plugin globally.

```sh
opencode plugin add 'git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.2'
```

Restart Desktop. Review the AgentRo package source and select **Enable**. Its only requested capability is `server-write`, used for plugin RPC including wallet refresh and sign-in. Choose **Settings → AgentRo → Sign in with AgentRo**, or use the same button in the **AgentRo** session panel. The built-in Providers screen can show **Config** for a manually defined provider. The plugin’s own Settings page checks the AgentRo connection independently.

For terminal sign-in, run `opencode auth login agentro --method browser`. To reuse a key, run `opencode auth login agentro --method key` and enter it at the masked prompt.

### Finish connecting

Approve **key management** in the browser only when you want a new dedicated **OpenCode** key. Each successful browser login creates another key. If already connected, skip login.

Restart open clients. Run `opencode models` and look for `agentro/`. Choose a model with tools in `/models`. Listing models and checking the wallet do not run inference. Sending a prompt uses prepaid credit.

**Installing with a coding agent?** Give it [INSTALL.md](./INSTALL.md). Never paste your API key or sign-in URL into a chat.

## Update

1. Check the version in Desktop as well as `opencode --version`. The native panel targets Desktop **2.6.1**. If you stay on Desktop 2.5.1, keep [v1.6.0](https://github.com/agentro-ir/opencode-plugin/releases/tag/v1.6.0) for its older panel.
2. Back up your config. On OpenCode 2, find the existing AgentRo package in `~/.config/opencode/opencode.json` or the project config. On OpenCode 1, update both `opencode.json` and `tui.json`. Replace only the Git tag, keeping all options and credentials. Running the install command again can create duplicates.

   ```text
   git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.2
   ```

3. Restart open clients. If prompted, review the source and enable AgentRo. Check `opencode auth list` and look for `agentro/` in `opencode models`. A connected account needs no new login.
4. Open **Add tab → AgentRo** and select **Refresh**. Check **Models** and **Wallet** without sending a prompt. To roll back, restore your previous tag and matching Desktop version.

## Gallery

| Browse and compare | Search image models |
| --- | --- |
| [![Catalog with provider logos and token prices](./docs/screenshots/desktop.png)](./docs/screenshots/desktop.png) | [![Image editing prices, capabilities and Playground link](./docs/screenshots/media.png)](./docs/screenshots/media.png) |
| **Updates and recent releases** | **Terminal model search** |
| [![Public notice area and new models by date](./docs/screenshots/updates.png)](./docs/screenshots/updates.png) | [![Terminal model search filtered by vision](./docs/screenshots/terminal.png)](./docs/screenshots/terminal.png) |

Prices are rounded to whole Toman for display. Positive amounts that round to zero show as `<1 Toman`. Prices and availability reflect the catalog at capture time. Desktop screenshots use a sample wallet and notice. Check the installed version beside **Available balance**.

## Images in chat

Use a tool-capable chat model in an interactive OpenCode 2 session. In Desktop, open **AgentRo → Models → Images** and choose **Draft image** or **Draft edit**. This inserts text at the cursor. Complete the description and replace the edit placeholder with a workspace path before sending. Your chat model stays selected.

You can also ask directly in chat.

> Use agentro_image to list landscape image models and compare their prices. Don’t render yet.

> Generate one landscape hero image of a glass greenhouse at sunrise. Use agentro_image and name the file greenhouse.

> Use agentro_image to edit assets/product.png. Keep the product and replace the background with warm gray.

**Review each charge.** Listing models makes no image request. A native form shows the model, shape, prompt, source if any, destination and estimated Toman price or variable token rates. Only **Approve one paid image** submits the image request. Each approval expires after three minutes. Regular chat usage may still be billed.

- AgentRo images use `agentro_image`. The plugin excludes them from OpenCode’s built-in `generate_image` and blocks that route for the `agentro/` provider even when `imageTools` is off. Other providers keep their existing behavior. The form is a client-side check. Only give trusted software access to your OpenCode server and credentials.
- The displayed price is a starting estimate. The final charge can be higher. Token-priced models have no fixed total. Setting `mediaMaxCostToman` blocks these renders because synchronous images cannot guarantee that ceiling.
- Edits upload a local PNG, JPEG or WebP of up to 5 MiB to AgentRo with your prompt. Use a relative path inside the session workspace. Hidden paths and links are excluded. Results up to 24 MiB are saved in that workspace with a unique suffix. Originals are preserved. If the workspace write fails, the plugin tries a private temporary directory. Move a recovery file to permanent storage before system cleanup.
- Check **Wallet → Activity** if the operation stops after submission. A render can still be billed. The plugin retries transient download failures only. It never automatically resubmits a render.
- The tool uses the connected AgentRo key. It requires no additional MCP grant. Use `"imageTools": false` to remove it. Paid calls are unavailable to unattended automations, Code Mode and child sessions.

## Track key usage

In the Desktop session panel, open **AgentRo → Wallet → Key usage · 7 days**. Switch between **Spend**, **Requests** and **Tokens**, then select a bar to see the daily total. If the key has a daily cap, the meter always tracks today, even when you select another day.

The chart covers the connected key across all clients that use it. It includes today and six previous UTC days. Requests include failures. Tokens combine input and output. Spend uses the current Toman conversion rate. Select **Refresh** for the latest figures. The screenshots use a sample account.

## Model limits

Install on the machine and account running OpenCode. Other clients using the same OpenCode provider can discover models under the same `agentro/` prefix. Remote environments have their own configurations.

OpenCode supplies model IDs, context windows, maximum output tokens, input formats, tool support and reasoning variants. A model with a 1,048,576-token window and 384,000-token output limit keeps both numbers. An app may reserve part of the window for output or compaction. Streaming requests ask for token usage. The host chooses which fields to show.

OpenCode estimates session costs from AgentRo’s USD rates per million input, output, cache-read and cache-write tokens. Routes, discounts and token accounting can change the final charge. Missing rates or usage may produce a zero estimate. Check [activity](https://agentro.ir/app/activity) for settled charges in Toman.

The plugin requests `GET /v1/models?currency=USD` and `GET /v1/me/balance?currency=USD&usage=7d`. These retain the Toman fields and add `agentro.pricing.alternate` and `alternate` respectively. The native panel displays wallet amounts in Toman. Older responses without the extra fields still work. Only the public catalog is cached on disk by the plugin.

## Find the right model

In the Desktop model picker, search for `agentro` to see the provider’s chat models. Use **Manage models** to restore any you hid.

For the explorer, open **AgentRo** from the session panel menu. **Recently added** sorts by the upstream catalog timestamp (`agentro.added_at`), with undated entries last. Expand **Details** to see the date. OpenCode treats dated models as releases and hides older entries by default, so the plugin keeps catalog dates separate from release dates. Star models to compare their prices and speed, then open **Wallet** to see how OpenCode routes your requests.

| In OpenCode | What you can do |
| --- | --- |
| Desktop → session panel menu → AgentRo | Search by name, creator or features such as `vision tools`. Sort by price, context, first-token latency, speed, uptime or discount. Star favorites and select **Use model** to switch. |
| Composer → AgentRo | Check spendable credit, open the catalog or wallet, refresh or add funds. |
| `/agentro` | Browse model details in the terminal. Scroll reports with the arrow keys or Page Down. Press Esc to close. Use `/models` to switch. |
| `/agentro-sort` | Choose a live market ranking, search within it and open model details. |
| `/agentro-variant` | Try low, medium or high when the model accepts a reasoning parameter. The feed does not specify which levels each model supports. |
| `/agentro-key` | Compare saved key settings with OpenCode’s request preferences and open the link for this exact key. |
| `/agentro-balance` | View available and reserved funds, key spend, caps and requests per minute. |
| `/agentro-updates` | List recent models and links to public and personal notices. |
| `/agentro-refresh` | Refresh the catalog, key restrictions and wallet. |

### Market rankings

Use the sort menu in the Desktop explorer or run `/agentro-sort` in the terminal. Both use AgentRo’s live ordering for the models your key can access. Searching and filtering preserve that order. The native model picker keeps its own ordering.

- **Best price** weights input at 98.5% and output at 1.5%. Media models use their starting price.
- **Price** sorts by media starting price or input price, falling back to output price. **Discount**, **Requests** (24 hours), **Offers** (active sellers) and **Intelligence** also support both directions.
- **Market demand** ranks models by market spending over 24 hours. Rank 1 means highest demand in your accessible catalog. Ties share a rank. The plugin receives ranks without spending amounts.
- **Trending**, **Recently added** and **Name A–Z** use the market trend score, upstream addition date and alphabetical order respectively.

Missing values sort last in either direction. A reported zero counts as a value. Open **Details** to see available metrics. Desktop also offers local sorts for token prices, speed, uptime and context.

**New** shows models added in the last 30 days, excluding models with zero offers. **Updates** loads public notices without credentials and shows their text and links above recent models. Select a model to open its details. **My notices** opens your private inbox using the account signed in to your browser. The plugin does not store notice bodies on disk.

Image models with Playground support have an **Image Playground** link in Details. Opening it does not submit a generation. Models with no explicit generation endpoint stay browse-only. Details include available cache-write prices, media operations, clip lengths and resolution or duration prices.

Only streaming chat models appear as prompt choices. The provider also registers native types for embeddings, decisions, speech and transcription when supported. **All** includes browse-only entries such as video, music and realtime models. Use the [media guide](https://docs.agentro.ir/media) for those endpoints.

Prices are current catalog estimates in Toman per million tokens or per displayed media unit. Actual charges depend on routing and usage. Market metrics include median time to first token (TTFT), tokens per second and uptime. Missing metrics stay blank. The plugin caches the public catalog across restarts and refreshes it every 15 minutes while running.

## Edit your connected key

In Desktop, open **Wallet** in the AgentRo panel. In the terminal, run `/agentro-key`. Compare **Saved on key** with **OpenCode requests** and any **New browser keys only** values. Use **Edit key** in the panel, **Edit this key** in the composer, or the terminal link to open the signed-in key editor, save your changes and run `/agentro-refresh`. The link contains only the numeric key ID. The dashboard checks ownership. If the server does not yet return a key ID, the link opens the keys list.

For example, if the key has a 20% discount floor and the plugin requests 35%, the request carries 35%. Remove `minDiscount` from the plugin configuration to follow changes made in the dashboard. Account or key ZDR requirements always apply.

## Optional account tools

On OpenCode 2, set `"mcp": true` in the plugin options to register the official remote server at `https://mcp.agentro.ir/`. Restart and use `opencode mcp auth agentro` for separate OAuth consent. The default is off. Existing server entries take precedence. OpenCode discovers the live tools, including `list_updates` when deployed. The requested scopes are `catalog:read` and `account:read`. These can expose private account data to your agent. The plugin never passes the inference key to MCP or requests spending access for this connection. For broader permissions, manage the server separately in OpenCode. See the [MCP guide](https://docs.agentro.ir/mcp).

## Options for OpenCode 2

Edit the existing plugin entry in `~/.config/opencode/opencode.json`. Keep your other plugins. All settings are optional.

```json
{
  "plugins": [
    {
      "package": "git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.2",
      "options": {
        "routing": "balanced",
        "minDiscount": 20,
        "dailyLimitToman": 50000,
        "maskSecrets": true
      }
    }
  ]
}
```

| Option | Effect |
| --- | --- |
| `routing` | Request `cheapest`, `fastest` or `balanced`. Omit to use the key default. |
| `minDiscount` | Integer from 0 to 100. A positive floor can reduce availability. |
| `zdr` | Require zero data retention routes. Defaults to false. |
| `maskSecrets` | Ask the gateway to mask recognized secrets. Always keep credentials out of prompts. |
| `imageTools` | Enable the interactive image tool on OpenCode 2. Defaults to true. |
| `mediaMaxCostToman` | Positive whole-Toman ceiling for media endpoints supporting cost limits. Does not cap chat. |
| `dailyLimitToman`, `monthlyLimitToman` | Positive whole-Toman caps for **new keys created by browser login**. Omitted caps are unset. |
| `defaultModel` | List this chat slug first in the provider inventory. OpenCode may sort its picker independently. Your selected model stays unchanged. |

When you approve browser login, the plugin sets the new key’s routing, ZDR, discount and budget preferences once. It then gives up key management access. Routing, discount, masking, ZDR and media options also apply to subsequent OpenCode requests. Only the dashboard can change an existing key’s saved limits through this workflow.

## Sign-in and privacy

Browser sign-in uses OAuth authorization code with S256 PKCE, a random state and a five-minute loopback callback on `127.0.0.1`. The plugin requests `keys:write`, calls AgentRo’s `create_api_key` tool and requests revocation of the temporary grant even on provisioning failure. OpenCode stores the dedicated inference key as the connection credential. The plugin saves no OAuth refresh token. You can use manual key entry if you prefer to avoid granting key management.

The plugin reads AgentRo’s public catalog and market data. When connected, it also reads your key’s model list and wallet. The UI receives selected model and wallet fields, never credentials. The plugin adds no analytics and does not send prompts to a separate service.

**Disconnect** removes the local connection. Revoke the key separately in [API keys](https://agentro.ir/app/keys). If sign-in was interrupted, check that page before retrying and review connected apps if the grant could not be revoked.

## Troubleshooting

- **No AgentRo models** — Check `opencode auth list`, restart OpenCode and refresh. An existing `providers.agentro` declaration takes precedence. Back up any custom settings before migrating.
- **Browser on another machine** — Use OpenCode’s redirect paste prompt if available, or choose key entry. Only paste a redirect into the OpenCode session that started it.
- **No route** — Check the key’s model allowlist, ZDR and discount floor. Check [service status](https://status.agentro.ir/) for outages.
- **Insufficient credit** — Compare available funds with key limits. [Top up](https://agentro.ir/app/billing) or adjust the key cap as appropriate.

## Development

```sh
ELECTRON_SKIP_BINARY_DOWNLOAD=1 bun install --frozen-lockfile
bun run check
bun x playwright install chromium --only-shell
bun run test:layout
bun run smoke
```

Checks cover formatting, strict TypeScript, catalog and wallet mapping, credential changes, OAuth callbacks, terminal commands and native panel interactions against a simulated host and DOM tests of the legacy bundle. The layout test uses Node 24 and Chromium to check both legacy themes from 190 to 660 pixels with a full catalog. The smoke test uses OpenCode 2.5.1 or 2.6.1 on PATH. It creates a temporary profile and routes both credential types to a loopback fixture. No AgentRo account or paid inference is needed. Run `bun run bundle` and commit the rebuilt `dist/desktop` and `dist/gui-experimental.cjs` with GUI changes.

Based in part on the Surplus OpenCode plugin. See [MIT license and credits](./LICENSE).
