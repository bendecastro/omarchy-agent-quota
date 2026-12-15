# Release a refresh when its widget is destroyed

Why: if the monitor that started a refresh disappears mid-run, its widget only unregisters and nothing clears the shared running state.
Done when: destroying the owning widget releases the run, with a test that fails without the fix.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [ ] Confirm the risk with a node test on `Refresh.js` (owner gone mid-run), fix in `Refresh.js`/`BarWidget.qml`, watched failing first. Done when the test passes; if the risk proves impossible, drop the item with the evidence.

## Outcome

_To be filled when finished or dropped._
