# Requirements: ShellState multi-monitor coordinator

## Problem Statement
On HEAD (`0ef0ead`), `RefreshState.js` holds six open mutable globals mutated directly from `BarWidget.qml` (five after `023-visibility-publish-seam` consolidates the two fresh-reading maps into `visibilityMemory`). Host election (`widgets[0]`) is duplicated across three sites with inconsistent fallbacks. Every monitor independently runs both the 30-second poll timer and `resetWakeTimer`, multiplying blocking file reads on multi-monitor setups. Unplug handling is split: `Refresh.detach` knows about the settings `saveQueue` (leaking settings concerns into `Refresh.js`), while `BarWidget.qml`'s destruction hook tears down `signInProcess` inline (silently resetting shared sign-in state to Overview) and drops any pending `postSignInRefreshTimer` if the owning monitor disconnects during the 1.5-second window after sign-in.

## Solution
Replace `RefreshState.js` with `ShellState.js`, one cohesive shell-wide coordinator module owning host election, explicit host-promotion callbacks for the poll and reset-wake timers, encapsulated state/publishers, and one unified `detach(widget, now, releaseRefresh)` covering refresh lock release, settings `saveQueue` hand-off, `postSignInRefresh` hand-off, and originating-monitor sign-in teardown. `Refresh.js` drops all knowledge of `widgets` and `saveQueue`. Sign-in runs on the monitor that initiated it; if that monitor disconnects mid-sign-in, surviving monitors show an interrupted sign-in error with `Try again` instead of silently returning to Overview.

## User Stories
1. As an owner on a multi-monitor setup, I want only one elected host monitor running the 30-second poll and `resetWakeTimer` so disk reads and timer wakes are not duplicated across monitors.
2. As an owner unplugging a monitor during a refresh, settings save, or post-sign-in refresh, I want pending work handed off cleanly to the surviving host (or released as failed if a refresh process died) so nothing locks up or gets lost.
3. As an owner running in-panel sign-in on monitor 1, I want unplugging monitor 0 to leave my sign-in running uninterrupted.
4. As an owner whose monitor running an active sign-in disconnects mid-flow, I want surviving monitors to show an interrupted sign-in error with `Try again` instead of silently disappearing back to Overview.
5. As a maintainer, I want `Refresh.js` to stay pure refresh scheduling/backoff with no knowledge of `widgets` or `saveQueue`, and all host-election and cross-monitor sign-in replacement rules tested directly in `ShellState.test.mjs`.

## Implementation Decisions
- **Replace `RefreshState.js` with `ShellState.js` (`.pragma library`):**
  - Keep a single shell-wide `.pragma library` file.
  - Export `register(widget)`, `host()`, `isHost(widget)`, `detach(widget, now, releaseRefresh)`, and clean accessors/publishers for refresh (`shared`, `publishRefresh`), sign-in (`signIn`, `publishSignIn`, `routeSignInAction`, `signInProcessExited`, `requestSignIn`), `paceHistory`, and `visibilityMemory`.
  - Test directly by stripping `.pragma library` in a fresh `vm.createContext` per test (matching `tests/unit/Refresh.test.mjs:123`) — no production `reset()` helper needed.
- **Host-only scheduling (non-reactive `.pragma library` rule):**
  - Plain `.pragma library` variables do not notify QML bindings. Therefore `BarWidget.qml` never binds timer `running` directly to `ShellState.isHost(root)`; instead, `register(widget)` sets initial host state and `detach` calls `survivor.becomeHost()` explicitly when promoting a new host.
  - Only the host runs the 30-second poll timer and `resetWakeTimer`; gate `scheduleResetWake()` inside the function itself (covering all three call sites: `showRefresh`, `onProviderSnapshotsChanged`, and `Component.onCompleted`).
- **Settings `saveQueue` hand-off:**
  - `changeSetting` routes writes to `ShellState.host()?.changeSetting(key, value)` (guarding an empty widgets list).
  - `ShellState.detach` copies `widget.saveQueue` to the promoted host, sets `widget.saveQueue = []` BEFORE invoking `survivor.flushSaveQueue()` (so teardown `saveProcess.onRunningChanged` cannot slice or trigger `syncFromSettings()` on stale state).
- **Refresh lock release:**
  - Remove `Refresh.detach` from `Refresh.js` (zero knowledge of `widgets` or `saveQueue`).
  - `ShellState.detach(widget, now, releaseRefresh)` calls `releaseRefresh(shared, widget, now)` and then `publishRefresh()` when `widget.ownsRefresh` is true; `BarWidget.qml` passes a thin callback invoking `Refresh.release(shared, refreshProcess.command, widget.beforeRefresh, {}, now)` directly (no extra `Refresh.releaseInterrupted` wrapper needed).
