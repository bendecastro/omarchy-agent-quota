# Deepen SignIn.js with session reducer and view projection

Why: Sign-in lifecycle flags and view predicates are split across BarWidget.qml and SettingsPopup.qml, forcing 3 QML regex slices and 2 BarWidget state greps.
Done when: SignIn.js owns stopping/pending races, provider rules (Claude/Muse), and SignIn.view; BarWidget runs effects; SettingsPopup emits one signInAction signal with zero sign-in regex/state-grep tests.
Stage: next
Blocked by: 023-visibility-publish-seam
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Eliminates split sign-in state machines, 3 QML regex slices, and 2 BarWidget stopping/pending greps → deepen SignIn.js with reducer/effects and view(state) instead of adding a new controller file.
Plan review: bc-drain-reviewer, approved (replan-1)
Rounds: 2 blocking reviews, 1 replans
Built by: pi · openai-codex/gpt-6.3-astra:low
Reviewed by: pi · anthropic/claude-opus-5-5:high

## Steps

- [x] Review the state model. Blocked by: none. User stories covered: all state transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing states, events, orderings, and process-race edge cases. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
  Review: changes requested by bc-drain-reviewer 2026-12-22 (round 1: 2 Important, 3 Minor)
  Review: approved by bc-drain-reviewer 2026-12-22 (round 2: all findings resolved)
  Gate: pass no code gate needed at 95493dc 2026-12-22
- [x] Add SignIn.reduce and SignIn.view with state-machine unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `createSession()`, `reduce(session, event) -> { session, effects }`, and `view(state)` (keeping `parseLine` unchanged, moving the Claude paste-link rule beside `printsPage`, gating `showCode`/`showPaste` on `showBrowser`, gating `showReopen` on `stage === 'running' && phase === 'signin' && url !== '' && !checkingCode`, keeping `busy: true` for `running-init` with `url` and letting `checkingCode`/`needsPaste` precede `showDownload`) in `SignIn.js` while keeping `parseLine` and command builders exported; add direct unit tests in `tests/unit/SignIn.test.mjs` covering every cell of the state model (cancel-then-start race, process-still-running on `error` and post-`done` `idle`, `@@omarchy` tagged early return and `@@omarchy key` alias, first URL arriving after device code or in `running-init`/`running-get`/`running-paste`/`running-checking` with `phase` unchanged, `@@omarchy progress` during paste/checking and `openPaste` restoring `phase: 'signin'`, late stdout after cancel/`idle`/`error`, `!processRunning` and `String(code ?? '').trim()` empty `submitCode`, unexpected exit, Claude paste link vs other providers, `showCode`/`showPaste` gating, yielding/busy/actions projection). Done when `node --test tests/unit/SignIn.test.mjs` passes (new assertions watched failing first). Out of scope: QML wiring.
  Review: approved by bc-drain-reviewer 2026-12-22 (standards, round 1)
  Review: changes requested by bc-drain-reviewer 2026-12-22 (spec, round 1: 720-state view check did not pin field formulas)
  Review: approved by bc-drain-reviewer 2026-12-22 (spec, round 2)
  Review: approved by bc-drain-reviewer 2026-12-22 (standards, round 2)
  Gate: pass node --test tests/unit/SignIn.test.mjs tests/unit/SettingsPopup.test.mjs tests/unit/PanelCursor.test.mjs at fd269ce 2026-12-22
