# Show and help set up the panel shortcut

Why: a shortcut only described in the README is easy to miss, so users never bind one or forget which key they chose.
Done when: Settings shows the bound key for `omarchy-shell shell toggle bc.agent-quota` (and the hover hint mentions it), and with none bound, one action copies a ready `o.bind(...)` line with a free chord and opens `~/.config/hypr/bindings.lua` in the user's editor; the plugin never writes that file.
Stage: next
Blocked by: nothing
Note: step 2 waits for item 006 to land (same QML files).
Kind: feature
Source: owner request 2026-12-15 (chose: show it and guide setup)
Planned: parent session 2026-12-15 (recon: ~/.local/state/bc-swarm/2026-12-15-agent-quota-feedback/shortcut.md)
Dependencies: none new

## Steps

- [ ] Pure JS module (e.g. `Shortcut.js`) with node:test tests: parse `omarchy-menu-keybindings --records` output (tab-separated; field 1 `"<MODS> + <KEY>  → <description>"`, field 3 the command; see recon §1) into the chord(s) bound to `omarchy-shell shell toggle bc.agent-quota`; pick the first free chord from a short preference list starting with `SUPER + CTRL + Q`, comparing normalised chords (modifier order SUPER, SHIFT, CTRL, ALT; recon §3); build the `o.bind("<chord>", "Agent quota", "omarchy-shell shell toggle bc.agent-quota")` line. Unknown or changed output format yields "unknown", never a wrong chord. Done when tests cover bound, unbound, several binds, taken preferred chords and malformed input, watched failing first.
- [ ] Settings row "Keyboard shortcut" (cursor-reachable, reusing existing controls) showing the chord, "Not set: Set up…" when none, or nothing when unknown; reading runs the records command once per panel open, never on the bar poll. "Set up…" copies the line to the clipboard (Omarchy's clipboard helper or `wl-copy`) and opens `bindings.lua` via `omarchy-launch-editor`, then says what was copied. The hover hint adds the chord when bound. Strings in `i18n/en.json`; rule on `docs/design/controls.md`. Done when checked live with the owner's SUPER + CTRL + Q shown, and with the binding absent (temporarily, in a test config) showing Set up….
- [ ] README Keyboard section points at the Settings row. Done when it matches the shipped behaviour.

## Outcome

_To be filled when finished or dropped._