- **Originating-monitor sign-in & single-process invariant (`processOwner` + `pendingOwner`):**
  - Separate `processOwner` (widget currently running `signInProcess`) from `pendingOwner` (widget requesting replacement sign-in while `processOwner` is stopping, carrying `pendingStart: { provider, reauth }`).
  - Action routing: `cancel`, `submitCode`, `openPaste`, `reopenUrl`, `clearError` emitted from ANY monitor popup route through `ShellState.routeSignInAction(action, payload)` to `processOwner` (or update `pendingOwner` / shared state when stopping).
  - Single-process invariant: if `M1` starts sign-in while `M0` is `processOwner`, `ShellState` records `pendingOwner = M1` and asks `M0` to stop its process (`stopSignInProcess()`). When `M0` reports exit, `ShellState` starts `M1`'s pending sign-in and promotes `processOwner = M1`. If `M0` unplugs before exit while `pendingOwner` is set, `ShellState` immediately starts `pendingOwner`'s sign-in instead of publishing `signin.interrupted`.
  - Teardown ordering: when `processOwner` unplugs, `BarWidget.qml` clears its local `ownsSignIn` flag BEFORE calling `signInProcess.signal(15)` so a late `onExited` cannot overwrite or double-publish after `signin.interrupted`.
  - Interrupted error: when `processOwner` unplugs while sign-in is running and no `pendingOwner` is queued, `ShellState.detach` publishes `SignIn` interrupted error state (`i18n/en.json` key `signin.interrupted`: `"Sign-in was interrupted. Try again."`) so surviving monitors show `Try again`.
- **Host-delegated `postSignInRefresh`:**
  - On `finished`, whichever widget ran sign-in delegates `postSignInRefresh` (`{ provider, agent, at }`) to `ShellState.host().schedulePostSignInRefresh(...)` so only the host owns `postSignInRefreshTimer`. On host unplug, `ShellState.detach` transfers `postSignInRefresh` to the promoted host and restarts its timer.
- **Docs & test references:**
  - Update `tests/unit/SettingsPopup.test.mjs:196` (replacing `RefreshState.publishSignIn`) and `docs/design/controls.md:60` (naming `ShellState` and `signin.interrupted`).

### State model

Rows represent the active multi-monitor topology and in-flight ownership (`M0` is initial host, `M1` is peer, `M2` is a third monitor). Columns represent events. Every cell names the required outcome.

