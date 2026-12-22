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
  - `BarWidget.qml` keeps only the `Process`, `postSignInRefreshTimer`, and `onSignInAction` dispatcher translating UI actions into `SignIn.reduce` events and executing returned effects, including `Component.onDestruction` (`BarWidget.qml:304-310`) dispatching `{ type: 'cancel', processRunning: true }` through the reducer effect runner only when `signInProcess.running` is true (preserving the `BarWidget.qml:305` guard so destroying a non-owning secondary widget never wipes shared sign-in state on surviving monitors) instead of directly setting `stoppingSignIn`/`pendingSignIn`, signaling `15`, and publishing `SignIn.initial()`.
- **View projection interface in `SignIn.js`:**
  - `view(state)` returns `{ active, busy, ready, yielding, showDownload, showBrowser, showCode, showPaste, showPasteLink, showReopen, showError, actions }`:
    - `active`: `stage !== ''`
    - `ready`: `code !== '' || url !== '' || needsPaste`
    - `showDownload`: `stage === 'running' && phase === 'get' && !checkingCode && !needsPaste`
    - `showBrowser`: `stage === 'running' && (phase === 'signin' || needsPaste) && ready && !checkingCode`
    - `busy`: `stage === 'running' && !showDownload && !showBrowser`
    - `showCode`: `showBrowser && code !== ''` (gated by `showBrowser`, matching `SettingsPopup.qml:504,520`)
    - `showPaste`: `showBrowser && needsPaste` (gated by `showBrowser`, matching `SettingsPopup.qml:504,545`)
    - `showPasteLink`: `showBrowser && phase === 'signin' && provider === 'claude' && !needsPaste` (always matches `actions.includes('paste')`, matching `SettingsPopup.qml:170-171,601`)
    - `showReopen`: `showBrowser && phase === 'signin' && url !== ''` (equivalent to `stage === 'running' && phase === 'signin' && url !== '' && !checkingCode`; always matches `actions.includes('reopen')`, matching `SettingsPopup.qml:177,613`)
    - `yielding`: `showBrowser && phase === 'signin' && (url !== '' || code !== '') && !needsPaste` (equivalent to `stage === 'running' && phase === 'signin' && (url !== '' || code !== '') && !needsPaste && !checkingCode`, matching `SettingsPopup.qml:25-27`)
    - `showError`: `stage === 'error'`
    - `actions`: if `stage === 'running' && phase === 'signin'`, `[...(showPasteLink ? ['paste'] : []), ...(showReopen ? ['reopen'] : [])]`; else if `stage === 'error'`, `['retry']`; else `[]`.
  - **Two intentional `view(state)` deltas from baseline `SettingsPopup.qml`:**
    1. When `stage === 'running' && phase === '' && url !== ''` (and `!checkingCode && !needsPaste`), `busy` is `true` (spinner with `status || "Starting sign-in…"`) instead of baseline's blank sign-in body (`busy: false, showDownload: false, showBrowser: false`). `showReopen` remains `false` (matching `actions: []`), while `reopenUrl` still executes `openUrl` if dispatched.
    2. When `stage === 'running' && phase === 'get'` while `checkingCode` or `needsPaste` is `true` (e.g., a stray `@@omarchy progress` during paste/checking, or `submitCode` during `running-get`), `checkingCode` and `needsPaste` take precedence over `showDownload` so the checking spinner or paste input stays visible rather than being hidden behind the download bar.
  - Move the Claude paste-link rule (`provider === 'claude'`) right beside Muse's `printsPage` rule in `SignIn.js`.
  - `PanelCursor.layout` continues to receive `signInActions: signInView.actions`.
- **Single popup signal:**
  - Replace `SettingsPopup`'s six sign-in signals (`startSignIn`, `cancelSignIn`, `submitSignInCode`, `openSignInPaste`, `reopenSignInUrl`, `clearSignInError`) with `signal signInAction(string kind, var payload)`.
