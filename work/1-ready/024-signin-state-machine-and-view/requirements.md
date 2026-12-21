# Requirements: SignIn session reducer and view projection

## Problem Statement
In-panel sign-in logic is split across three modules with two parallel state machines and leaked internal fields. The bar widget tracks `stoppingSignIn` and `pendingSignIn` separately and directly mutates sign-in state inside `openSignInPaste`. The popup inspects nine raw internal fields to compute `yielding`, `inSignIn`, `signInReady`, `signInBusy`, `pasteLinkShown`, and `signInActions`, keeps the Claude paste-link rule separate from Muse's browser-opening rule, and forwards six separate sign-in signals to six bar widget handlers. Because transitions and view predicates live in QML, unit tests regex-slice three popup bindings and grep `BarWidget.qml` for `stoppingSignIn` / `pendingSignIn` rather than testing race behaviour.

## Solution
Deepen `SignIn.js` into the single owner of the sign-in session state machine and view projection. A pure reducer (`createSession` / `reduce`) handles every lifecycle event—including cancel-then-restart races, process-still-running transitions on `error` and post-`done` `idle`, and late stdout—and returns declarative effects for the bar widget to execute. A pure `view(state)` function computes every UI visibility/yielding/actions flag (including Provider quirks), and the popup sends one `signInAction(kind, payload)` signal.

## User Stories
1. As an owner cancelling or restarting sign-in quickly, I want the old process stopped cleanly and any queued replacement started only after exit, with late stdout ignored, so two sign-in processes never overlap or corrupt the screen.
2. As an owner signing in to Claude or Muse, I want Provider-specific quirks (Muse opening the printed URL; Claude showing the `Paste a code` link) kept in one module so they stay consistent and easy to audit.
3. As an owner signing in through a browser, I want the panel to yield focus only once the URL or device code arrives (and not while downloading, checking a code, or entering a pasted code) so clicking the browser keeps the code visible.
4. As a maintainer, I want one `signInAction(kind, payload)` seam between the popup and bar widget and a thin effect runner in the bar widget so adding or changing a sign-in step touches one module.
5. As a maintainer, I want direct state-machine tests in `SignIn.test.mjs` replacing the 3 regex-sliced QML bindings (`yielding`, `signInReady`, `signInBusy`) and the `stoppingSignIn`/`pendingSignIn` grep assertions in `SettingsPopup.test.mjs` (without removing unrelated `resetWakeTimer` checks).

## Implementation Decisions
- **Session reducer interface in `SignIn.js`:**
  - `createSession()` returns `{ state: initial(), stopping: false, pending: null }`.
  - `reduce(session, event)` returns `{ session, effects }` with no side effects.
  - Events:
    - `{ type: 'start', provider, reauth, processRunning }`
    - `{ type: 'cancel', processRunning }`
    - `{ type: 'line', text }`
    - `{ type: 'submitCode', code, processRunning }`
    - `{ type: 'openPaste' }`
    - `{ type: 'reopenUrl' }`
    - `{ type: 'clearError' }`
    - `{ type: 'exited', fallbackError }`
  - Effects (array of small descriptors executed in order by `BarWidget.qml`): `startProcess { cmd }`, `stopProcess`, `writeStdin { text }`, `openUrl { url, cmd }`, `focusBrowser { cmd }`, `finished { provider }`.
  - `BarWidget.qml` keeps only the `Process`, `postSignInRefreshTimer`, and `onSignInAction` dispatcher translating UI actions into `SignIn.reduce` events and executing returned effects.
- **View projection interface in `SignIn.js`:**
  - `view(state)` returns `{ active, busy, ready, yielding, showDownload, showBrowser, showCode, showPaste, showPasteLink, showReopen, showError, actions }`.
  - `showReopen` explicitly checks `stage === 'running' && phase === 'signin' && url !== '' && !checkingCode` so it always matches `actions.includes('reopen')`.
  - Move the Claude paste-link rule (`provider === 'claude'`) right beside Muse's `printsPage` rule in `SignIn.js`.
  - `PanelCursor.layout` continues to receive `signInActions: signInView.actions`.
- **Single popup signal:**
  - Replace `SettingsPopup`'s six sign-in signals (`startSignIn`, `cancelSignIn`, `submitSignInCode`, `openSignInPaste`, `reopenSignInUrl`, `clearSignInError`) with `signal signInAction(string kind, var payload)`.
- **Keep existing pure exports (settled grilling decision):**
  - Keep `parseLine`, `initial`, `start`, `submitCode`, `exited`, `command`, `printsPage`, `openUrlCommand`, and `focusBrowserCommand` exported so existing parser/command tests in `SignIn.test.mjs` stay intact.

### State model

Rows represent `session` phase (derived from `session.state`, `session.stopping`, and `session.pending`). Columns represent incoming events. Every cell names the next state and effects.

Note on URL extraction across all running phases: `SignIn.parseLine` extracts the first `https://` URL whenever `!next.url`, regardless of `phase`, emitting `openUrl` (Muse) or `focusBrowser` (all other providers) once—even if a device code arrived earlier and already moved the session to `running-signin-ready`. Subsequent URLs are ignored.

