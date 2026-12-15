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
- [x] Check it live after a full shell restart: every enabled provider renders, hover and both popups open, settings save. Done when observed and recorded here.
  - 2026-12-15: after `omarchy-restart-shell`, the widget sits in the old left-section slot and shows Codex (the only Auto provider due); no QML errors in the journal. Owner confirmed hover, Overview, Settings and saving work.

Review: none (install and config only)
Gate: scripts/gate passed on tree c9a15b1585c08b5983b9d759163c6f4e0dc51aa9 (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. The bar runs bc.agent-quota installed from GitHub with the old settings; ben.agent-quota is removed.
