# Requirements: ShellState multi-monitor coordinator

## Problem Statement
`RefreshState.js` holds six open mutable globals mutated directly from `BarWidget.qml`. Host election (`widgets[0]`) is duplicated across three sites with inconsistent fallbacks. Every monitor independently runs both the 30-second poll timer and `resetWakeTimer`, multiplying blocking file reads on multi-monitor setups. Unplug handling is split: `Refresh.detach` knows about the settings `saveQueue` (leaking settings concerns into `Refresh.js`), while `BarWidget.qml`'s destruction hook tears down `signInProcess` inline (silently resetting shared sign-in state to Overview) and drops any pending `postSignInRefreshTimer` if the host monitor disconnects during the 1.5-second window after sign-in.

## Solution
Replace `RefreshState.js` with `ShellState.js`, one cohesive shell-wide coordinator module owning host election, host-only scheduling for the poll and reset-wake timers, encapsulated state/publishers, and one unified `detach(widget, now)` covering refresh lock release, settings `saveQueue` hand-off, `postSignInRefresh` hand-off, and originating-monitor sign-in teardown. `Refresh.js` drops all knowledge of `widgets` and `saveQueue`. Sign-in runs on the monitor that initiated it; if that monitor disconnects mid-sign-in, surviving monitors show an interrupted sign-in error with `Try again` instead of silently returning to Overview.

## User Stories
1. As an owner on a multi-monitor setup, I want only one elected host monitor running the 30-second poll and `resetWakeTimer` so disk reads and timer wakes are not duplicated across monitors.
2. As an owner unplugging a monitor during a refresh, settings save, or post-sign-in refresh, I want pending work handed off cleanly to the surviving host (or released as failed if a refresh process died) so nothing locks up or gets lost.
3. As an owner running in-panel sign-in on monitor 1, I want unplugging monitor 0 to leave my sign-in running uninterrupted.
4. As an owner whose monitor running an active sign-in disconnects mid-flow, I want surviving monitors to show an interrupted sign-in error with `Try again` instead of silently disappearing back to Overview.
5. As a maintainer, I want `Refresh.js` to stay pure refresh scheduling/backoff with no knowledge of `widgets` or `saveQueue`, and all host-election rules tested directly in `ShellState.test.mjs`.

## Implementation Decisions
- **Replace `RefreshState.js` with `ShellState.js` (`.pragma library`):**
  - Keep a single shell-wide `.pragma library` file.
  - Export `register(widget)`, `host()`, `isHost(widget)`, `detach(widget, now, releaseRefresh)`, `widgets` (read-only/internal discipline via helper calls), and clean accessors/publishers for `refresh` (`shared`, `publishRefresh`), `signIn` (`signIn`, `publishSignIn`, `signInOwner`), `paceHistory`, and `visibilityMemory`.
  - Add a pure helper or clean test seam inside `ShellState.js` (with `reset()` or injected container for unit tests? Keep `ShellState.js` calling a plain state transition function or providing a `createCoordinator()`? Remember `.pragma library` runs in `node:vm` by stripping `.pragma library` just like `Refresh.test.mjs:123` already does—so testing directly against the loaded module with a `reset()` test-free lifecycle works cleanly by registering/detaching mock widgets!).
- **Host-only scheduling:**
  - Only `ShellState.isHost(root)` runs the 30-second poll timer and `resetWakeTimer`.
  - When a new widget becomes host after `detach`, `BarWidget.qml` starts/re-arms the poll timer and `scheduleResetWake()` on the newly promoted host immediately.
- **Settings `saveQueue` hand-off:**
  - `changeSetting` routes writes to `ShellState.host()`.
  - `ShellState.detach` transfers `root.saveQueue` to the next host (if `root.saveQueue.length > 0`) and invokes `flushSaveQueue()` on the survivor.
- **Originating-monitor sign-in & single-process invariant:**
  - Sign-in runs on the monitor that initiated it (`ownsSignIn: true` on that `BarWidget`, tracked in `ShellState`).
  - Only one `omarchy-agent-account-add` process may run shell-wide: if monitor B starts a sign-in while monitor A owns an active sign-in process, `ShellState` instructs monitor A to stop its process and launches monitor B's sign-in only after monitor A reports process exit (via `SignIn.reduce` state).
  - If the owning monitor disconnects while `ownsSignIn` is true and sign-in is `running`, `ShellState.detach` publishes `SignIn` interrupted error state (`i18n/en.json` key `signin.interrupted`: `"Sign-in was interrupted. Try again."`) so surviving monitors display `Try again` instead of silently clearing to Overview.
  - If the host monitor disconnects while `postSignInRefresh` is pending, `ShellState.detach` transfers `{ provider, agent, at }` to the surviving host so its `postSignInRefreshTimer` resumes.
- **Simplify `Refresh.js`:**
  - Remove `widgets`, `writer`, and `saveQueue` from `Refresh.js`. Replace `Refresh.detach(...)` with a focused `Refresh.releaseInterrupted(state, started, before, now)` (or reuse `release` directly with `after = {}`).

### State model

Rows represent the active multi-monitor topology and in-flight ownership (`M0` is initial host, `M1` is peer). Columns represent events. Every cell names the required outcome.

