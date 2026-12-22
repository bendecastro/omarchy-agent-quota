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
Plan review: bc-drain-reviewer, approved (replan-2)
Rounds: 3 blocking reviews, 2 replans
Built by: antigravity · gemini-helium:high
Reviewed by: antigravity · gemini-helium:high

## Steps

- [x] Review the state model. Blocked by: none. User stories covered: all state transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing states, events, orderings, and edge cases. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
  Review: changes requested by bc-drain-reviewer 2026-12-22
  Review: changes requested by bc-drain-reviewer 2026-12-22 (round 2: stale-visible calmStale exit)
  Review: approved by bc-drain-reviewer 2026-12-22
  Gate: pass no code gate needed at c58a2e1 2026-12-22
- [x] Add Visibility.publish, publishAll, clearProvider, and pillLayout.labelRole with unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `publish(provider, reading, settings, state, now)`, `publishAll(settings, records, state, now)`, and `clearProvider(memory, provider)` in `Visibility.js` (keeping `layout` and `monitorsSession` exported while folding `holdResetGrace` and `rememberFresh` behind `publish`), add `pillLayout.labelRole` (`'urgent'` for `setup || reauth || error || stale`, `''` otherwise), add direct unit tests in `tests/unit/Visibility.test.mjs` (migrating the direct `rememberFresh`/`holdResetGrace` tests there to `publish`), and migrate `tests/unit/Lifecycle.test.mjs` and `tests/unit/RecordsReader.test.mjs` (`pillSnapshot`, `overviewSnapshots`, inline `countShown`, and observable outcome checks replacing direct `RefreshState.lastFreshAutoNeeded`/`lastFreshSnapshot` assertions) to call `Visibility.publish`/`publishAll`. Done when targeted unit tests pass (new assertions watched failing first) and `BarWidget.qml` regex slicing is removed from `Lifecycle.test.mjs` and `RecordsReader.test.mjs`. Out of scope: `BarWidget.qml`, `ProviderItem.qml`, and offscreen QML harnesses.
  Review: approved by bc-drain-reviewer 2026-12-22
  Review: changes requested by bc-drain-reviewer 2026-12-22
  Review: approved by bc-drain-reviewer 2026-12-22
  Gate: pass node --test tests/unit/Visibility.test.mjs tests/unit/Lifecycle.test.mjs tests/unit/RecordsReader.test.mjs at 102759a 2026-12-22
