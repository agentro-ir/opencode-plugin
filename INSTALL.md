# Install AgentRo for a user

These instructions are for coding agents and automation working with OpenCode 2.5.1.

1. Confirm the target account and machine. Use the environment running OpenCode. Check `opencode --version` and `opencode plugin list`. If the plugin is installed already, avoid adding a duplicate. For an authorized upgrade, replace only the existing AgentRo tag with `#v1.2.1` and preserve its options and connection. Preserve all unrelated settings. Report an existing manual `providers.agentro` entry before changing it.
2. With the user’s permission, install globally.

   ```sh
   opencode plugin add 'git+https://github.com/agentro-ir/opencode-plugin.git#v1.2.1'
   ```

3. Check `opencode auth list`. If connected, skip login. Otherwise explain that browser approval grants key management temporarily and creates a new inference key. Let the user choose sign-in or a preconfigured key. Only start the method they authorize in an interactive terminal.

   ```sh
   opencode auth login agentro --method browser
   ```

   For an existing key, use `opencode auth login agentro --method key` and let the user enter it directly. Never ask for secrets or callback URLs in chat. Never export credentials or place a key in configuration, arguments or logs.

4. Restart the affected client when safe. Verify `opencode models` includes `agentro/` after connection. Refresh connected clients and check an AgentRo model’s limits and variants. Leave the default model unchanged unless requested.
5. Report package version, connection status, model discovery and any remaining user step separately. Do not send a paid prompt to verify installation.

See [the README](./README.md) for options, key revocation and troubleshooting.
