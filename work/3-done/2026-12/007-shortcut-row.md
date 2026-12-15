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

- [x] Pure JS module (e.g. `Shortcut.js`) with node:test tests: parse `omarchy-menu-keybindings --records` output (tab-separated; field 1 `"<MODS> + <KEY>  → <description>"`, field 3 the command; see recon §1) into the chord(s) bound to `omarchy-shell shell toggle bc.agent-quota`; pick the first free chord from a short preference list starting with `SUPER + CTRL + Q`, comparing normalised chords (modifier order SUPER, SHIFT, CTRL, ALT; recon §3); build the `o.bind("<chord>", "Agent quota", "omarchy-shell shell toggle bc.agent-quota")` line. Unknown or changed output format yields "unknown", never a wrong chord. Done when tests cover bound, unbound, several binds, taken preferred chords and malformed input, watched failing first.
- [x] Settings row "Keyboard shortcut" (cursor-reachable, reusing existing controls) showing the chord, "Not set: Set up…" when none, or nothing when unknown; reading runs the records command once per panel open, never on the bar poll. "Set up…" copies the line to the clipboard (Omarchy's clipboard helper or `wl-copy`) and opens `bindings.lua` via `omarchy-launch-editor`, then says what was copied. The hover hint adds the chord when bound. Strings in `i18n/en.json`; rule on `docs/design/controls.md`. Done when checked live with the owner's SUPER + CTRL + Q shown, and with the binding absent (temporarily, in a test config) showing Set up….
- [x] README Keyboard section points at the Settings row. Done when it matches the shipped behaviour.

Review: reviewer (011/013/007 batch): approve with notes; row disappearing on reopen fixed; live: bound chord shown. Unbound path checked offscreen only
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. Settings shows the bound panel shortcut (opens bindings.lua) or Not set: Set up… (copies an o.bind line, notifies, opens the editor); the hover hint shows the chord. The plugin never writes bindings.lua. Found after merge: a Process as a direct KeyboardPanel child broke loading; fixed, and the offscreen test now rejects it.
