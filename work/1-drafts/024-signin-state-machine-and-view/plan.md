# Deepen SignIn.js with session reducer and view projection

Why: Sign-in lifecycle flags and view predicates are split across BarWidget.qml and SettingsPopup.qml, forcing 3 QML regex slices and 9 identifier-grep tests.
Done when: SignIn.js owns stopping/pending races, provider rules (Claude/Muse), and SignIn.view; BarWidget runs effects; SettingsPopup emits one signInAction signal with zero sign-in regex/grep tests.
Stage: next
Blocked by: 023-visibility-publish-seam
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Eliminates split sign-in state machines, 3 QML regex slices, and 9 BarWidget grep checks → deepen SignIn.js with reducer/effects and view(state) instead of adding a new controller file.
Plan review: pending

## Steps

- [ ] Review the state model. Blocked by: none. User stories covered: all state transitions in requirements.md § State model. An independent reviewer (fresh agent, not the planner) checks the state model table in `requirements.md` for missing states, events, orderings, and process-race edge cases. Done when the reviewer approves the table with no unresolved cells. Out of scope: code or test edits.
- [ ] Add SignIn.reduce and SignIn.view with state-machine unit tests. Blocked by: Review the state model. User stories covered: 1, 2, 3, 4. Implement `createSession()`, `reduce(session, event) -> { session, effects }`, and `view(state)` (moving the Claude paste-link rule beside `printsPage`) in `SignIn.js` while keeping `parseLine` and command builders exported; add direct unit tests in `tests/unit/SignIn.test.mjs` covering every cell of the state model (cancel-then-start race, late stdout after cancel, unexpected exit, Claude paste link vs other providers, yielding/busy/actions projection). Done when `node --test tests/unit/SignIn.test.mjs` passes (new assertions watched failing first). Out of scope: QML wiring.
- [ ] Wire BarWidget effect runner and SettingsPopup signInAction seam. Blocked by: Add SignIn.reduce and SignIn.view with state-machine unit tests. User stories covered: 1, 2, 3, 4, 5. Replace `BarWidget.qml`'s `stoppingSignIn`/`pendingSignIn`/`openSignInPaste` and 6 handlers with a thin effect runner over `SignIn.reduce`; wire `SettingsPopup.qml` to `SignIn.view(signIn)` and one `signInAction(kind, payload)` signal; remove the 3 sign-in QML regex slices and 9 `BarWidget.qml` identifier-grep assertions from `tests/unit/SettingsPopup.test.mjs`. Done when `scripts/gate` and `scripts/panel-look` (inspecting `overview-signin-waiting.png` and `overview-signin.png`) pass cleanly. Out of scope: multi-monitor sign-in host change (`026-shell-state-multi-monitor-coordinator`) and Overview card view-model (`025-card-view-model-and-structured-extralines`).

## Schedule: no slow steps

## Notes

- Shared files: `BarWidget.qml` (with `023-visibility-publish-seam` and `026-shell-state-multi-monitor-coordinator`), `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `025-card-view-model-and-structured-extralines` and `027-unify-qml-sandbox-and-retire-last-slicers`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 2).

## Outcome

Pending.