- **Keep existing pure exports and `parseLine` semantics unchanged (settled grilling decision):**
  - Keep `parseLine`, `initial`, `start`, `submitCode`, `exited`, `command`, `printsPage`, `openUrlCommand`, and `focusBrowserCommand` exported so existing parser/command tests in `SignIn.test.mjs` stay intact.
  - `parseLine` stays unchanged: untagged URL extraction (`SignIn.js:124-132`) sets `next.url` and emits `openUrl` (Muse) / `focusBrowser` (others) once without setting `next.phase = 'signin'` (keeping `tests/unit/SignIn.test.mjs:181-190` green). `@@omarchy` tagged lines (`SignIn.js:86-113`) return early so URLs, device codes, and `paste code` text inside tagged payloads are not parsed, and `@@omarchy key` aliases `paste` (`SignIn.js:89`).

### State model

Rows represent `session` phase derived from `session.state`, `session.stopping`, and `session.pending`. To keep rows mutually exclusive, match the **first** predicate that holds (highest precedence first):

1. `stopping-replace`: `stopping === true && pending !== null`
2. `stopping-cancel`: `stopping === true && pending === null`
3. `error`: `!stopping && state.stage === 'error'`
4. `idle`: `!stopping && state.stage === ''`
5. `running-checking`: `!stopping && state.stage === 'running' && state.checkingCode === true`
6. `running-paste`: `!stopping && state.stage === 'running' && !state.checkingCode && state.needsPaste === true`
7. `running-get`: `!stopping && state.stage === 'running' && !state.checkingCode && !state.needsPaste && state.phase === 'get'`
8. `running-signin-ready`: `!stopping && state.stage === 'running' && !state.checkingCode && !state.needsPaste && state.phase === 'signin' && (state.code !== '' || state.url !== '')`
9. `running-signin-waiting`: `!stopping && state.stage === 'running' && !state.checkingCode && !state.needsPaste && state.phase === 'signin'`
10. `running-init`: `!stopping && state.stage === 'running' && !state.checkingCode && !state.needsPaste && state.phase === ''`

Columns represent incoming events. Every cell names the next state and effects.

**Key invariants across the table:**
- **`stopping: true` authority:** In `stopping-cancel` and `stopping-replace`, `stopping: true` takes precedence over `processRunning` until `exited` arrives.
- **`parseLine` rules across running rows:** Tagged lines matching `/^@@omarchy (status|progress|paste|key|done|error) (.*)$/` (`SignIn.js:86-113`) return early so URLs, device codes, and `paste code` text inside tagged payloads are not parsed; `@@omarchy key` aliases `paste` (`SignIn.js:89`). On untagged lines (`SignIn.js:114-132`), all three checks run in sequence (device code regex sets `phase: 'signin', code`; `/paste code/i` sets `phase: 'signin', checkingCode: false, needsPaste: true`; first `https://` URL when `!next.url` sets `url` and emits `openUrl` for Muse or `focusBrowser` for others once **without changing `phase`**). Subsequent URLs are ignored.
- **`submitCode` across running rows:** Normalize via `String(code ?? '').trim()`. If `!processRunning` or trimmed string is empty: no-op. Otherwise: set `needsPaste: false, checkingCode: true` (`running-checking`) and emit `writeStdin { text: trimmed + '\n' }`.
- **`openPaste` across running rows:** Always sets `{ phase: 'signin', needsPaste: true, checkingCode: false }` (matching `BarWidget.qml:220-223`), restoring `phase: 'signin'` if a stray `@@omarchy progress` set `phase: 'get'`.
- **`reopenUrl`:** Executes `openUrl` whenever `state.url` is set regardless of `phase` (matching `BarWidget.qml:225-228`), even though `view(state)` only renders the reopen button when `stage === 'running' && phase === 'signin' && url !== '' && !checkingCode`.
- **Intentional race-guard deltas from baseline `BarWidget.qml` (marked `[delta]`):**
  1. Ignoring late stdout in `idle` and `error` (baseline `BarWidget.qml:194` only checked `if (stoppingSignIn) return`).
  2. Ignoring `submitCode` in `idle` and `error` (baseline `BarWidget.qml:215` only checked `!signInProcess.running || stoppingSignIn || code.trim() === ""`).
  3. Ignoring `openPaste` in `stopping-replace` (baseline `BarWidget.qml:221` only checked `signInState.stage !== "running"`, which stayed `'running'` after `startSignIn` queued a replacement).
  4. Omitting a second `stopProcess` (`signal(15)`) on `cancel` (and on repeated `start`) during `stopping-cancel` / `stopping-replace` (baseline `BarWidget.qml:170-175,186-189` called `signal(15)` again whenever `signInProcess.running`).

