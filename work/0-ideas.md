# Ideas

Undecided ideas and observations, one line each, newest at the bottom. An idea that
someone decides to do becomes a numbered work item in `1-drafts/`; delete its line here.

Last reviewed: 2026-12-15 (4 ideas)

- When the GitHub remote exists, add a repo-specific allow rule to `~/.config/agent-concepts/publish.yaml` (owner pushes that change).
- Before publishing: check asset licences for provider logos, and meet the Omarchy plugin library's requirements.
- When omacom/omarchy#18567 (Claude banked resets in usage records) ships in an Omarchy release, confirm Claude's resets still appear (the owner's machine runs the PR's collector patched in locally since 2026-12-22) and that the 30-day reset lifetime the plugin assumes holds for every kind.
- Learn the session-to-week exchange rate (weekly points one full 5-hour window costs) from how both windows move, so a nudge can tell whether the remaining windows could still spend the week (audit 2026-12-20; only if the half-day rule proves noisy).
- No check opens the hover card on the live bar: `scripts/hover-look` renders it offscreen and `scripts/bar-look` captures only the bar strip, so pointer activation and placement stay unverified.
- Idle reveal: check per provider whether an idle subscription's clock is running before keeping or dropping it (audit 2026-12-20).
- `tests/unit/Lifecycle.test.mjs:8`: `load()` keeps a `.qml` slicing branch no caller uses (every call loads a `.js` file); drop it (drain 2026-12-22 review note).
- `scripts/panel-look`: `|| { …; exit 1; }` after each `timeout` turns a timeout (124) into a plain 1, and `--theme-dir` without a value is not caught (drain 2026-12-22 review note).
- Unchecked review notes (drain 2026-12-22): `Visibility.holdResetGrace` guards on `failed`/`stale`/`error` (`Visibility.js:21-22`) may be unreachable from `Visibility.publish`; `Card.isDriver` does not exclude stale/failed readings, which `docs/design/controls.md:58` says never emphasise a window.
- `.bc-agent/conventions/validation.md` 'While working' list names neither `tests/unit/ShellState.test.mjs` nor `tests/unit/SignIn.test.mjs`, and its `SettingsPopup.test.mjs` gloss omits the BarWidget wiring lints (drain 2026-12-22 review note).
- `.bc-agent/conventions/file-layout.md` source table has no `SignIn.js` row although `ShellState.js` imports it (drain 2026-12-22 review note).
- Bring back Gemini's Claude/GPT quota lines if that quota grows (hidden 2026-12-22; remove the `claude/gpt` filter in `Usage.js`).
- A quota fetch can start a full history scan: `Refresh.js:71` asks for `--limits-only`, but Omarchy reuses its last scan for only 900 seconds; the plugin's share was not measured (`docs/research/2026-12-22-performance-review/report.html`, latent risks).
- Update-age timers keep running after Overview closes (`UpdateLabel.qml:37-43`): 5 label updates every 10 seconds, too small to rank (`docs/research/2026-12-22-performance-review/report.html`, latent risks).
- A poll on 3 monitors with 60 KB records still takes 20 ms (median) and 39 ms at most, against 16 ms: each bar publishes its own pills, and closed cards recompute once per poll after a first opening (18 `Card.present` calls). One monitor meets the target (`032-read-records-once-for-all-monitors`, measured 2026-12-22).
- `tests/qml/ThreeBars.qml`: a wait that never ends has no message of its own, so `scripts/qml-test` stops at its 6 s limit and the log names an earlier step; give `until()` a label and a 2 s limit (review note 2026-12-22).
- `.bc-agent/conventions/validation.md` says Node widget tests run in `node:vm`, but two helpers in `tests/unit/ShellState.test.mjs` use `new Function` (review note 2026-12-22).
- `scripts/qml-test` logs "Cannot read property 'expiry' of undefined" from `ProviderItem.qml:195` although it passes; not checked whether the live bar does too (seen 2026-12-22).
