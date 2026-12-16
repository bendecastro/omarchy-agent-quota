## Install

```sh
omarchy plugin add https://github.com/bendecastro/omarchy-agent-quota.git
```

When prompted, enable the widget and accept the preselected **left** section.
Omarchy puts it just after `omarchy.workspaces`, or at the end of that section if Workspaces is absent.
If you used `--yes` to skip the prompts, run `omarchy plugin enable bc.agent-quota` to put it on the bar.

To move it, for example to the start of the right section, run:

```sh
omarchy bar move bc.agent-quota --section right --index 0
```

Right-click the widget to open Settings. See the [settings reference](docs/settings.md) for keys, values and defaults.

## Auto

Hidden on Auto means the latest reading is fresh and, at the pace you have been working, your quota lasts to the reset. A sudden burst can outrun it until the next check.

Vibecoding brings back the logo and gauge. A **?** means the reading is stale or failed. Hover for the reason or middle-click to refresh. [Auto rules](docs/decisions/0002-auto-visibility.md) cover setup, disabled windows and the short grace period after wake.

## Claude shows ? after a few hours

Omarchy reads Claude limits with the access token that Claude Code keeps in `~/.claude/.credentials.json`. The token lasts about eight hours, and only Claude Code renews it, by making a request. If you mostly use another tool, the token lapses and Claude turns stale. The hover card then says *Start Claude Code to refresh it*. Do that: start `claude`, send any prompt and quit. The next refresh gets live numbers.

To keep it fresh without thinking about it, you can schedule a tiny prompt yourself. Each run spends a little of your Claude quota, so this is opt-in and the plugin never does it for you. Claude Code refreshes its token only within five minutes of expiry, so run a 4-minute systemd user timer and check a 4-minute margin, exiting early if the sign-in itself has ended:

```sh
#!/usr/bin/env bash
set -euo pipefail
creds="$HOME/.claude/.credentials.json"
IFS=$'\t' read -r expires has_access has_refresh ended < <(
  jq -r '[(.claudeAiOauth.expiresAt // 0), (((.claudeAiOauth.accessToken // "") | length) > 0), (((.claudeAiOauth.refreshToken // "") | length) > 0), (.claudeAiOauth.loginEnded // "")] | @tsv' "$creds"
)
[[ -n $ended || $has_access != "true" || $has_refresh != "true" ]] && exit 1
(( expires - $(date +%s) * 1000 > 4 * 60 * 1000 )) && exit 0
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT; cd "$work"
timeout 120 claude -p "Reply with OK only." --model haiku >/dev/null
```

Renewing does not extend the sign-in itself. When Claude Code says it has ended, run `claude auth login`.

## Keyboard

Open **Settings → Keyboard shortcut** to see which keys toggle the panel. Select the chord to edit `~/.config/hypr/bindings.lua`. After you open the panel, the hover hint also shows the chord.

If the row says **Not set**, choose **Set up…**. The plugin copies a suggested `o.bind` line with a free shortcut and opens `bindings.lua` in your editor. Paste the line and save. If `wl-copy` is missing or fails, copy the line from the notification instead. Reopen the panel to check the binding.

The plugin never writes your bindings. If it can’t read the shortcuts or none of its suggestions are free, it hides the row. You can add a binding yourself with a free shortcut, for example:

```lua
o.bind("SUPER + CTRL + Q", "Agent quota", "omarchy-shell shell toggle bc.agent-quota")
```

The panel opens on the focused monitor.

- **Tab** or **Shift+Tab** switches between Overview and Settings.
- **Left/Right** or **h/l** moves within a row. **Up/Down** or **k/j** moves between rows.
- **Enter** or **Space** activates the highlighted control.
- **Esc** closes the panel.