| Prior state | `30s poll / resetWake tick` | `M0 unplugs` | `M1 unplugs` | `M2 attaches` | `changeSetting` / non-start `signInAction` from `M1` | `startSignIn` from `M1` (or `M2` where noted) |
| --- | --- | --- | --- | --- | --- | --- |
| `1 monitor idle (M0)` | `M0` polls & runs `scheduleResetWake()` | Last widget removed; timers stop naturally | N/A | `M0` remains host; `M2` syncs state, keeps timers stopped | N/A | `M0` starts sign-in (`processOwner = M0`) |
| `2 monitors idle (M0 host, M1 peer)` | Only `M0` runs poll & `resetWakeTimer`; `M1` stays quiet | `M1.becomeHost()` starts poll timer & arms `resetWakeTimer` | `M0` stays host; no timer change | `M0` stays host; `M2` joins as peer with timers stopped | Settings → `M0` (`host()`); sign-in action → no-op (no `processOwner`) | `M1` executes `signInProcess` (`processOwner = M1`), publishes state to `M0` & `M1` |
| `2 monitors refresh owned by M0` | `M0` skips overlap (`shared.running`) | `ShellState.detach` calls `releaseRefresh` (`Refresh.release` with `{}` marks interrupted batch failed), notifies `M1`; `M1.becomeHost()` arms timers | `M0` stays host; refresh continues uninterrupted | `M2` receives `shared.feedback`/`running` on attach | Settings → `M0`; unaffected by refresh | `M1` starts sign-in independently of refresh lock |
| `2 monitors refresh owned by M1` | `M0` skips overlap (`shared.running`) | `M1.becomeHost()` arms timers; `M1`'s refresh continues uninterrupted | `ShellState.detach` calls `releaseRefresh`, notifies `M0`; `M0` stays host & arms `resetWakeTimer` | `M2` receives `shared.feedback`/`running` on attach | Settings → `M0`; unaffected by refresh | `M1` starts sign-in independently of refresh lock |
| `2 monitors saveQueue in flight on M0` | Only `M0` polls | `ShellState.detach` copies `M0.saveQueue` to `M1`, sets `M0.saveQueue = []`, calls `M1.flushSaveQueue()` and `M1.becomeHost()` | `M0` stays host; `saveQueue` continues | `M2` receives latest prefs on attach | Settings appended to `M0.saveQueue` | `M1` starts sign-in independently of `saveQueue` |
| `2 monitors sign-in running on M1` (`processOwner = M1`, `pendingOwner = null`) | Only `M0` polls | `M1.becomeHost()` arms timers; `M1`'s active sign-in continues uninterrupted | `M1` clears `ownsSignIn`, terminates `signInProcess`; `ShellState.detach` publishes `signin.interrupted` (`Try again`) to `M0` | `M2` receives live sign-in state on attach | Settings → `M0`; sign-in actions routed to `processOwner` (`M1`) | `M1` replaces its own session via `SignIn.reduce` (`stopping-replace`) |
| `2 monitors sign-in running on M0` (`processOwner = M0`, `pendingOwner = null`) | Only `M0` polls | `M0` clears `ownsSignIn`, terminates `signInProcess`; `ShellState.detach` publishes `signin.interrupted` (`Try again`) to `M1`; `M1.becomeHost()` arms timers | `M0` stays host; sign-in continues uninterrupted | `M2` receives live sign-in state on attach | Settings → `M0`; sign-in actions (`cancel`, `submitCode`, `openPaste`, etc.) routed to `processOwner` (`M0`) | `ShellState` sets `pendingOwner = M1` (`pendingStart`), stops `M0`; `M1` launches only after `M0` reports exit |
| `stopping-replace across monitors` (`processOwner = M0`, `pendingOwner = M1`) | Only `M0` polls | `M0` clears `ownsSignIn`, terminates `signInProcess`; `ShellState.detach` promotes `survivors[0].becomeHost()` and separately launches `pendingOwner`'s (`M1`'s) `pendingStart` immediately (no `signin.interrupted`) | `pendingOwner` (`M1`) unplugs: `ShellState.detach` clears `pendingOwner = null` and shifts stopping mode to cancel (`state.stage === ''`) so `M0`'s exit (or subsequent unplug while stopping-cancel) returns to `idle` without publishing `signin.interrupted` | `M2` receives live stopping/pending state | `cancel` from `M1` (or `M0`): clears `pendingOwner = null` (`stopping-cancel`). Other sign-in actions ignored while stopping | `M2` starts sign-in: replaces `pendingOwner` with `M2` and updates `pendingStart` without sending a second `stopProcess` to `M0` |
| `2 monitors postSignInRefresh pending on M0` (host) | Only `M0` polls | `ShellState.detach` transfers `postSignInRefresh` to `M1` (`becomeHost()`), clears `M0.postSignInRefresh`, restarts `M1`'s timer | `M0` stays host; timer continues | `M2` joins as peer | Settings → `M0` | Clears stale `postSignInRefresh`; `M1` becomes `processOwner` |

## Testing Decisions
- Add `tests/unit/ShellState.test.mjs` (fresh `vm.createContext` per test) walking every cell of the multi-monitor state model with fake widget objects: host election, explicit `becomeHost()` promotion, `saveQueue` copy-and-clear hand-off, refresh release via `Refresh.release` on owner unplug, non-owner unplug preserving sign-in, owner unplug publishing `signin.interrupted` (with `ownsSignIn` cleared before signal), cross-monitor action routing to `processOwner`, cross-monitor stop-then-start replacement (`M0` unplugs before exit, `M1` unplugs before exit, `M1` cancels while stopping, `M2` replaces `M1` while stopping), and host-delegated `postSignInRefresh` hand-off.
- Update `tests/unit/Refresh.test.mjs` to remove `Refresh.detach` tests and the old `RefreshState.js` load test (migrated to `ShellState.test.mjs`).
- Update `tests/unit/SettingsPopup.test.mjs:196` for `ShellState`.
- Verify `scripts/gate` and `scripts/panel-look` pass.

## Out of Scope
- Changing refresh backoff durations, 30-second poll interval, or reset-wake timing.
- Changing how `SignIn.js` parses lines or renders the sign-in tab (`024-signin-state-machine-and-view`).
- Unifying offscreen QML sandbox scripts (`027-unify-qml-sandbox-and-retire-last-slicers`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 4).
- Owner's grilling decision (2026-12-21, bulk recommended exit): run sign-in on the originating monitor; show `signin.interrupted` + `Try again` if that monitor unplugs mid-sign-in without a pending replacement.