- [x] Wire BarWidget, ProviderItem, and offscreen QML harnesses to Visibility.publishAll. Blocked by: Add Visibility.publish, publishAll, clearProvider, and pillLayout.labelRole with unit tests. User stories covered: 1, 2, 3, 4, 5. Replace `BarWidget.qml`'s `pillSnapshot`/`overviewSnapshots` and `RefreshState.lastFreshSnapshot`/`lastFreshAutoNeeded` with an opaque `visibilityMemory` object passed to `Visibility.publishAll`/`clearProvider` (supplying `Usage.agentId` on `state` and `Usage.snapshot(provider, null, now)` for missing records); also replace `BarWidget.qml`'s fallback `root.pillSnapshot(modelData, root.preferences, reader.snapshots)` expression inside the `Repeater` delegate (`BarWidget.qml:372`, keeping `countShown` in `BarWidget.qml:145-147`); wire `ProviderItem.qml` `labelColor` to `pillLayout.labelRole` and delete the `ProviderItem.qml` regex slice from `tests/unit/SettingsPopup.test.mjs`; update `tests/qml/hover/shell.qml`, `tests/qml/panel-look/shell.qml`, and `tests/qml/panel-look/pills.qml` to use `Visibility.publish` (passing `state.refreshHistory` instead of mutating `snap.failed = true`). Done when `scripts/gate`, `scripts/hover-look`, and `scripts/panel-look` pass and `rg "BarWidget\\.qml|ProviderItem\\.qml" tests/unit/Lifecycle.test.mjs tests/unit/RecordsReader.test.mjs tests/unit/SettingsPopup.test.mjs` shows zero QML slicing for those files. Out of scope: `RecordsReader.qml` slicing (`027-unify-qml-sandbox-and-retire-last-slicers`), `SignIn.js` (`024-signin-state-machine-and-view`), and `Card.js` (`025-card-view-model-and-structured-extralines`).
  Review: untested (review incomplete) by bc-drain-reviewer 2026-12-22 (round 1: hover-look/panel-look omitted from packet)
  Review: approved by bc-drain-reviewer 2026-12-22 (round 2: Spec and Standards)
  Gate: pass node --test tests/unit/Visibility.test.mjs tests/unit/Lifecycle.test.mjs tests/unit/RecordsReader.test.mjs tests/unit/SettingsPopup.test.mjs && scripts/qml-test && scripts/hover-look && scripts/panel-look at 1888b87 2026-12-22

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` and `RefreshState.js` (with `024-signin-state-machine-and-view` and `026-shell-state-multi-monitor-coordinator`), `tests/unit/SettingsPopup.test.mjs` (with `024`, `025`, `027`), `tests/unit/RecordsReader.test.mjs` (with `025`, `027`), and `tests/unit/Lifecycle.test.mjs` (with `025`).
- `tests/qml/shell.qml` passes a literal `pillLayout` without `labelRole`; `undefined !== 'urgent'` evaluates safely to `normalTextColor`.
- `scripts/bar-look` live check applies after push when confirming the live bar widget renders with no QML errors.
- Closeout integration review (`4896fb3`, Run 1 combined tree): `approved` by `bc-drain-reviewer` (`findings: []`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 1).

## Outcome

Landed locally on `main` (unpushed, local-only single-driver drain `2026-12-22-run1`):
- Step 1 (`102759a`): state model approved round 3 after 2 replans (`f5e9174`, `c58a2e1`).
- Step 2 (`1888b87`): added `Visibility.publish`, `publishAll`, `clearProvider`, and `pillLayout.labelRole` with unit tests.
- Step 3 (`672d099`): wired `BarWidget.qml`, `ProviderItem.qml`, `RefreshState.js`, and QML harnesses to `Visibility.publish`/`publishAll`; retired `BarWidget.qml` and `ProviderItem.qml` QML regex slicing.
- Batch gate (`4896fb3`, tree `d91af1af`): `scripts/gate` pass (170/170 unit + `qml` + `privacy` + `json`), `scripts/hover-look` pass (13 PNGs, clean), `scripts/panel-look` pass (11 PNGs, clean).
- Closeout integration review: `approved` (`findings: []`).
- Deferred post-push: `scripts/bar-look` live bar render check.

## Replan notes

- 2026-12-22 (`request_id: 2026-12-22-arch-023-027`, dispatch `023-replan-1`, input revision `925b063`, trigger: Step 1 state-model review `verdict: changes_requested`):
  1. `error-or-setup-or-idle` row (`requirements.md:51`) conflated prior state with incoming event and contradicted baseline `BarWidget.qml:118` / `Visibility.js:41` (`error` never clears memory; `setup`/`idle` overwrite `lastFreshSnapshot` with `limitsFetchedAt: undefined` and update `lastFreshAutoNeeded`, except `sameFetch` when `last.failed && last.fetchedAt === undefined` skips `lastFreshSnapshot` while still updating `lastFreshAutoNeeded`). Split `error` from `setup`/`idle` and separate prior state from incoming event.
  2. `calmStale` transitions (`requirements.md:43,45,49`) omitted `refreshFailures < 2` and `age >= 0` (and `not Cooked` / stay vs exit cases).
  3. `labelRole` cells (`requirements.md:42-44`) hardcoded `''` without `!usage.reauth` (`Usage.js:133`, `ProviderItem.qml:23`).
  4. `reset-grace-skew-retry` (`requirements.md:46`) omitted `resetExpiredAt === expiredAt` and non-failure exit when `resetAttempts >= 2` or `resetExpiredAt !== expiredAt`.
  5. Minor: include full `holdResetGrace` preconditions (`!limitsStale`, `age < staleLimit`, `0 < expiredAt <= now`, `cachedFresh.limitsFetchedAt === reading.limitsFetchedAt`) on `fresh-calm` / `fresh-active` grace cells.
  Agent decision: preserve baseline `BarWidget.qml`/`Visibility.js`/`Usage.js` semantics exactly in the state model table (no behaviour change requested by `023`). Proposed action: isolated `bc-drain-planner` updates `requirements.md` § State model (and `plan.md` notes/marker) -> fresh independent `bc-drain-reviewer` plan check -> commit -> fresh Step 1 state-model re-review.
- 2026-12-22 (`request_id: 2026-12-22-arch-023-027`, dispatch `023-replan-2`, input revision `f5e9174`, trigger: Step 1 state-model review round 2 `verdict: changes_requested`):
  - Prior findings from round 1: all 5 resolved (`after-error`/`after-setup`/`after-idle`, `calmStale` definition, `labelRole` `!reauth`, `reset-grace-skew-retry`, `holdResetGrace` preconditions).
  - New blocker (`requirements.md:63`): `stale-visible` row's `'Expired reading failing grace'` and `'Same-fetch 1st failed refresh (failures: 1)'` cells stated unconditionally that it stays `stale-visible`, missing that `lastFreshAutoNeeded` is never cleared on stale/failed readings (`Visibility.js:41`), so a newer expired reading `R3(T2 !== T1)` meeting `calmStale` (`age >= 0 && age < maxAge`, `!hasZeroLeft`, `!error`, `failures < 2`) exits `stale-visible` to `stale-calm` (`shown: false`).
  - Strategy change to prevent a 3rd blocking round: audit EVERY stale-emitting cell across ALL rows (`fresh-active`, `reset-grace-skew-retry`, `failed-1`, `failed-2+`, `stale-visible`, `after-error`, `after-setup`, `after-idle`) directly against `Visibility.js:47-66` so every cell routes through the single `calmStale` predicate instead of hand-stating unconditional `? shown` / `remains stale-visible`.
  Changed in `023-replan-1` (uncommitted for independent plan check; `Replanning:` and `Rounds:` left for reviewer/driver):
  - `requirements.md` § State model: separated prior state (rows) from incoming events (added `Incoming error reading` and `Incoming setup / idle reading` columns); split `error-or-setup-or-idle` into `after-error`, `after-setup`, and `after-idle` matching baseline `BarWidget.qml:118-130`, `Visibility.js:20-51,97`, and `Usage.js:116-133,201` (incl. `error` retaining memory so fresh→error→expired holds grace, `setup`/`idle` overwriting `lastFreshSnapshot` with `limitsFetchedAt: undefined` and updating `lastFreshAutoNeeded` so later valid stale after `setup` or Muse `idle` enters `calmStale`, and the `last.failed && last.fetchedAt === undefined` edge case skipping `lastFreshSnapshot` while still updating `lastFreshAutoNeeded`).
  - `requirements.md` § State model: added explicit shared helper definitions for `labelRole` (`usage.reauth ? 'urgent' : ''` on fresh/idle cells), full `holdResetGrace` preconditions (`Visibility.js:20-36`), full `calmStale` preconditions (`refreshFailures < 2`, `age >= 0`, `age < maxAge`, not Cooked, `!usage.failed`, `!usage.error`, `lastFreshAutoNeeded === false`), same-fetch failure check, and both stay vs exit branches on `stale-calm`.
  - `requirements.md` § State model: added `resetExpiredAt === expiredAt`, `(resetAttempts || 0) < 2`, and `reading.limitsFetchedAt >= expiredAt` to `reset-grace-skew-retry`, plus explicit non-failure exit when `resetAttempts >= 2`, `resetExpiredAt !== expiredAt`, or `reading.limitsFetchedAt < expiredAt` (`Visibility.js:31-34`, `Lifecycle.test.mjs:136-142`).
  - `requirements.md` § Implementation Decisions: specified defaults for omitted/nullish `state` and `state.memory` (ephemeral `{}` per call, no throw, no hidden global) and `clearProvider(undefined, provider)` (safe no-op).
  - `plan.md`: set `Plan review: pending`; reminded Step 3 builder to replace the fallback `root.pillSnapshot(...)` expression in `BarWidget.qml`'s `Repeater` delegate (`BarWidget.qml:372`) while keeping `countShown` (`BarWidget.qml:145-147`).
  Changed in `023-replan-2` (uncommitted for independent plan check; `Replanning:` and `Rounds:` preserved intact per handoff):
  - `requirements.md` § State model: added shared `staleAuto(failures)` helper definition routing every stale Auto output through `now >= state.graceUntil && !calmStale(...)` (and `On` mode ignoring both), plus an explicit retained-`lastFreshAutoNeeded` summary classifying all 12 rows (`false`, not `false`, or depends on retained value).
  - `requirements.md` § State model: swept every stale-emitting cell across all 12 rows (`unseen`, `fresh-calm`, `fresh-active`, `reset-grace`, `reset-grace-skew-retry`, `failed-1`, `failed-2+`, `stale-calm`, `stale-visible`, `after-error`, `after-setup`, `after-idle`) to remove unconditional `"Auto ? shown"` and `"remains stale-visible"` claims. Key fixes: `stale-visible` can exit to `stale-calm` when `now < graceUntil` or retained `autoNeeded === false` with a stale/expired reading meeting `calmStale` (e.g. newer `T2 !== T1`, `!hasZeroLeft`, `failures < 2`, or widened `maxAge`); `failed-2+` failing-grace cell now covers `!sameFetch` (`failures: 0` / `60m`) entering `stale-calm` when retained `autoNeeded === false`; `failed-1` failing-grace and `failures: 1` cells cover both `!sameFetch` and `sameFetch` with `graceUntil`; `unseen`, `fresh-active`, `stale-calm`, `after-error`, `after-setup`, and `after-idle` stale fallbacks all route through `staleAuto`.
  - `plan.md`: set `Plan review: pending`; kept `Replanning:` and `Rounds: 2 blocking reviews, 1 replans` intact; Step 1 left unchecked.
