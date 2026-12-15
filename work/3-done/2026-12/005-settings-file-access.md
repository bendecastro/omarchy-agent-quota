# Reach the settings file

Why: some users prefer editing settings as text; the widget's settings already live in its entry in `~/.config/omarchy/shell.json`, but nothing says so or opens it.
Done when: the README lists every setting key with its values, and a Settings-panel action opens `shell.json` in the user's Omarchy editor.
Stage: next
Blocked by: nothing
Kind: feature
Source: owner request 2026-12-15 (owner chose one settings file, not a plugin-specific one)
Planned: parent session 2026-12-15 (recon: ~/.local/state/bc-swarm/2026-12-15-agent-quota-keyboard/recon.task-2.md)
Dependencies: none new

## Steps

- [x] Add a [Settings reference](../../docs/settings.md): every key in `manifest.json` with type, allowed values and default, each value written as its Settings-panel label with the stored value beside it (`docs/design/controls.md` § Setting names); that they live in the widget's entry in `~/.config/omarchy/shell.json`; that hand edits reload live (`shell.qml` watches the file) and that a file that fails to parse makes the shell fall back to defaults; and the `omarchy bar get|set bc.agent-quota <key> <value> [--json]` commands. Add a gate check that fails when a `manifest.json` setting key or enum value/label is missing from the reference. Done when the check passes and catches a removed line.
- [x] Add an Install section to README.md: `omarchy plugin add https://github.com/bendecastro/omarchy-agent-quota.git` (interactive add offers the left section, preselected, and places the widget right after `omarchy.workspaces`, else at the end of the left section — `/usr/share/omarchy/shell/services/PluginRegistry.qml` ~291; with `--yes` it is not placed until `omarchy plugin enable bc.agent-quota`), how to move it (`omarchy bar move`), and links to `docs/settings.md`. Done when the section exists and each command was checked against `--help` output.
- [x] Add an "Edit settings file" action to Settings that runs `Util.execArgv(["omarchy-launch-editor", <home>/.config/omarchy/shell.json])` (no `--inline`; no line jump, the helper does not support one) and closes the panel. Reuse an existing control per `docs/design/controls.md`; add the English string to `i18n/en.json`. Done when clicking it opens the file in the configured editor, checked live, and the action is keyboard-reachable once item 004 lands.
  - 2026-12-15: keyboard activation checked live (panel closes, nvim opens shell.json); owner confirmed the pointer click.

Review: reviewer (P0 cursor traversal, P1 bar clicks, 2×P2) → fixed; re-reviewer approved; owner feedback (vertical column) fixed
Gate: scripts/gate passed on tree 8d267ab9c6b41fd09f4d1fd23d49dfed86b0ff15 (2026-12-15)
Rounds: 1 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. README has Install and Keyboard sections and links docs/settings.md (checked against the manifest by SettingsReference.test.mjs); Settings has an Edit settings file row that opens shell.json through omarchy-launch-editor.
