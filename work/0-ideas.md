# Ideas

Undecided ideas and observations, one line each, newest at the bottom. An idea that
someone decides to do becomes a numbered work item in `1-drafts/`; delete its line here.

Last reviewed: 2026-12-15 (4 ideas)

- When the GitHub remote exists, add a repo-specific allow rule to `~/.config/agent-concepts/publish.yaml` (owner pushes that change).
- Before publishing: check asset licences for provider logos, and meet the Omarchy plugin library's requirements.
- When omacom/omarchy#18567 (Claude banked resets in usage records) ships in an Omarchy release, check Claude's reset credits appear on the bar; the PR also lists reset kinds (full, Fable) that the hover card could show.
- Learn the session-to-week exchange rate (weekly points one full 5-hour window costs) from how both windows move, so a nudge can tell whether the remaining windows could still spend the week (audit 2026-12-20; only if the half-day rule proves noisy).
- No check opens the hover card on the live bar: `scripts/hover-look` renders it offscreen and `scripts/bar-look` captures only the bar strip, so pointer activation and placement stay unverified.
- Show banked reset credits on the bar only when their expiry is near; otherwise hover and Overview (design critique 2026-12-20, finding 11).
- Check the reset-credits glyph and the word "available" on the real host; consider "2 reset credits" (design critique 2026-12-20, finding 16).
- Idle reveal: check per provider whether an idle subscription's clock is running before keeping or dropping it (audit 2026-12-20).
- `tests/unit/Lifecycle.test.mjs:8`: `load()` keeps a `.qml` slicing branch no caller uses (every call loads a `.js` file); drop it (drain 2026-12-22 review note).
- `scripts/panel-look`: `|| { …; exit 1; }` after each `timeout` turns a timeout (124) into a plain 1, and `--theme-dir` without a value is not caught (drain 2026-12-22 review note).
- Unchecked review notes (drain 2026-12-22): `Visibility.holdResetGrace` guards on `failed`/`stale`/`error` (`Visibility.js:21-22`) may be unreachable from `Visibility.publish`; `Card.isDriver` does not exclude stale/failed readings, which `docs/design/controls.md:58` says never emphasise a window.
- `.bc-agent/conventions/validation.md` 'While working' list names neither `tests/unit/ShellState.test.mjs` nor `tests/unit/SignIn.test.mjs`, and its `SettingsPopup.test.mjs` gloss omits the BarWidget wiring lints (drain 2026-12-22 review note).
- `.bc-agent/conventions/file-layout.md` source table has no `SignIn.js` row although `ShellState.js` imports it (drain 2026-12-22 review note).
