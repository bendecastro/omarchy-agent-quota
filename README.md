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
