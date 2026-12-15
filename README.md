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

## Keyboard

The plugin installs no key binding. To toggle the panel, add one to `~/.config/hypr/bindings.lua` with a free shortcut (check with `omarchy menu keybindings --print`), for example:

```lua
o.bind("SUPER + CTRL + Q", "Agent quota", "omarchy-shell shell toggle bc.agent-quota")
```

The panel opens on the focused monitor.

- **Tab** or **Shift+Tab** switches between Overview and Settings.
- **Left/Right** or **h/l** moves within a row. **Up/Down** or **k/j** moves between rows.
- **Enter** or **Space** activates the highlighted control.
- **Esc** closes the panel.
