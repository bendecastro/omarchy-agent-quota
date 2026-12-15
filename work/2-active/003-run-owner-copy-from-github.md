# Run the owner's copy from the GitHub repository

Why: The owner should use the plugin exactly as other users will, installed with `omarchy plugin add`, so problems for other users show up on the owner's bar.
Done when: `~/.config/omarchy/plugins/bc.agent-quota` is a git checkout of `https://github.com/bendecastro/omarchy-agent-quota.git` showing live quota in the old widget's bar position with the owner's settings, and the old private plugin is removed.
Stage: now
Blocked by: 002-read-omarchy-usage-records
Kind: chore
Source: owner request 2026-12-15
Dependencies: none new

## Steps

- [x] Install with `omarchy plugin add https://github.com/bendecastro/omarchy-agent-quota.git`. Done when `omarchy plugin list` shows `bc.agent-quota` from that origin.
- [x] Copy the old widget's settings and bar position from `~/.config/omarchy/shell.json` to the new id, enable it there, then remove the old plugin (tracked in the config repository, so recoverable). Done when the bar shows one quota widget in the old position with the same settings.
- [ ] Check it live after a full shell restart: every enabled provider renders, hover and both popups open, settings save. Done when observed and recorded here.
  - 2026-12-15: after `omarchy-restart-shell`, the widget sits in the old left-section slot and shows Codex (the only Auto provider due); no QML errors in the journal. Hover, Overview, Settings and saving still need the owner's clicks.

## Outcome

_To be filled when finished or dropped._
