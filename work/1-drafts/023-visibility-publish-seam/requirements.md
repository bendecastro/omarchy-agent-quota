# Requirements: Visibility snapshot publication seam

## Problem Statement
The visibility rules for a Provider pill are split between low-level helpers in the visibility module and orchestration code inside the bar widget QML file. The bar widget manually tracks two global fresh-reading maps, decides reset grace, checks whether a failed refresh matches the current fetch, remembers whether Auto needed the last fresh reading, strips pace when Auto switches to a question mark, and clears both global maps after sign-in. Two unit test suites regex-slice the bar widget QML source to test this logic, one unit test regex-slices the pill QML for its label colour rule, and all three offscreen QML preview harnesses hand-replicate an incomplete subset of publication (skipping failure pace-stripping and reset grace).

## Solution
Deepen the visibility module so it owns the complete pill-snapshot publication pipeline behind one small interface (`publish`, `publishAll`, `clearProvider`) and includes the pill label colour role (`labelRole`) on the published layout. The bar widget, unit tests, and offscreen QML harnesses all cross that same seam, removing QML regex slicing for bar publication and pill label colour without changing any user-facing behaviour defined in ADR 0001 and ADR 0002.

## User Stories
1. As an owner glancing at the bar, I want Pill visibility, reset-grace holds, calm-Stale suppression, failure question marks, and pace stripping to behave identically across the bar, Hover card, and Overview so no surface contradicts another.
2. As an owner completing sign-in for a Provider, I want cached fresh-reading memory and Auto-need memory for that Provider cleared in one call so stale pre-sign-in state never leaks onto the bar.
3. As a maintainer, I want `Visibility.js` to own the `Usage` + `Refresh` + `Visibility` join behind one interface so changes to reset grace or failure gating happen in one module instead of being mirrored across QML and preview scripts.
4. As a maintainer, I want `pillLayout.labelRole` computed inside `Visibility.js` so the pill's urgent-vs-plain status colour rule is testable through the same seam as visibility.
5. As a maintainer, I want offscreen QML harnesses and lifecycle/records unit tests to call the real `Visibility.publish` / `publishAll` interface with zero regex slicing of `BarWidget.qml` or `ProviderItem.qml`.