| Prior state | `start(p, r, processRunning)` | `cancel(processRunning)` | `stdout line` | `submitCode(code, processRunning)` | `openPaste` | `reopenUrl` | `clearError` | `exited(fallbackError)` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `idle` (`stage: ''`, `!stopping`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); `stopProcess`. Valid `p` + `!processRunning`: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: no-op | Ignored; no effects | No-op | No-op | No-op | No-op | If `stopping: false`, no-op |
| `running-init` (`stage: 'running'`, `phase: ''`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`); `stopProcess`. Else: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: `idle` | `parseLine` applies (`progress` → `running-get`, `status`/code/url → waiting/ready, first URL → `openUrl`/`focusBrowser`, `paste` → `running-paste`, `done` → `idle` + `finished`, `error` → `error`) | Trimmed non-empty while `processRunning`: `running-checking`; `writeStdin`. Else no-op | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op (still running) | `error` with `fallbackError` |
| `running-get` (`phase: 'get'`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace`; `stopProcess`. Else: `running-init`; `startProcess` | Same as `running-init` | Progress updates `progress` clamped 0–1; first URL emits `openUrl`/`focusBrowser`; other tags transition as in `running-init` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-signin-waiting` (`phase: 'signin'`, `!ready`, `!checkingCode`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace`; `stopProcess`. Else: `running-init`; `startProcess` | Same as `running-init` | `code`/`url` → `running-signin-ready` (first URL emits `openUrl` for Muse or `focusBrowser` for others); `paste` → `running-paste`; `done` → `idle` + `finished`; `error` → `error` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-signin-ready` (`phase: 'signin'`, `code` or `url`, `!needsPaste`, `!checkingCode`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace`; `stopProcess`. Else: `running-init`; `startProcess` | Same as `running-init` | First URL (if `url` was still empty after a device code) sets `url` and emits `openUrl`/`focusBrowser`; second URL ignored; new code updates `code`; `paste` → `running-paste`; `done` → `idle` + `finished`; `error` → `error` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-paste` (`needsPaste: true`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace`; `stopProcess`. Else: `running-init`; `startProcess` | Same as `running-init` | First URL emits `openUrl`/`focusBrowser`; `done` → `idle` + `finished`; `error` → `error`; `status`/`code`/`progress`/updated `paste` apply while preserving `needsPaste: true` | Trimmed non-empty while `processRunning`: `running-checking`; `writeStdin`. Empty: no-op | Stays `running-paste` | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-checking` (`checkingCode: true`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace`; `stopProcess`. Else: `running-init`; `startProcess` | Same as `running-init` | `paste`/retry prompt → `running-paste` (`checkingCode: false`); `done` → `idle` + `finished`; `error` → `error`; other lines (`url`, `code`, `status`, `progress`) apply while keeping `checkingCode: true` (first URL emits `openUrl`/`focusBrowser`) | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `stopping-cancel` (`stopping: true`, `pending: null`) | Invalid `p`: stay `stopping-cancel`. Valid `p`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); no second `stopProcess` | Stays `stopping-cancel`, `pending: null` | Ignored (late stdout dropped); no effects | Ignored; no `writeStdin` | Ignored (not running) | No-op | No-op | `idle` (`stopping: false`, `pending: null`); no error |
| `stopping-replace` (`stopping: true`, `pending: { cmd }`) | Invalid `p`: keep existing. Valid `p`: update `pending` to new `{ cmd }` and `state` to new `start(p, r)`; no extra `stopProcess` | `stopping-cancel` (`pending: null`, `state: initial()`) | Ignored (late stdout dropped); no effects | Ignored; no `writeStdin` | Ignored | No-op | No-op | `running-init` (`stopping: false`, `pending: null`); effect `startProcess { cmd }` |
| `error` (`stage: 'error'`, `!stopping`) | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); `stopProcess`. Valid `p` + `!processRunning`: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: `idle` | Ignored; no effects | No-op | No-op | `openUrl` if `url` set; else no-op | `idle` | No-op (stays `error`) |

Note: `finished` triggers resetting `popupTab = "overview"` on all widgets, calling `Refresh.clearAgent` and `Visibility.clearProvider` (from `023-visibility-publish-seam`), reloading usage, and scheduling `postSignInRefreshTimer` in `BarWidget.qml` (multi-monitor ownership handled by `026-shell-state-multi-monitor-coordinator`).

## Testing Decisions
- Direct unit tests in `tests/unit/SignIn.test.mjs` covering every row/column of the state model above, including cancel-then-restart races, double-restart while stopping, `start`/`cancel` with `processRunning: true` in `error` and post-`done` `idle`, first URL arriving after a device code and in `running-get`/`running-paste`/`running-checking`, late stdout ignored while stopping, empty `submitCode` ignored, Claude `showPasteLink` vs non-Claude, `showReopen` gating, `yielding` truth table, `busy` truth table, and `actions` ordering.
- Remove the 3 QML regex slices (`yielding`, `signInReady`, `signInBusy`) and ONLY the `stoppingSignIn`/`pendingSignIn` grep assertions (`lines 194-195`) from `tests/unit/SettingsPopup.test.mjs`; keep lines 192–193 (`openUrlCommand`/`focusBrowserCommand`) and lines 196–200 (`RefreshState.publishSignIn`, `Refresh.clearAgent`, `postSignInRefreshTimer`, `resetWakeTimer`, `Refresh.nextResetWakeMs`).
- Verify `scripts/panel-look` renders `overview-signin-waiting.png` and `overview-signin.png` identically, and `scripts/qml-test` passes keyboard navigation.
- Watch new `SignIn.test.mjs` assertions fail before implementing.

## Out of Scope
- Changing which monitor owns `signInProcess` or unplug error recovery (handled by `026-shell-state-multi-monitor-coordinator`).
- Changes to `omarchy-agent-account-add` invocation syntax, browser focus shell script, or `SIGINT`/`SIGTERM` process-group killing.
- Overview card presentation (`025-card-view-model-and-structured-extralines`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 2).
- Owner's grilling decision (2026-12-21): keep `parseLine` and command builders exported alongside the reducer and `view(state)`.
