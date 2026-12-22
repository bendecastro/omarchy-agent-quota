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
Weight: Replaces open globals, 3 ad-hoc widgets[0] lookups, duplicate per-monitor timers, and split unplug hand-off → replace RefreshState.js with ShellState.js coordinator rather than adding a second layer.
Plan review: research subagent (Plan Re-Reviewer Stateful), approved (round 2)
Rounds: 1 blocking reviews, 0 replans
Replanning: state model predates 024's SignIn reducer (cross-monitor stop/replace store, ownerless error, wake grace under host-only poll, stale refs) — decides: agent
Held by: pi 01a29c99 since 2026-12-22 07:31 UTC

## Steps

- [ ] Review the state model. Blocked by: none. User stories covered: all multi-monitor transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing attach, unplug, timer, sign-in (`processOwner` + `pendingOwner`), `postSignInRefresh`, and `saveQueue` hand-off pairings. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
  Review: changes requested by bc-drain-reviewer 2026-12-22 (round 1: 3 Important, 1 Minor)
- [ ] Create ShellState.js coordinator, simplify Refresh.js, and add unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `ShellState.js` (`.pragma library`) with `register(widget)`, `host()`, `isHost(widget)`, `detach(widget, now, releaseRefresh)`, separate `processOwner`/`pendingOwner` tracking for cross-monitor sign-in replacement and action routing, and encapsulated refresh/sign-in/paceHistory/visibilityMemory accessors and publishers; remove `Refresh.detach` from `Refresh.js` (callers reuse `Refresh.release(state, started, before, {}, now)` directly — no `widgets` or `saveQueue` references in `Refresh.js`); add `tests/unit/ShellState.test.mjs` covering every cell of the state model (using fresh `vm.createContext` per test, no production `reset()` helper) and update `tests/unit/Refresh.test.mjs`. Done when targeted unit tests pass (new assertions watched failing first). Out of scope: `BarWidget.qml` wiring.
- [ ] Wire BarWidget.qml to ShellState.js, update docs/tests, and remove RefreshState.js. Blocked by: Create ShellState.js coordinator, simplify Refresh.js, and add unit tests. User stories covered: 1, 2, 3, 4, 5. Update `BarWidget.qml` to use `ShellState.js` for host election (with explicit `becomeHost()` promotion call for timers, gating `scheduleResetWake()` at both `showRefresh` and `onProviderSnapshotsChanged`, and empty-widgets guard `ShellState.host()?.changeSetting(...)`), originating-monitor sign-in execution (`ownsSignIn`, cross-monitor action routing to `processOwner`, clearing `ownsSignIn` before `signInProcess.signal(15)` on unplug), host-delegated `postSignInRefresh`, clearing `saveQueue = []` on hand-off, and unified `onDestruction` hand-off; add `signin.interrupted` to `i18n/en.json`; update `tests/unit/SettingsPopup.test.mjs:196` (`RefreshState.publishSignIn`) and `docs/design/controls.md:60`; delete `RefreshState.js`; run `scripts/gate` and `scripts/panel-look`. Done when all checks pass and `rg "RefreshState" .` finds no live references outside historical records/docs. Out of scope: QML sandbox staging (`027-unify-qml-sandbox-and-retire-last-slicers`).

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` (with `023-visibility-publish-seam` and `024-signin-state-machine-and-view`), `tests/unit/SettingsPopup.test.mjs` (with `023`, `024`, `025`, `027`), and `docs/design/controls.md` (with `025`).
- Verified earlier: `RefreshState.js` is not listed in `scripts/qml-test`, `scripts/panel-look`, or `scripts/hover-look` (only `BarWidget.qml` imports it).
- `scripts/bar-look` live check applies after push to confirm no QML errors after replacing `RefreshState.js` with `ShellState.js`.
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 4).

## Outcome

Pending.
