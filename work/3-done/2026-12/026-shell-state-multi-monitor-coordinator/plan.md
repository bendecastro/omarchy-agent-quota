# Consolidate multi-monitor host ownership behind ShellState.js

Why: RefreshState.js holds 5 open globals; BarWidget duplicates poll/reset timers per monitor, mixes saveQueue into Refresh.js, and drops sign-in on unplug.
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
Plan review: bc-drain-reviewer, approved (replan-1, round 2)
State model: requirements.md § State model (two tables: topology/timers and sign-in ownership; revised in replan 1, peer freshness rows T8-T9 added in its correction)
Rounds: 4 blocking reviews, 1 replans
Built by: pi · openai-codex/gpt-6.3-astra:low
Reviewed by: pi · anthropic/claude-opus-5-5:high

## Steps

- [x] Review the state model. Blocked by: none. User stories covered: all. An independent reviewer (fresh agent, not the planner) checks both tables in `requirements.md` § State model and invariants I1-I5 against the current code (`SignIn.js` reducer, `BarWidget.qml`, `SettingsPopup.qml`, `Refresh.js`, `Visibility.js`). The reviewer looks for missing topology, timer, wake-grace, refresh-lock, save-queue, `postSignInRefresh` and sign-in ownership (`owner`/`launcher`) pairings, and for cells the routing rules in § Sign-in cannot produce. Done when the reviewer approves the tables with no unresolved cells. Out of scope: code or test edits.
  Review: changes requested by bc-drain-reviewer 2026-12-22 (round 1: 3 Important, 1 Minor)
  Review: approved by bc-drain-reviewer 2026-12-22 (round 2: all 4 findings resolved)
  Gate: pass no code gate needed at 4de27f9 2026-12-22
- [x] Create the ShellState.js coordinator with unit tests (not yet wired). Blocked by: Review the state model. User stories covered: 1, 2, 3, 4, 5.
  - Add `ShellState.js` (`.pragma library`, `.import` of `SignIn.js` and `Refresh.js`) implementing § Implementation Decisions:
    - the functions and widget port; registration, host election and `becomeHost()` promotion; `tick(now)` propagating `noteTick` to every widget, then `rereadUsage()` to every non-host widget;
    - `detach(widget, now, { started, interruptedError })` in the stated order, with refresh release via `Refresh.release(…, {}, now)` plus `publishRefresh()`, save-queue copy-then-clear-then-flush, and `postSignInRefresh` transfer with the same `at`;
    - the one authoritative sign-in session with `owner`/`launcher`, `dispatchSignIn(from, kind, payload)` with the effect routing table, the owner-identity guard on `line`/`exited`, owner-unplug resolution per 024 phase, and the interrupted mark that ignores `clearError`.
  - Add `tests/unit/ShellState.test.mjs` (fresh vm context per test, directives stripped, `SignIn`/`Refresh` loaded from source, fake widgets recording ordered calls). It walks every cell of both tables, invariants I1-I5, the three-monitor cases, missing and late callbacks, and the assertions migrated from `Refresh.test.mjs:121-164`.
  - Leave `Refresh.js`, `RefreshState.js`, `BarWidget.qml` and existing tests unchanged, so the tree stays fully functional with `ShellState.js` unused.

  Done when the targeted `node --test tests/unit/ShellState.test.mjs` passes and the existing `Refresh`/`SignIn` unit tests still pass. Builders run targeted tests only; new assertions are written and watched failing before the implementation. Out of scope: `BarWidget.qml` wiring, removing `Refresh.detach`, any `SignIn.js` change.
  Review: approved by bc-drain-reviewer 2026-12-22 (standards, round 1)
  Review: changes requested by bc-drain-reviewer 2026-12-22 (spec, round 1: S8/S9 interrupted mark unpinned)
  Review: approved by bc-drain-reviewer 2026-12-22 (spec, round 2)
  Gate: pass node --test tests/unit/ShellState.test.mjs tests/unit/Refresh.test.mjs tests/unit/SignIn.test.mjs tests/unit/SettingsPopup.test.mjs at 34a9f52 2026-12-22
