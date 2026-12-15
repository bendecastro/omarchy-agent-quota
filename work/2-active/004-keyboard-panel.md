# Open and use the panel from the keyboard

Why: Omarchy users drive the desktop from the keyboard, but the panel opens only by mouse and has no keyboard navigation or focus ring.
Done when: a user-bound key runs `omarchy-shell shell toggle bc.agent-quota`, the panel opens on the focused monitor with keyboard focus, and every control in Overview and Settings can be reached and operated with the keyboard alone.
Stage: next
Blocked by: nothing
Kind: feature
Source: owner request 2026-12-15
Planned: parent session 2026-12-15 (recon: ~/.local/state/bc-swarm/2026-12-15-agent-quota-keyboard/recon.task-1.md)
Dependencies: none new

## Steps

- [x] Expose the bar routing interface and verify the focused-monitor selection in Omarchy source.
- [ ] Give the `BarWidget.qml` root the `open()`, `close()` and `opened` interface that Omarchy's bar uses to route `omarchy-shell shell summon|toggle|hide <id>` to the instance on the focused monitor (`/usr/share/omarchy/shell/plugins/bar/Bar.qml` `findPanelWidget`, `BarModel.js` `pickPanelSlot`; the clock widget's `BarWidget.qml` is the reference). Do not add a per-widget `ShellIpc` target for opening: only the first monitor's copy answers it. Done when `omarchy-shell shell toggle bc.agent-quota` opens and closes the panel on the focused monitor, observed live on at least one monitor and by reading the routing code for several.
- [x] Wire KeyboardPanel focus and Escape dismissal; click and focus checks remain live.
- [ ] Move `SettingsPopup.qml` from `PopupCard` to `qs.Ui` `KeyboardPanel` with a `PanelKeyCatcher` as `focusTarget`, so a keyboard-summoned panel gets focus. Keep `HoverCard.qml` on `PopupCard`. Done when, after a keyboard toggle, Esc closes the panel without a click first, and mouse behaviour (left/right/middle click, outside click closes) is unchanged.
- [x] Implement the key map and visible cursor; test movement and eligibility, and render the bar preview. Live navigation remains unchecked.
- [x] Keep the preferred action and horizontal centre across different row shapes during vertical keyboard navigation.
- [ ] Add keyboard navigation following Omarchy's agents panel: a cursor moved by arrows and hjkl, Enter/Space activates, a key switches Overview/Settings, visible cursor state on every control (Omarchy `Button` `hasCursor` styling), and Esc closes. Record the key map and the cursor rule on `docs/design/controls.md`, and update `Design.test.mjs` baselines only downward. Done when every Overview and Settings control is reachable and operable without the mouse, checked live.
- [x] Add the Keyboard section with an opt-in Hyprland binding and panel keys; verify the example command live with the routing check.
- [ ] Document in `README.md` how to bind it, with an example Hyprland binding line for `omarchy-shell shell toggle bc.agent-quota` and the keys inside the panel. The plugin never installs a binding itself. Done when the README section exists and its command is the one verified in step 1.

Risks from recon: a third-party slot's `moduleName` matching the plugin id is inferred, not run-verified (check first); `PanelKeyCatcher` swallows Tab and single letters, so any future text field must set `blocked`.

## Outcome

_To be filled when finished or dropped._