| Prior state | `start(p, r, processRunning)` | `cancel(processRunning)` | `stdout line` | `submitCode(code, processRunning)` | `openPaste` | `reopenUrl` | `clearError` | `exited(fallbackError)` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `idle` | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); `stopProcess`. Valid `p` + `!processRunning`: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: no-op | Ignored `[delta]`; no effects | No-op `[delta]` | No-op | No-op | No-op | No-op |
| `running-init` | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); `stopProcess`. Else: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: `idle` | Tagged early return (`progress` → `running-get`, `status` → `running-signin-waiting`/`running-signin-ready`, `paste`/`key` → `running-paste`, `done` → `idle` + `finished`, `error` → `error`). Untagged: `code` → `running-signin-ready`; `paste code` → `running-paste`; first URL sets `url` + emits `openUrl`/`focusBrowser` with `phase` unchanged (stays `running-init` if neither `code` nor `paste code` matched; `view(state)` stays `busy: true`) | `!processRunning` or `String(code ?? '').trim() === ''`: no-op. Else: `running-checking`; `writeStdin` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op (still running) | `error` with `fallbackError` |
| `running-get` | Same as `running-init` | Same as `running-init` | Tagged early return (`progress` updates `progress` clamped 0–1, stays `running-get`; `status` → `running-signin-waiting`/`running-signin-ready`; `paste`/`key` → `running-paste`; `done` → `idle` + `finished`; `error` → `error`). Untagged: `code` → sets `phase: 'signin', code` (`running-signin-ready`); `paste code` → sets `phase: 'signin', checkingCode: false, needsPaste: true` (`running-paste`); first URL sets `url` + emits `openUrl`/`focusBrowser` with `phase` unchanged (stays `running-get` if neither `code` nor `paste code` matched) | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-signin-waiting` | Same as `running-init` | Same as `running-init` | Tagged early return (`progress` → `running-get`; `status` updates `status`, stays `running-signin-waiting`; `paste`/`key` → `running-paste`; `done` → `idle` + `finished`; `error` → `error`). Untagged: `code` / first URL → `running-signin-ready` (first URL emits `openUrl`/`focusBrowser`); `paste code` → `running-paste` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-signin-ready` | Same as `running-init` | Same as `running-init` | Tagged early return (`progress` → `running-get`; `status` updates `status`, stays `running-signin-ready`; `paste`/`key` → `running-paste`; `done` → `idle` + `finished`; `error` → `error`). Untagged: `code` updates `code`; first URL (if `url` was still empty after a device code) sets `url` and emits `openUrl`/`focusBrowser` (second URL ignored); `paste code` → `running-paste` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-paste` | Same as `running-init` | Same as `running-init` | Tagged early return (`done` → `idle` + `finished`; `error` → `error`; `paste`/`key` updates `pasteHint`, sets `phase: 'signin', needsPaste: true, checkingCode: false`; `status` updates `status`, sets `phase: 'signin'`; `progress` sets `phase: 'get'` and clamps `progress` 0–1 while preserving `needsPaste: true`, staying `running-paste` by precedence). Untagged: `code`, `paste code`, first URL (`openUrl`/`focusBrowser`) apply while preserving `needsPaste: true` | Same as `running-init` | Sets `phase: 'signin', needsPaste: true, checkingCode: false` (stays `running-paste`; restores `phase: 'signin'` if `progress` moved it to `'get'`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `running-checking` | Same as `running-init` | Same as `running-init` | Tagged early return (`done` → `idle` + `finished`; `error` → `error`; `paste`/`key` → `running-paste` with `checkingCode: false`; `status` updates `status`, sets `phase: 'signin'`; `progress` sets `phase: 'get'` and clamps `progress` 0–1 while preserving `checkingCode: true`, staying `running-checking` by precedence). Untagged: `paste code` → `running-paste` (`checkingCode: false`); `code` and first URL (`openUrl`/`focusBrowser`) apply while preserving `checkingCode: true` | Same as `running-init` | `running-paste` (`phase: 'signin'`, `needsPaste: true`, `checkingCode: false`) | `openUrl` if `url` set; else no-op | No-op | `error` with `fallbackError` |
| `stopping-cancel` | Invalid `p`: stay `stopping-cancel`. Valid `p`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); no second `stopProcess` `[delta]` | Stays `stopping-cancel`, `pending: null`; no second `stopProcess` `[delta]` | Ignored (late stdout dropped); no effects | Ignored; no `writeStdin` | Ignored (not running) | No-op | No-op | `idle` (`stopping: false`, `pending: null`); no error |
| `stopping-replace` | Invalid `p`: keep existing. Valid `p`: update `pending` to new `{ cmd }` and `state` to new `start(p, r)`; no extra `stopProcess` `[delta]` | `stopping-cancel` (`pending: null`, `state: initial()`); no second `stopProcess` `[delta]` | Ignored (late stdout dropped); no effects | Ignored; no `writeStdin` | Ignored `[delta]` | No-op | No-op | `running-init` (`stopping: false`, `pending: null`); effect `startProcess { cmd }` |
| `error` | Invalid `p`: no-op. Valid `p` + `processRunning`: `stopping-replace` (`pending: { cmd }`, `state: start(p, r)`); `stopProcess`. Valid `p` + `!processRunning`: `running-init`; `startProcess` | If `processRunning`: `stopping-cancel`, `state: initial()`; `stopProcess`. Else: `idle` | Ignored `[delta]`; no effects | No-op `[delta]` | No-op | `openUrl` if `url` set; else no-op | `idle` | No-op (stays `error`) |

Note: `finished` triggers resetting `popupTab = "overview"` on all widgets, calling `Refresh.clearAgent` and `Visibility.clearProvider` (from `023-visibility-publish-seam`), reloading usage, and scheduling `postSignInRefreshTimer` in `BarWidget.qml` (multi-monitor ownership handled by `026-shell-state-multi-monitor-coordinator`).

## Testing Decisions
- Direct unit tests in `tests/unit/SignIn.test.mjs` covering every row/column of the state model above, including cancel-then-restart races, double-restart while stopping, `start`/`cancel` with `processRunning: true` in `error` and post-`done` `idle`, `@@omarchy` tagged early return and `@@omarchy key` alias, first URL arriving after a device code and in `running-init`/`running-get`/`running-paste`/`running-checking` (leaving `phase` unchanged), `@@omarchy progress` during `running-paste`/`running-checking` plus `openPaste` restoring `phase: 'signin'`, late stdout ignored while stopping/`idle`/`error`, `!processRunning` and empty/non-string `submitCode` ignored, `Component.onDestruction` cancel transition semantics, Claude `showPasteLink` vs non-Claude, `showCode`/`showPaste` gated by `showBrowser`, `showReopen` gating, `yielding` truth table, `busy` truth table (including `running-init` with `url` and `running-checking` with `phase: 'get'`), and `actions` ordering.
- Remove the 3 QML regex slices (`yielding`, `signInReady`, `signInBusy`) and ONLY the `stoppingSignIn`/`pendingSignIn` grep assertions (`lines 102-103`) from `tests/unit/SettingsPopup.test.mjs`; keep lines 100–101 (`openUrlCommand`/`focusBrowserCommand`) and lines 104–108 (`RefreshState.publishSignIn`, `Refresh.clearAgent`, `postSignInRefreshTimer`, `resetWakeTimer`, `Refresh.nextResetWakeMs`).
- Verify `scripts/panel-look` renders `overview-signin-waiting.png` and `overview-signin.png` identically, and `scripts/qml-test` passes keyboard navigation.
- Watch new `SignIn.test.mjs` assertions fail before implementing.

## Out of Scope
- Changing which monitor owns `signInProcess` or unplug error recovery (handled by `026-shell-state-multi-monitor-coordinator`).
- Changes to `omarchy-agent-account-add` invocation syntax, browser focus shell script, or `SIGINT`/`SIGTERM` process-group killing.
- Overview card presentation (`025-card-view-model-and-structured-extralines`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 2).
- Owner's grilling decision (2026-12-21): keep `parseLine` and command builders exported alongside the reducer and `view(state)`.
