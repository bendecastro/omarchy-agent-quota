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
