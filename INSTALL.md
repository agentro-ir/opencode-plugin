# Install or update AgentRo for a user

Check `opencode --version` and `opencode plugin --help` on the target machine. Choose the matching CLI syntax. Preserve all unrelated settings, credentials and plugins.

## Update an existing installation

1. Check both the CLI and Desktop versions. Use Desktop 2.6.1 for the native panel. Keep plugin v1.6.0 on Desktop 2.5.1 unless the user approves upgrading Desktop.
2. Find the active config, normally `~/.config/opencode/opencode.json`. Check project overrides too. Back up the file and replace the existing AgentRo Git suffix with `#v1.8.1`. On OpenCode 1, also update the matching `tui.json` entry. Preserve options and credentials. For a local checkout, update the configured directory instead. Do not add a second copy.
3. Restart when safe. Desktop requests only `server-write` for RPC and sign-in. Have the user review the source and enable the plugin. Verify with `opencode auth list`, `opencode models` and **Add tab → AgentRo → Refresh**. Check the wallet without inference. Skip login when already connected.
4. Report both versions and verification results. If necessary restore the backup and matching Desktop version.

## OpenCode 1.x (tested on 1.19.6)

If help shows `plugin <module>`, use the following global install for a fresh setup.

```sh
opencode plugin --global 'git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.1'
```

Expect **server + tui**. For an upgrade, update both existing plugin entries to the same tag. For a TUI-only install, back up the indicated local or global TUI config and remove only the old AgentRo entry before installing both targets. Check `opencode auth list` first. If unconnected, explain that browser approval creates a dedicated key. With permission, run `opencode auth login --provider agentro --method browser` or `opencode auth login --provider agentro --method 'API key'` interactively. A positional provider is parsed as a URL. Verify the credential with `opencode auth list` and discovery with `opencode models agentro`. Listing alone does not confirm authentication. Never ask for secrets in chat or run paid prompts. The Desktop extension requires OpenCode 2.

## OpenCode 2.x (tested on 2.6.1)

Use these steps when help lists the `add` subcommand.

1. Confirm the target account and machine. Use the environment running OpenCode. Check `opencode --version` and `opencode plugin list`. If the plugin is installed already, avoid adding a duplicate. For an authorized upgrade, replace only the existing AgentRo tag with `#v1.8.1` and preserve its options and connection. Preserve all unrelated settings. Report an existing manual `providers.agentro` entry before changing it.
2. With the user’s permission, install globally.

   ```sh
   opencode plugin add 'git+https://github.com/agentro-ir/opencode-plugin.git#v1.8.1'
   ```

3. Check `opencode auth list`. If connected, skip login. Otherwise explain that browser approval grants key management temporarily and creates a new inference key. Let the user choose sign-in or a preconfigured key. Desktop users can open **Settings → AgentRo → Sign in with AgentRo**. Only start the method they authorize in an interactive terminal.

   ```sh
   opencode auth login agentro --method browser
   ```

   For an existing key, use `opencode auth login agentro --method key` and let the user enter it directly. Never ask for secrets or callback URLs in chat. Never export credentials or place a key in configuration, arguments or logs.

4. Restart the affected client when safe. Verify `opencode models` includes `agentro/` after connection. Refresh connected clients and check an AgentRo model’s limits and variants. Leave the default model unchanged unless requested.
5. Report package version, connection status, model discovery and any remaining user step separately. Do not send a paid prompt to verify installation.

For builds from 1.6.0 onward, account MCP tools are optional. Leave `mcp` off unless the user asks for account access. Check for an existing AgentRo MCP server first. With permission, set `"mcp": true` in the OpenCode 2 plugin options and let the user complete `opencode mcp auth agentro`. This is a separate read-only grant. Never reuse an inference key for MCP. Verify with a read-only catalog tool.

## Verify image support without spending

On OpenCode 2, check **AgentRo → Models → Images**. **Draft image** and **Draft edit** insert text into the composer. Leave the user’s existing draft alone. Never submit a paid request to verify an install or approve the charge form on the user’s behalf. Keep existing `mediaMaxCostToman` limits intact. These block image renders because the gateway cannot enforce a hard image ceiling. The user can set `"imageTools": false` to disable the tool.

See [the README](./README.md) for options, key revocation and troubleshooting.
