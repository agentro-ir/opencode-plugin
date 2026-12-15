import type { Plugin } from "@opencode/plugin/tui"

// The two hosts use the same export with different, incompatible setup hooks.
export default {
  id: "agentro",
  async setup(ctx: Plugin.Context) {
    return (await import("./tui")).default.setup(ctx)
  },
  async tui(api: {
    command?: { register: (commands: () => unknown[]) => void }
    ui: { toast: (props: { title: string; message: string; variant: string; duration: number }) => void }
  }) {
    api.command?.register(() => [
      {
        title: "◇ AgentRo sign-in help",
        value: "agentro.login",
        slash: { name: "agentro-login" },
        onSelect: () =>
          api.ui.toast({
            title: "AgentRo",
            message: "In a terminal, run opencode auth login --provider agentro --method browser",
            variant: "info",
            duration: 12000,
          }),
      },
    ])
  },
}
