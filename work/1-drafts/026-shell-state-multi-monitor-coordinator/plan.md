# Consolidate multi-monitor host ownership behind ShellState.js

Why: RefreshState.js holds 6 open globals; BarWidget duplicates poll/reset timers per monitor, mixes saveQueue into Refresh.js, and drops sign-in on unplug.
Done when: ShellState.js owns host election, host-only poll/reset timers, originating-monitor sign-in with interrupted-error unplug recovery, and unified detach; Refresh.js drops saveQueue.
Stage: next
Blocked by: 023-visibility-publish-seam, 024-signin-state-machine-and-view
Kind: architecture
Changes UI: When the monitor hosting an active in-panel sign-in disconnects, surviving monitors show an interrupted sign-in error with Try again instead of silently returning to Overview
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Replaces 6 open globals, 3 ad-hoc widgets[0] lookups, duplicate per-monitor timers, and split unplug hand-off → replace RefreshState.js with ShellState.js coordinator rather than adding a second layer.
Plan review: pending

## Steps

- [ ] Review the state model. Blocked by: none. User stories covered: all multi-monitor transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing attach, unplug, timer, sign-in, and saveQueue hand-off pairings. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
- [ ] Create ShellState.js coordinator, simplify Refresh.js, and add unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `ShellState.js` (`.pragma library`) with `register(widget)`, `host()`, `isHost(widget)`, `detach(widget, now)`, and encapsulated refresh/sign-in/paceHistory/visibilityMemory accessors and publishers; simplify `Refresh.js` so it owns only refresh scheduling and interrupted-run release (no `widgets` or `saveQueue` references); add `tests/unit/ShellState.test.mjs` covering every cell of the state model and update `tests/unit/Refresh.test.mjs`. Done when targeted unit tests pass (new assertions watched failing first). Out of scope: `BarWidget.qml` wiring.
- [ ] Wire BarWidget.qml to ShellState.js and remove RefreshState.js. Blocked by: Create ShellState.js coordinator, simplify Refresh.js, and add unit tests. User stories covered: 1, 2, 3, 4, 5. Update `BarWidget.qml` to use `ShellState.js` for host election, host-only 30s poll and `resetWakeTimer`, originating-monitor sign-in execution (`ownsSignIn`), and unified `onDestruction` hand-off (including `postSignInRefresh` hand-off and interrupted sign-in error state); add `signin.interrupted` to `i18n/en.json`; delete `RefreshState.js`; run `scripts/gate` and `scripts/panel-look`. Done when all checks pass and `rg "RefreshState" .` finds no live references outside historical records/docs. Out of scope: QML sandbox staging (`027-unify-qml-sandbox-and-retire-last-slicers`).

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` (with `023-visibility-publish-seam` and `024-signin-state-machine-and-view`).
- Verified earlier: `RefreshState.js` is not listed in `scripts/qml-test`, `scripts/panel-look`, or `scripts/hover-look` (only `BarWidget.qml` imports it).
- `scripts/bar-look` live check applies after push to confirm no QML errors after replacing `RefreshState.js` with `ShellState.js`.
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 4).

## Outcome

Pending.
