# Agent Quota

[![Built with Agent Concepts](https://img.shields.io/badge/built%20with-Agent%20Concepts-cba6f7?style=flat-square&labelColor=1e1e2e)](https://github.com/bendecastro/agent-concepts)
[![Omarchy 4.6+](https://img.shields.io/badge/omarchy-4.6%2B-313244?style=flat-square&labelColor=1e1e2e)](https://omarchy.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-313244?style=flat-square&labelColor=1e1e2e)](LICENSE)<br>
<sub>Built with <a href="https://github.com/bendecastro/agent-concepts"><strong>Agent Concepts</strong></a> — pressure-tested skills for coding agents.</sub>

Quiet AI quota bar for Claude, Codex, Gemini, Grok and Muse. On Auto, nothing on the bar means don’t worry: a pace gauge appears when you risk wasting or outrunning quota, and numbers join in when it’s time to act. Hover or click anytime.

![Agent Quota preview](preview.png)

## How it works

Auto mode keeps your bar quiet unless something needs attention:

- **Hidden:** Your latest reading is fresh and nothing needs doing now. When every provider is hidden, a single brain icon remains so you can still open the Overview.
- **Pill with gauges:** A provider appears when action is due: quota is empty, you are spending far faster than your weekly pace, your weekly quota is under 10% left, you are spending faster than a 5-hour window allows, a 5-hour window ends within the hour with quota to spend while your week is behind, or you are hoarding: weekly quota left is at least 1.5 times the time left.
- **Numbers and countdowns:** Percentages and reset timers join in for the same causes, except when you are only spending a little faster than a 5-hour window allows, and for hoarding only when the weekly reset is under 24 hours away.
- **`?`:** The reading is stale, invalid, or two consecutive refreshes failed (one failure shows immediately if a window is empty or past the staleness limit; hover and Overview show the failure right away). Hover for the reason (including any sign-in prompt from Omarchy’s collector), or middle-click to refresh.

Each five-bar gauge is anchored at the center: **purple growing up** shows surplus quota to spend before reset (plain at Slacking, a small weekly surplus), **green in the middle** means on pace, and **peach or red growing down** means spending too fast. All colors follow your active Omarchy theme.

Hover any pill for reset times and banked reset credits, click for the full Overview (including hidden Auto providers), middle-click to refresh, or right-click for Settings. See the [settings reference](docs/settings.md) and [Auto visibility rules](docs/decisions/0002-auto-visibility.md) for details.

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

To move it, for example to the start of the right section:

```sh
omarchy bar move bc.agent-quota --section right --index 0
```

## Keyboard

Open **Settings → Keyboard shortcut** to see your current binding or copy a suggested `o.bind` line for `~/.config/hypr/bindings.lua` (the plugin never edits your config), or add one yourself:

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
