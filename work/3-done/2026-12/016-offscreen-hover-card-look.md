# Render the hover card offscreen for visual checks

Why: an agent cannot open the hover card on the live bar (a scripted pointer move did not trigger it), so the hover look after item 012 went unverified.
Done when: a script renders `HoverCard.qml` offscreen with made-up snapshots (bound shortcut, reset credits with expiry, stale, nudge) and saves PNGs to a mktemp folder; `docs/design/README.md` names it as the hover visual check; a QML load error fails it.
Stage: next
Blocked by: nothing
Kind: tests
Source: self-improve (~/Sync/Automation-reports/agent-reflect/2026-12-15-agent-quota-architecture-session.md, proposal 5)
Planned: parent session 2026-12-15
Dependencies: none new

## Steps

- [x] Add the offscreen hover render (reuse the `scripts/qml-test` sandbox: offscreen platform, Omarchy `Ui`/`Commons` links, made-up data only) with `grabToImage` output. Done when it writes PNGs for each case and fails on a QML load error, watched by breaking an import.
- [x] Document it on `docs/design/README.md` Checks. Done when the page names the command and its output folder.

## Outcome

scripts/hover-look renders four made-up hover states offscreen to PNGs; parent viewed all four. Fails on a broken import (watched).

Review: parent read of worker report and rendered output
Gate: scripts/gate exit 0 on bb21c68
Rounds: 0 blocking reviews, 0 replans
