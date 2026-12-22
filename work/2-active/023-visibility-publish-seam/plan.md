# Deepen Visibility.js to own pill-snapshot publication

Why: BarWidget.qml orchestrates Visibility helpers, reset-grace cache, failure gating, and pace stripping, forcing QML regex slicing in two unit test suites.
Done when: Visibility.publish/publishAll/clearProvider own snapshot publication and pill labelRole; BarWidget, ProviderItem, QML harnesses, and tests cross that seam with zero BarWidget/ProviderItem regex slicing.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Concentrates the BarWidget/Visibility/RefreshState publication seam and removes BarWidget/ProviderItem regex slicing → deepen Visibility.js rather than adding a new module.
Plan review: research subagent (Plan Re-Reviewer Stateful), approved (round 2)
Replanning: state-model review findings (error vs setup/idle row, calmStale refreshFailures<2 & age>=0, labelRole !reauth, skew-retry resetExpiredAt/resetAttempts guards) — decides: agent
Rounds: 1 blocking reviews, 0 replans
Held by: antigravity driver since 2026-12-22 03:43 UTC

## Steps

- [ ] Review the state model. Blocked by: none. User stories covered: all state transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing states, events, orderings, and edge cases. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
  Review: changes requested by bc-drain-reviewer 2026-12-22
- [ ] Add Visibility.publish, publishAll, clearProvider, and pillLayout.labelRole with unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `publish(provider, reading, settings, state, now)`, `publishAll(settings, records, state, now)`, and `clearProvider(memory, provider)` in `Visibility.js` (keeping `layout` and `monitorsSession` exported while folding `holdResetGrace` and `rememberFresh` behind `publish`), add `pillLayout.labelRole` (`'urgent'` for `setup || reauth || error || stale`, `''` otherwise), add direct unit tests in `tests/unit/Visibility.test.mjs` (migrating the direct `rememberFresh`/`holdResetGrace` tests there to `publish`), and migrate `tests/unit/Lifecycle.test.mjs` and `tests/unit/RecordsReader.test.mjs` (`pillSnapshot`, `overviewSnapshots`, inline `countShown`, and observable outcome checks replacing direct `RefreshState.lastFreshAutoNeeded`/`lastFreshSnapshot` assertions) to call `Visibility.publish`/`publishAll`. Done when targeted unit tests pass (new assertions watched failing first) and `BarWidget.qml` regex slicing is removed from `Lifecycle.test.mjs` and `RecordsReader.test.mjs`. Out of scope: `BarWidget.qml`, `ProviderItem.qml`, and offscreen QML harnesses.
- [ ] Wire BarWidget, ProviderItem, and offscreen QML harnesses to Visibility.publishAll. Blocked by: Add Visibility.publish, publishAll, clearProvider, and pillLayout.labelRole with unit tests. User stories covered: 1, 2, 3, 4, 5. Replace `BarWidget.qml`'s `pillSnapshot`/`overviewSnapshots` and `RefreshState.lastFreshSnapshot`/`lastFreshAutoNeeded` with an opaque `visibilityMemory` object passed to `Visibility.publishAll`/`clearProvider` (supplying `Usage.agentId` on `state` and `Usage.snapshot(provider, null, now)` for missing records); wire `ProviderItem.qml` `labelColor` to `pillLayout.labelRole` and delete the `ProviderItem.qml` regex slice from `tests/unit/SettingsPopup.test.mjs`; update `tests/qml/hover/shell.qml`, `tests/qml/panel-look/shell.qml`, and `tests/qml/panel-look/pills.qml` to use `Visibility.publish` (passing `state.refreshHistory` instead of mutating `snap.failed = true`). Done when `scripts/gate`, `scripts/hover-look`, and `scripts/panel-look` pass and `rg "BarWidget\\.qml|ProviderItem\\.qml" tests/unit/Lifecycle.test.mjs tests/unit/RecordsReader.test.mjs tests/unit/SettingsPopup.test.mjs` shows zero QML slicing for those files. Out of scope: `RecordsReader.qml` slicing (`027-unify-qml-sandbox-and-retire-last-slicers`), `SignIn.js` (`024-signin-state-machine-and-view`), and `Card.js` (`025-card-view-model-and-structured-extralines`).

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` and `RefreshState.js` (with `024-signin-state-machine-and-view` and `026-shell-state-multi-monitor-coordinator`), `tests/unit/SettingsPopup.test.mjs` (with `024`, `025`, `027`), `tests/unit/RecordsReader.test.mjs` (with `025`, `027`), and `tests/unit/Lifecycle.test.mjs` (with `025`).
- `tests/qml/shell.qml` passes a literal `pillLayout` without `labelRole`; `undefined !== 'urgent'` evaluates safely to `normalTextColor`.
- `scripts/bar-look` live check applies after push when confirming the live bar widget renders with no QML errors.
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 1).

## Outcome

Pending.

## Replan notes

- 2026-12-22 (`request_id: 2026-12-22-arch-023-027`, dispatch `023-replan-1`, input revision `925b063`, trigger: Step 1 state-model review `verdict: changes_requested`):
  1. `error-or-setup-or-idle` row (`requirements.md:51`) conflated prior state with incoming event and contradicted baseline `BarWidget.qml:118` / `Visibility.js:41` (`error` never clears memory; `setup`/`idle` overwrite `lastFreshSnapshot` with `limitsFetchedAt: undefined` and update `lastFreshAutoNeeded`, except `sameFetch` when `last.failed && last.fetchedAt === undefined` skips `lastFreshSnapshot` while still updating `lastFreshAutoNeeded`). Split `error` from `setup`/`idle` and separate prior state from incoming event.
  2. `calmStale` transitions (`requirements.md:43,45,49`) omitted `refreshFailures < 2` and `age >= 0` (and `not Cooked` / stay vs exit cases).
  3. `labelRole` cells (`requirements.md:42-44`) hardcoded `''` without `!usage.reauth` (`Usage.js:133`, `ProviderItem.qml:23`).
  4. `reset-grace-skew-retry` (`requirements.md:46`) omitted `resetExpiredAt === expiredAt` and non-failure exit when `resetAttempts >= 2` or `resetExpiredAt !== expiredAt`.
  5. Minor: include full `holdResetGrace` preconditions (`!limitsStale`, `age < staleLimit`, `0 < expiredAt <= now`, `cachedFresh.limitsFetchedAt === reading.limitsFetchedAt`) on `fresh-calm` / `fresh-active` grace cells.
  Agent decision: preserve baseline `BarWidget.qml`/`Visibility.js`/`Usage.js` semantics exactly in the state model table (no behaviour change requested by `023`). Proposed action: isolated `bc-drain-planner` updates `requirements.md` § State model (and `plan.md` notes/marker) -> fresh independent `bc-drain-reviewer` plan check -> commit -> fresh Step 1 state-model re-review.
