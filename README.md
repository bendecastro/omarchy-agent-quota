# Agent Quota

[![Built with Agent Concepts](https://img.shields.io/badge/built%20with-Agent%20Concepts-cba6f7?style=flat-square&labelColor=1e1e2e)](https://github.com/bendecastro/agent-concepts)
[![Omarchy 4.6+](https://img.shields.io/badge/omarchy-4.6%2B-313244?style=flat-square&labelColor=1e1e2e)](https://omarchy.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-313244?style=flat-square&labelColor=1e1e2e)](LICENSE)<br>
<sub>Built with <a href="https://github.com/bendecastro/agent-concepts"><strong>Agent Concepts</strong></a> — pressure-tested skills for coding agents.</sub>

Quiet AI quota bar for Claude, Codex, Gemini, Grok and Muse. On Auto, nothing on the bar means don’t worry: a pace gauge appears when you risk wasting or outrunning quota, and numbers join in when it’s time to act. Hover or click anytime.

![Agent Quota preview](preview.png)

## How it works

Auto mode keeps your bar quiet unless something needs attention:

- **Hidden:** All good. If every provider is hidden, a small brain icon stays so you can still open the Overview.
- **Gauges:** You’re going too fast and risk hitting a limit, or too slow and risk wasting quota.
- **Numbers and countdowns:** When it gets urgent, you also see how much quota is left and how long until it resets.
- **`?`:** The reading can’t be trusted right now. Hover to see why, or middle-click to refresh.

Gauges grow from the center: **purple up** means quota to spare, **green** means on pace, **peach or red down** means slow down. Colors follow your Omarchy theme.

For a provider you rarely use, choose **Quiet** in Settings. You’ll see a red gauge when you’re running out and still using it, a purple gauge if you risk wasting a lot in the week’s last day, or a flame for a live drain.

Hover any pill for reset times and banked reset credits, click for the full Overview (including hidden Auto and Quiet providers), middle-click to refresh, or right-click for Settings. **Edit settings file** opens `~/.config/agent-quota/settings.conf`. Changes apply on every monitor when you save. See the [settings reference](docs/settings.md) and [Auto visibility rules](docs/decisions/0002-auto-visibility.md) for details.

In the [settings file](docs/settings.md#pace), use `unused-quota = off` to stop surplus reminders or `days-off = sat sun` to pace the week around weekends.

By default, Agent Quota runs Claude Code and Grok to renew lapsed logins. This uses no quota. To opt out, set `renew-claude = off` or `renew-grok = off` in the [settings file](docs/settings.md#login-renewal).

## Requirements

- Omarchy 4.6 or newer with its built-in agent usage collector (`$XDG_STATE_HOME/omarchy/agents/usage/`). No extra binaries, background daemons, or separate sign-ins are needed.
- Optional: `wl-copy` if you use the shortcut copy helper in Settings.

## Install

```sh
omarchy plugin add https://github.com/bendecastro/omarchy-agent-quota.git
```

When prompted, enable the widget and accept the preselected **left** section (Omarchy places it right after `omarchy.workspaces`). If you pass `--yes`, enable it afterwards:

```sh
omarchy plugin enable bc.agent-quota
```

To move it, drag it along the bar, or use a command. For example, to put it at the start of the right section:

```sh
omarchy bar move bc.agent-quota --section right --index 0
```

## Keyboard

Open **Settings → Keyboard shortcut** to see your current binding or copy a suggested `o.bind` line for `~/.config/hypr/bindings.lua` (the plugin never edits your Hyprland bindings), or add one yourself:

```lua
o.bind("SUPER + CTRL + Q", "Agent quota", "omarchy-shell shell toggle bc.agent-quota")
```

The panel opens on the focused monitor:

- **Tab** / **Shift+Tab**: switch between Overview and Settings
- **Arrows** or **h / j / k / l**: move within or between rows
- **Enter** / **Space**: activate the highlighted control
- **Esc**: close the panel

## Remove

```sh
omarchy plugin remove bc.agent-quota
```

## License

MIT — see [LICENSE](LICENSE). Provider logos for Claude, Codex, Grok and Muse are not distributed with this plugin; it shows the marks Omarchy itself installs. Claude and Anthropic, Codex and OpenAI, Gemini and Google, Grok and xAI, Muse and Meta are trademarks of their respective owners; this project is not affiliated with, endorsed by or sponsored by any of them.