- [x] Wire BarWidget effect runner and SettingsPopup signInAction seam. Blocked by: Add SignIn.reduce and SignIn.view with state-machine unit tests. User stories covered: 1, 2, 3, 4, 5. Replace `BarWidget.qml`'s `stoppingSignIn`/`pendingSignIn`/`openSignInPaste`, 6 handlers, and `Component.onDestruction` sign-in teardown (`BarWidget.qml:304-310`) with a thin effect runner over `SignIn.reduce` (dispatching `{ type: 'cancel', processRunning: true }` through the reducer effect runner only when `signInProcess.running` is true, preserving the `BarWidget.qml:305` guard across monitors; handling `finished` by resetting `popupTab = "overview"` on all widgets, calling `Refresh.clearAgent` and `Visibility.clearProvider`, reloading usage, and restarting `postSignInRefreshTimer`); wire `SettingsPopup.qml` to `SignIn.view(signIn)` and one `signInAction(kind, payload)` signal; remove the 3 sign-in QML regex slices (`yielding`, `signInReady`, `signInBusy`) and ONLY the `stoppingSignIn`/`pendingSignIn` grep assertions (`lines 102-103`) from `tests/unit/SettingsPopup.test.mjs` — keeping the live checks on lines 100–101 and 104–108 (especially `resetWakeTimer` and `Refresh.nextResetWakeMs`). Done when `scripts/gate` and `scripts/panel-look` (inspecting `overview-signin-waiting.png` and `overview-signin.png`) pass cleanly. Out of scope: multi-monitor sign-in host change (`026-shell-state-multi-monitor-coordinator`) and Overview card view-model (`025-card-view-model-and-structured-extralines`).
  Review: approved by bc-drain-reviewer 2026-12-22 (spec, round 1)
  Review: approved by bc-drain-reviewer 2026-12-22 (standards, round 1)
  Gate: pass node --test tests/unit/*.test.mjs (174/174) + scripts/qml-test + scripts/panel-look parity 11/11 at 1b26fd0 2026-12-22
  Gate: pass scripts/gate (174/174 unit + qml + privacy + json) + scripts/panel-look (11 PNGs) at f6fdbf6 2026-12-22

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` (with `023-visibility-publish-seam` and `026-shell-state-multi-monitor-coordinator`), `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `025-card-view-model-and-structured-extralines` and `027-unify-qml-sandbox-and-retire-last-slicers`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 2). Correction from plan review: only lines 102–103 (`stoppingSignIn`, `pendingSignIn`) of `tests/unit/SettingsPopup.test.mjs:100-108` are retired by this item; lines 100–101 and 104–108 stay live (`026` updates line 104 for `ShellState`).

## Outcome

Landed locally on `main` (unpushed, local-only single-driver drain `2026-12-22-run2`):
- Step 1 (`fd269ce`): state model approved round 2 after one replan (`95493dc`).
- Step 2 (`1b26fd0`): `SignIn.createSession`, `SignIn.reduce` (10-row precedence, 8 events, 6 effects) and `SignIn.view`, with direct state-machine tests; Spec round 1 asked for exact `view` field formulas in the 720-state check, fixed in round 2.
- Step 3 (`f6fdbf6`): `BarWidget.qml` runs sign-in through one reducer effect runner (teardown cancels only while its own process runs); `SettingsPopup.qml` reads `SignIn.view` and emits one `signInAction`; retired the 3 sign-in regex slices and the `stoppingSignIn`/`pendingSignIn` greps.
- Batch gate (`f6fdbf6`, tree `a203cd2`): `scripts/gate` pass (174/174 unit + `qml` + `privacy` + `json`), `scripts/panel-look` pass (11 PNGs; sign-in PNGs byte-identical to before Step 3).
- Built by: antigravity · gemini (step 2 build) and pi · openai-codex/gpt-6.3-astra:low (step 2 rework, step 3); reviewed by antigravity · gemini (state model, replan, step 2 spec round 1) and pi · anthropic/claude-opus-5-5:high (steps 2-3).
- Deferred post-push: `scripts/bar-look` live bar render check and a live interactive sign-in.
Spent: 26m active, 10.9M tokens, $9.01 (estimated; pi 8 sessions, claude-code 0 sessions, codex 0 sessions; other tools not counted)

## Replan notes

- 2026-12-22 (`request_id: 2026-12-22-arch-023-027`, dispatch `024-replan-1`, input revision `03e630f`, trigger: Step 1 state-model review `verdict: changes_requested` + contract audit):
  1. Important (`requirements.md:50`): untagged URL extraction in `running-init`/`running-get` contradicts baseline `SignIn.parseLine` (`SignIn.js:124-132`, which leaves `phase` unchanged) and blank sign-in body under baseline view predicates.
  2. Important (`requirements.md:54`): overlapping row predicates when `@@omarchy progress` arrives in `running-paste`/`running-checking`; `openPaste` restoring `phase: 'signin'`; `showCode`/`showPaste` gating by `showBrowser` in `view(state)`.
  3. Minor (`requirements.md:51`): document `@@omarchy` early return, `@@omarchy key` alias, untagged `code`/`paste code` in `running-get`, `@@omarchy progress -> running-get` in `running-signin-*`, `running-paste × submitCode` `!processRunning: no-op`.
  4. Minor (`requirements.md:64`, `plan.md:19,26`): update stale `SettingsPopup.test.mjs:192-200` line refs to `:100-108`.
  5. Minor (`requirements.md:49`): mark 4 intentional race-guard deltas from baseline `BarWidget.qml`, simplify `idle × exited` to `No-op`, note `stopping: true` precedence over `processRunning` until `exited`.
  6. Audit catch: include `BarWidget.qml:304-309` (`Component.onDestruction`) dispatching `cancel` through the reducer effect runner in Step 3.
- 2026-12-22 (replan edits applied, `Plan review: pending`; `Replanning:` and `Rounds: 1 blocking reviews, 0 replans` kept intact for driver/plan-check):
  1. Kept `SignIn.parseLine` unchanged (`SignIn.js:124-132`, preserving `tests/unit/SignIn.test.mjs:181-190`): untagged URL extraction sets `url` and emits `openUrl`/`focusBrowser` without changing `phase` in `running-init`/`running-get`; defined `reopenUrl` as executing `openUrl` whenever `url` is set while `showReopen`/`actions` stay gated on `stage === 'running' && phase === 'signin' && url !== '' && !checkingCode`; defined `view(state)` with `busy: stage === 'running' && !showDownload && !showBrowser` so `running-init` with `url` renders the spinner instead of a blank body.
  2. Added mutually exclusive 10-row precedence (`stopping-replace` > `stopping-cancel` > `error` > `idle` > `running-checking` > `running-paste` > `running-get` > `running-signin-ready` > `running-signin-waiting` > `running-init`); specified `@@omarchy progress` in `running-paste`/`running-checking` keeps `needsPaste`/`checkingCode` intact while `view(state)` prioritizes those over `showDownload`; made `openPaste` always set `{ phase: 'signin', needsPaste: true, checkingCode: false }` (matching `BarWidget.qml:220-223`); defined every `view(state)` field explicitly including `showCode`/`showPaste` gated by `showBrowser` (`SettingsPopup.qml:504,520,545`).
  3. Documented `@@omarchy` tagged early return (`SignIn.js:86-113`), `@@omarchy key` alias (`SignIn.js:89`), untagged `code`/`paste code` in `running-get`, `@@omarchy progress` → `running-get` in `running-signin-*`, and unified `submitCode` (`!processRunning` or `String(code ?? '').trim() === ''` → no-op) across all running rows.
  4. Updated `tests/unit/SettingsPopup.test.mjs` line refs from `:192-200` (`:192-193`, `:194-195`, `:196-200`) to `:100-108` (`:100-101`, `:102-103`, `:104-108`) in `requirements.md` and `plan.md`.
  5. Marked the 4 tightened race guards as intentional `[delta]` from baseline `BarWidget.qml` (late stdout in `idle`/`error`, `submitCode` in `idle`/`error`, `openPaste` in `stopping-replace`, omitting duplicate `stopProcess` on `cancel`/repeated `start` while `stopping`), simplified `idle × exited` to `No-op`, and stated `stopping: true` takes precedence over `processRunning` until `exited` arrives.
  6. Added `BarWidget.qml:304-310` (`Component.onDestruction`) dispatching `{ type: 'cancel', processRunning: signInProcess.running }` through the reducer effect runner in `requirements.md` and `plan.md` Step 3.
