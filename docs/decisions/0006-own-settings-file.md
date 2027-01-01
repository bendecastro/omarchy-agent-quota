# ADR 0006: Keep Agent Quota settings in a dedicated file

Date: 2027-01-01

## Status
Accepted

## Context
Editing one quota option in Omarchy's `shell.json` exposes the whole shell layout to a JSON syntax error. A separate panel-only store would take away direct editing and make dotfiles harder to share.

## Decision
The panel and editor use one [commented settings file](../settings.md). The host bar imports the widget's injected settings when creating the file, then watches it and shares changes with the other bars. Panel edits update individual lines with an atomic write.

## Consequences
A typo affects only the setting concerned. There is no two-way sync: `omarchy bar set` and Omarchy's widget settings no longer change these options. The plugin leaves the original widget entry intact and keeps no second persistent copy. The keyboard shortcut stays in Hyprland.