## Implementation Decisions
- **Deep publication interface in `Visibility.js`:**
  - `publish(provider, reading, settings, state, now)` computes and returns the published Provider snapshot (with `failed`, pace stripping when `layout.question && usage.failed`, `pillLayout`, and `shownOnBar`).
  - `state` carries `{ refreshHistory, graceUntil, memory }` (defaulting missing subfields safely for harnesses that pass `{}`), where `memory` is an opaque object owned by `Visibility.js` holding both per-Provider last-fresh snapshot and last-fresh Auto-need records.
  - `publishAll(settings, records, state, now)` returns the `{ [provider]: publishedSnapshot }` map for `settings.providers` (replacing `BarWidget`'s `overviewSnapshots`).
  - `clearProvider(memory, provider)` deletes both cached entries for `provider` from the opaque `memory` object.
  - Missing `reading` falls back cleanly to a setup snapshot (preserving current behaviour when a Provider record has not been read yet; callers may pass `Usage.snapshot(provider, null, now)` or let `BarWidget` supply the fallback so `Visibility.js` does not gain a hard dependency on `Usage.js`).
- **Keep core rule exports intact (settled grilling decision):**
  - Keep `Visibility.layout` and `Visibility.monitorsSession` exported so dense edge-case matrix tests stay direct and intact.
  - Fold `holdResetGrace` and `rememberFresh` inside `Visibility.js` behind `publish` (no longer part of the QML-facing seam).
- **Pill label colour role:**
  - Add `labelRole` to the returned `pillLayout`: `'urgent'` when `usage.setup || usage.reauth || usage.error || usage.stale`, otherwise `''` (plain).
  - The pill QML resolves `pillLayout.labelRole === 'urgent' ? urgentTextColor : normalTextColor` instead of repeating the boolean rule inline.
- **Opaque memory in `RefreshState.js`:**
  - Replace the two separate `lastFreshAutoNeeded` and `lastFreshSnapshot` globals with one `visibilityMemory` object (later consolidated further by item `026-shell-state-multi-monitor-coordinator`).

### State model

Rows are the Provider's prior state in `memory` + refresh history at the moment `publish(provider, reading, settings, state, now)` runs. Columns are incoming events/readings. Every cell names the required outcome (published `shownOnBar`/`question`/`failed`/pace, and updated `memory`).

| Prior state | Fresh calm reading | Fresh urgent reading | Expired reading within 90s grace (no post-reset failure) | Expired reading past 90s or failed post-reset refresh | Same-fetch 1st failed refresh (Auto / On) | Same-fetch 2nd+ failed refresh (Auto / On) | Sign-in `clearProvider` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `unseen` (no cached fresh) | Save fresh & `autoNeeded: false`; Auto hidden, On shown; no `?`, pace intact | Save fresh & `autoNeeded: true`; shown; no `?`, pace intact | No cached fresh to hold; publish stale reading; Auto `?` shown (`labelRole: 'urgent'`), pace null | Publish stale reading; Auto `?` shown (`labelRole: 'urgent'`), pace null | Auto: `failed: true`, no `?` unless Cooked or past staleness limit (pace intact if no `?`, stripped if `?`). On: `failed: true`, gauges intact | Auto: `failed: true`, `?` shown, pace stripped. On: `failed: true`, gauges intact | No-op; memory stays empty |
| `fresh-calm` (`autoNeeded: false`) | Replace fresh & `autoNeeded: false`; Auto hidden, On shown | Replace fresh & `autoNeeded: true`; shown | Hold cached fresh snapshot (`effective !== reading`, do not overwrite `autoNeeded`); Auto hidden, On shown, no `?` | Drop grace; publish stale reading; if under 1h, not Cooked, not failed → calm-Stale (Auto hidden, `question: true`); else Auto `?` shown | Auto: `failed: true`, no `?` unless Cooked/past limit; keep last fresh snapshot in memory untouched. On: `failed: true`, gauges intact | Auto: `failed: true`, `?` shown, pace stripped; do not overwrite fresh memory. On: `failed: true`, gauges intact | Delete both cached entries; next reading treated as `unseen` |
| `fresh-active` (`autoNeeded: true`) | Replace fresh & `autoNeeded: false`; Auto hidden, On shown | Replace fresh & `autoNeeded: true`; shown | Hold cached fresh snapshot (`effective !== reading`, do not overwrite `autoNeeded`); shown, no `?`, pace intact | Drop grace; publish stale reading; Auto `?` shown (`labelRole: 'urgent'`), pace null | Auto: `failed: true`, no `?` unless Cooked/past limit; if no `?`, keep active layout & pace. On: `failed: true`, gauges intact | Auto: `failed: true`, `?` shown, pace stripped; fresh memory unchanged. On: `failed: true`, gauges intact | Delete both cached entries |
| `reset-grace` (holding prior fresh) | Replace fresh & update `autoNeeded`; exit grace cleanly | Replace fresh & update `autoNeeded`; exit grace cleanly | Continue holding cached fresh snapshot (provided age < `staleLimit`) | End grace; publish stale reading (calm-Stale if prior `autoNeeded === false` and eligible, else `?` shown) | Post-reset failure (`last.at >= expiredAt` or same `fetchedAt`) ends grace immediately; publish stale + `?` on Auto (On keeps `failed: true`, gauges intact if not stale) | End grace immediately; Auto `?` shown, pace stripped | Delete both cached entries |
| `reset-grace-skew-retry` (newer `limitsFetchedAt >= expiredAt`, still expired `resetsAt`, `resetAttempts < 2`, `!failed`) | Replace fresh & update `autoNeeded`; exit grace cleanly | Replace fresh & update `autoNeeded`; exit grace cleanly | Continue holding cached fresh snapshot while awaiting single 30s retry (within 90s and `staleLimit`) | End grace; publish stale reading (calm-Stale if eligible, else `?` shown) | Failed retry ends grace immediately; Auto `?` shown, pace stripped | End grace immediately; Auto `?` shown, pace stripped | Delete both cached entries |
| `failed-1` (`sameFetch`, `failures: 1`) | New `limitsFetchedAt` clears `sameFetch` (`failed: false`); save fresh & `autoNeeded` | New `limitsFetchedAt` clears `sameFetch` (`failed: false`); save fresh & `autoNeeded` | Post-reset failure blocks grace if `at >= expiredAt` or same `fetchedAt`; otherwise hold only if prior fresh exists and satisfies `holdResetGrace` | Publish stale reading; calm-Stale ineligible while `failed: true`; Auto `?` shown | Remains `failed: true`, `failures: 1`; Auto hides `?` unless Cooked or past `staleLimit`; On keeps gauges | Escalates to `failed-2+`: Auto `?` shown, pace stripped; On keeps gauges | Delete both cached entries |
| `failed-2+` (`sameFetch`, `failures >= 2`) | New `limitsFetchedAt` clears `sameFetch` (`failed: false`); save fresh & `autoNeeded` | New `limitsFetchedAt` clears `sameFetch` (`failed: false`); save fresh & `autoNeeded` | Post-reset failure blocks grace; publish stale + Auto `?` | Publish stale + Auto `?` | N/A if same failure history; new fetch clears `sameFetch` | Remains `failed: true`; Auto `?` shown, pace stripped; On keeps gauges | Delete both cached entries |
| `stale-calm` (`autoNeeded: false`, stale < 1h, not Cooked, not failed) | Replace fresh & `autoNeeded: false` | Replace fresh & `autoNeeded: true` | Within 90s grace only if cached fresh exists and eligible; otherwise stays stale-calm | Past 1h (or `staleLimit` after 1 failure) → transitions to `stale-visible` (`?` shown on Auto) | Auto: `failed: true`, `failures: 1`, `maxAge` tightens to `staleLimit` (30m with session / 60m without); still stale-calm if within limit | Auto: `failed: true`, `failures >= 2`, transitions to `stale-visible` (`?` shown, pace stripped) | Delete both cached entries |
| `stale-visible` (`?` shown on Auto) | Replace fresh & `autoNeeded: false`; exits `?` | Replace fresh & `autoNeeded: true`; exits `?` | No grace if `limitsStale` or past 90s; holds only when fresh cache still qualifies | Remains `stale-visible` (`?` shown, pace null) | Remains `stale-visible` (`failed: true`) | Remains `stale-visible` (`failed: true`, pace null) | Delete both cached entries |
| `error-or-setup-or-idle` | Save fresh & `autoNeeded` (never overwrites with error/setup/idle) | Save fresh & `autoNeeded` | No reset grace (errors/setup/idle never hold grace) | Stays error (`?` shown on Auto, `labelRole: 'urgent'`), setup (On shown urgent, Auto hidden), or idle (Auto shown except Muse) | `failed` forced `false` when `error \|\| stale \|\| setup \|\| idle` | `failed` forced `false` when `error \|\| stale \|\| setup \|\| idle` | Delete both cached entries |

Note: On every row above, `effective === reading` is required before updating `lastFreshAutoNeeded[provider]`, and only non-stale, non-error, non-same-fetch-failed readings update `lastFreshSnapshot[provider]`.

## Testing Decisions
- Test through the deep `Visibility.publish` / `publishAll` / `clearProvider` interface in `tests/unit/Visibility.test.mjs`, `tests/unit/RecordsReader.test.mjs`, and `tests/unit/Lifecycle.test.mjs` — zero regex slicing of `BarWidget.qml` or `ProviderItem.qml`.
- Preserve Level 2 exhaustive cross-window state matrix invariants in `tests/unit/Lifecycle.test.mjs` (35 × 2 × 4 = 280 cases covering signal muting, Grounded blocking, degraded cards, and pinned failures) and exhaustive 3⁵ mode combinations in `tests/unit/RecordsReader.test.mjs`.
- Keep existing `Visibility.layout` matrix tests in `tests/unit/Visibility.test.mjs`.
- Verify new assertions fail before implementing (`labelRole`, `clearProvider`, `publishAll` omitting/stripping pace on Auto failed `?`).
- Verify offscreen visual parity with `scripts/hover-look` and `scripts/panel-look` (including `pills.png`).

## Out of Scope
- Changing any balance step, Auto reveal threshold, reset-grace timing, or failure-retry rule (behaviour must match ADR 0001 and ADR 0002).
- `RecordsReader.qml` regex slicing (handled by `027-unify-qml-sandbox-and-retire-last-slicers`).
- `SignIn.js` state machine (`024-signin-state-machine-and-view`), `Card.js` view-model (`025-card-view-model-and-structured-extralines`), and `ShellState.js` coordinator (`026-shell-state-multi-monitor-coordinator`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 1).
- Owner's grilling decision (2026-12-21): keep `layout` and `monitorsSession` exported; fold `holdResetGrace`/`rememberFresh` behind `publish`; place `labelRole` on `Visibility.js`.