| Prior state | `30s poll / resetWake tick` | `M0 unplugs` | `M1 unplugs` | `M2 attaches` | `changeSetting` from `M1` | `startSignIn` from `M1` |
| --- | --- | --- | --- | --- | --- | --- |
| `1 monitor idle (M0)` | `M0` polls & runs `scheduleResetWake()` | Last widget removed; timers stop naturally | N/A | `M0` remains host; `M2` syncs state, keeps timers stopped | N/A | `M0` starts sign-in? (same rule: initiating monitor `M0` sets `ownsSignIn`) |
| `2 monitors idle (M0 host, M1 peer)` | Only `M0` runs poll & `resetWakeTimer`; `M1` stays quiet | `M1` promoted to host; starts poll timer & arms `resetWakeTimer` | `M0` stays host; no timer change | `M0` stays host; `M2` joins as peer with timers stopped | Forwarded to `M0` (`host()`); `M0` broadcasts prefs & writes via `saveQueue` | `M1` executes `signInProcess` (`ownsSignIn: true` on `M1`), publishes state to `M0` & `M1` |
| `2 monitors refresh owned by M0` | `M0` skips overlap (`shared.running`) | `ShellState.detach` calls `Refresh.releaseInterrupted` (marks interrupted batch failed), notifies `M1`; `M1` promoted to host & arms timers | `M0` stays host; refresh continues uninterrupted | `M2` receives `shared.feedback`/`running` on attach | Forwarded to `M0`; unaffected by refresh | `M1` starts sign-in independently of refresh lock |
| `2 monitors refresh owned by M1` | `M0` skips overlap (`shared.running`) | `M1` promoted to host; `M1`'s refresh continues uninterrupted; `M1` arms timers | `ShellState.detach` calls `Refresh.releaseInterrupted`, notifies `M0`; `M0` stays host & arms `resetWakeTimer` | `M2` receives `shared.feedback`/`running` on attach | Forwarded to `M0`; unaffected by refresh | `M1` starts sign-in independently of refresh lock |
| `2 monitors saveQueue in flight on M0` | Only `M0` polls | `ShellState.detach` hands `M0.saveQueue` to `M1` and calls `M1.flushSaveQueue()`; `M1` becomes host | `M0` stays host; `saveQueue` continues | `M2` receives latest prefs on attach | Appended to `M0.saveQueue` | `M1` starts sign-in independently of `saveQueue` |
| `2 monitors sign-in running on M1` | Only `M0` polls | `M1` promoted to host & arms timers; `M1`'s active sign-in continues uninterrupted | `M1` terminates its `signInProcess`; `ShellState.detach` publishes `signin.interrupted` error state (`Try again`) to `M0` | `M2` receives live sign-in state on attach | Forwarded to `M0`; sign-in unaffected | Single-process invariant: `M1` replaces its own session via `SignIn.reduce` (`stopping-replace`) |
| `2 monitors sign-in running on M0` | Only `M0` polls | `M0` terminates its `signInProcess`; `ShellState.detach` publishes `signin.interrupted` error state (`Try again`) to `M1`; `M1` promoted to host & arms timers | `M0` stays host; sign-in continues uninterrupted | `M2` receives live sign-in state on attach | Forwarded to `M0`; sign-in unaffected | Single-process invariant: `ShellState` requests `M0` stop its process; `M1` launches only after `M0` signals exit (if `M0` unplugs before exit, `M1` launches immediately instead of showing error) |
| `2 monitors postSignInRefresh pending on M0` | Only `M0` polls | `ShellState.detach` hands `postSignInRefresh` to `M1` (new host) and restarts `M1`'s timer | `M0` stays host; timer continues | `M2` joins as peer | Forwarded to `M0` | Clears stale `postSignInRefresh` for replaced flow; `M1` becomes sign-in owner |

Note: `signInOwner` tracks the widget holding the running process (or pending start when replacing across monitors). Only `ShellState.detach` performs cross-monitor hand-off, keeping `BarWidget.qml`'s `Component.onDestruction` to one coordinator call plus stopping its own local `Process` if running.

## Testing Decisions
- Add `tests/unit/ShellState.test.mjs` walking every cell of the multi-monitor state model with fake widget objects (verifying host election, single-host timers, `saveQueue` hand-off, refresh release on owner unplug, non-owner unplug preserving sign-in, owner unplug publishing `signin.interrupted`, cross-monitor sign-in replacement ordering, and `postSignInRefresh` hand-off).
- Update `tests/unit/Refresh.test.mjs` to test `Refresh.releaseInterrupted` (without `widgets` or `saveQueue`) and remove the old `RefreshState.js` load test (migrated to `ShellState.test.mjs`).
- Verify `scripts/gate` and `scripts/panel-look` pass.

## Out of Scope
- Changing refresh backoff durations, 30-second poll interval, or reset-wake timing.
- Changing how `SignIn.js` parses lines or renders the sign-in tab (`024-signin-state-machine-and-view`).
- Unifying offscreen QML sandbox scripts (`027-unify-qml-sandbox-and-retire-last-slicers`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 4).
- Owner's grilling decision (2026-12-21, bulk recommended exit): run sign-in on the originating monitor; show `signin.interrupted` + `Try again` if that monitor unplugs mid-sign-in. Flagged in final summary so the owner may override before building.