- [x] Wire BarWidget.qml to ShellState.js and retire RefreshState.js and Refresh.detach. Blocked by: Create the ShellState.js coordinator with unit tests (not yet wired). User stories covered: 1, 2, 3, 4, 5.
  - `BarWidget.qml`:
    - Import `ShellState.js` instead of `RefreshState.js` and implement the widget port.
    - Poll `Timer` gets an id and `running: false`, started by `becomeHost()`; its handler calls `ShellState.tick(now)` and then `refreshUsage(false, "")`; `noteTick` carries today's `:489-491` update; `rereadUsage()` is `reader.reloadUsage(preferences.providers, "")` only (no claim, no publish).
    - Guard `scheduleResetWake()` with `ShellState.isHost(root)`.
    - Settings: `changeSetting` callers route through `ShellState.host()?.changeSetting`; `syncFromSettings` and the broadcast loops use `host()`/`widgets()`; the `saveProcess` stop handler returns early unless `isHost(root)`.
    - Sign-in: replace `signInSession`, `dispatchSignIn` and `signInHost()` with a visible-only `signInState` plus `ShellState.dispatchSignIn(root, …)` from the popup, stdout and `onExited` (`onExited` passes `fallbackError` and `interruptedError`). The `finished` block moves to `signInFinished(provider)` on the host; `schedulePostSignInRefresh` sets the host's `postSignInRefresh` and restarts its timer.
    - `Component.onCompleted` calls `register(root)`. `Component.onDestruction` calls only `ShellState.detach(root, Date.now(), { started: refreshProcess.command, interruptedError })`, with no `cancel` dispatch.
  - Remove `Refresh.detach` from `Refresh.js` and its tests and `RefreshState.js` load from `tests/unit/Refresh.test.mjs:121-164`, now covered by `ShellState.test.mjs`.
  - Delete `RefreshState.js`.
  - Add `signin.interrupted` to `i18n/en.json`.
  - Retarget all four assertions at `tests/unit/SettingsPopup.test.mjs:69-72` (`"openUrl"`, `"focusBrowser"`, `Util.execArgv(effect.cmd)`, `RefreshState.publishSignIn(`) to the `ShellState` wiring lint in § Testing Decisions.
  - Update `docs/design/controls.md:60` and, in `.bc-agent/conventions/file-layout.md`, the `Refresh.js` row (`:26`, drop "monitor removal hand-offs") and the `RefreshState.js` row (`:27`, becomes `ShellState.js`).

  Done when:
  - Targeted unit tests pass: `ShellState`, `Refresh`, `SettingsPopup`, `SignIn`, `Lifecycle`, `Visibility`.
  - `rg -n "RefreshState|signInHost|Refresh\.detach" --glob '!work/**' --glob '!docs/research/**' .` finds nothing.
  - The driver's `scripts/gate` and `scripts/panel-look` pass on the integrated tree.

  `scripts/bar-look` (real bar load, including `.import` in a library script) and a real multi-monitor unplug during sign-in, including the departed process group's exit, are deferred to live verification after an authorized push and recorded in `## Outcome`. Out of scope: QML sandbox staging, `SignIn.js` changes, poll/backoff/reset timings, cancelling a pending post-sign-in refresh on a new start.
  Review: approved by bc-drain-reviewer 2026-12-22 (standards, round 1)
  Review: changes requested by bc-drain-reviewer 2026-12-22 (spec, round 1: becomeHost poll start, noteTick grace and interruptedError wiring unpinned)
  Review: approved by bc-drain-reviewer 2026-12-22 (spec, round 2)
  Gate: pass node --test tests/unit/*.test.mjs (196/196) and scripts/qml-test at 0d62202 2026-12-22

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` (with `023-visibility-publish-seam` and `024-signin-state-machine-and-view`), `tests/unit/SettingsPopup.test.mjs` (with `023`, `024`, `025`, `027`), and `docs/design/controls.md` (with `025`).
- Verified earlier: `RefreshState.js` is not listed in `scripts/qml-test`, `scripts/panel-look`, or `scripts/hover-look` (only `BarWidget.qml` imports it).
- `scripts/bar-look` live check applies after push to confirm no QML errors after replacing `RefreshState.js` with `ShellState.js`.
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 4).

## Outcome

Landed locally on `main` (unpushed, local-only single-driver drain `2026-12-22-run3`):
- Replan 1 (`4de27f9`): one coordinator-held `SignIn` session with `owner`/`launcher` routing, 9-row sign-in table, host-tick peer re-read (`rereadUsage`) so stale thresholds and countdowns stay fresh on every monitor; plan check approved round 2 after a peer-freshness correction.
- Step 1 (`34a9f52`): state model approved round 2.
- Step 2 (`0d62202`): `ShellState.js` (`.pragma library`, `.import`s `SignIn.js`/`Refresh.js`) and `tests/unit/ShellState.test.mjs`; Spec round 1 asked to pin the S8/S9 interrupted mark, fixed in round 2. The Standards reviewer loaded the module under the local Qt 6 offscreen, so the `.import` fallback was not needed.
- Step 3 (`9a4df26`): `BarWidget.qml` implements the widget port (host-only poll timer and reset wake, `noteTick`/`rereadUsage`, routed settings and save stop guard, visible-only sign-in state, detach-only teardown); `RefreshState.js` and `Refresh.detach` removed; `signin.interrupted` added; Spec round 1 asked to pin poll start, wake grace and `interruptedError` wiring, fixed in round 2.
- Batch gate (`9a4df26`): `scripts/gate` pass (196/196 unit + `qml` + `privacy` + `json`), `scripts/panel-look` pass (11 PNGs; Step 3 build compared 10/11 byte-identical, `overview-signin-waiting.png` differs only in the spinner, which varies between renders).
- Known leftover: `requirements.md` Problem Statement still says the old setup "multiplies blocking file reads"; peers now re-read at baseline rate (plan-check round 2 note).
- Deferred post-push: `scripts/bar-look` real bar load, a live interactive sign-in, and a real multi-monitor unplug during sign-in including the departed process group's exit.
Spent: 1h 47m active, 25.5M tokens, $21.57 (estimated; pi 18 sessions, claude-code 0 sessions, codex 0 sessions; other tools not counted)

## Replan notes

- 2026-12-22 (`request_id: 2026-12-22-arch-023-027`, dispatch `026-replan-1`, input revision `cf76615`). Trigger: Step 1 state-model review `verdict: changes_requested` (3 Important, 1 Minor; `review-packet/026/state-model/verdict.json`) plus contract audit `audits/026-shell-state-multi-monitor-coordinator.md` (stale items 1-8). Root cause: the plan predates the landed `024-signin-state-machine-and-view` reducer (`SignIn.createSession/reduce`, `BarWidget.dispatchSignIn`/`signInSession`/`signInHost()`). Owner decisions kept: originating-monitor sign-in, `signin.interrupted` + `Try again` on owner unplug with no pending replacement, one `.pragma library` coordinator replacing `RefreshState.js`, `Refresh.js` without widgets/saveQueue, host-only poll and reset wake, out-of-scope list. Findings → resolution:
  1. Important (review 1 / audit 1): two stores (`pendingStart` vs reducer `pending`) and no rule for which session holds `stopping`/`pending` or how `startProcess` reaches `pendingOwner`; teardown `cancel` published Overview; "M2 receives stopping/pending" was undeliverable. Resolution:
     - One reducer session in `ShellState.js` with `owner`/`launcher` metadata; widgets keep only the visible state.
     - Effect routing table: `startProcess` → live launcher, else interrupted; `stopProcess`/`writeStdin` → owner; browser commands → caller; `finished` → host.
     - Owner unplug synthesizes `exited` through the reducer instead of dispatching `cancel`.
     - No `pendingStart`, no second stop machine. `M2` gets the visible state only.
  2. Important (review 2 / audit 2): missing rows for exited and error states and the `processOwner` lifecycle; ownerless error actions were no-ops, a regression from baseline `signInHost()`; Try again could wait forever on an ownerless `M0`. Resolution: the sign-in table now has rows `S1`-`S9`, covering stopping-cancel, error and idle with the process still running, completion before exit, ordinary and interrupted ownerless errors, and same-monitor pending replacement. The owner is set only on a routed launch and cleared on exit or unplug. Events use `processRunning` from the live owner, so cancel/clearError/Try again from any survivor reduce normally and Try again launches at once with no owner.
  3. Audit 3 (`SettingsPopup.qml:231-237` clears errors on open): the interrupted mark makes `clearError` a no-op until Back, Escape or Try again. Ordinary errors are unchanged. Agent decision recorded in requirements § Further Notes.
  4. Audit 4 / review adjacent (async SIGTERM to a destroyed Process): states the enforceable guarantee (single owner; owner-only callbacks; ownership revoked before SIGTERM; immediate launch for a live launcher without waiting on a destroyed callback). It does not claim OS-level non-overlap during the TERM window, the same as baseline. Process-group exit after a real unplug is deferred to live verification.
  5. Important (review 3 / audit 5): host-only poll vs per-widget `lastTick`/`graceUntil`. Resolution: grace is propagated. The host tick calls every widget's `noteTick(now)` (existing `Refresh.wakeUntil` update) before its single `refreshUsage`. Peers get the resume grace with no file reads; a promoted host's `lastTick` is at most 30 s old, so there is no false grace. Rows `T2` and `T7` cover this.
  6. Minor (review 4 / audit 8) stale refs and sequencing:
     - `SettingsPopup.test.mjs:72` (not `:196`).
     - `RefreshState.js` has five globals (header `Why:` corrected).
     - `signInHost()` and the `:467` route are retired explicitly.
     - `Refresh.detach` and its tests are removed in the wiring step, together with the sole caller `BarWidget.qml:270`; Step 2 leaves `Refresh.js` untouched, so no step leaves a broken production caller.
     - The unrequested "clears stale postSignInRefresh on new start" cell is dropped and listed out of scope (baseline overwrites on the next `finished` only).
  7. Audit 6-7 (builder details) folded into the contract:
     - An owner-identity check in the coordinator replaces a new `ownsSignIn` flag and guards stdout and exit.
     - The destruction `cancel` dispatch is removed.
     - The `saveProcess` stop handler returns early unless the widget is host, so a late stop cannot slice or sync.
     - `file-layout.md:27` is added to the docs updates.
  Steps: Step 1 text updated (still unticked, round-1 `Review:` line kept). Step 2 now builds an unwired `ShellState.js` plus tests only. Step 3 does the wiring, the `Refresh.detach`/`RefreshState.js` retirement and all reference updates. Size stays at two build steps after the review. `Replanning:` and `Rounds:` are left for the driver.
  - 2026-12-22 correction (dispatch `026-replan-1-correction-1`, plan-check round 1 `review-packet/026/replan-1/plan-check-verdict.json`; replan count unchanged). Findings → resolution:
    1. Important: host-only poll dropped the peers' 30-s re-evaluation of time-dependent state. Evidence: `Usage` computes `stale`, `resetsInMs` and `updateAge` when the file is read (`RecordsReader.qml:31` passes `Date.now()` to `Usage.snapshotFromText`; `Usage.js:134-135,155`), and the `providerSnapshots` binding uses those precomputed snapshots (`BarWidget.qml:41-52`). A binding clock alone would leave them frozen. The FileView inode-watch claim (`BarWidget.qml:498-499`) cannot be checked locally, so the safe option was chosen: `tick` calls a new port method `rereadUsage()` (reload only, no claim) on every non-host widget after `noteTick`. Peers keep baseline's re-read rate; host-only polling still removes duplicate poll timers, claims and reset wakes. User story 1 is reworded to match. Rows `T1`/`T2`/`T7` updated, rows `T8` (steady-state threshold crossing) and `T9` (backoff) added, and `ShellState.test.mjs` expectations added for both.
    2. Minor: Step 3 and requirements now name all four `SettingsPopup.test.mjs:69-72` assertions (`"openUrl"`, `"focusBrowser"`, `Util.execArgv(effect.cmd)`, `RefreshState.publishSignIn(`) and how each is retargeted.
    3. Minor: the `Refresh.js` row at `.bc-agent/conventions/file-layout.md:26` is now updated alongside `:27`.
