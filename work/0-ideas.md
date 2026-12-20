# Ideas

Undecided ideas and observations, one line each, newest at the bottom. An idea that
someone decides to do becomes a numbered work item in `1-drafts/`; delete its line here.

Last reviewed: 2026-12-15 (4 ideas)

- Deploy this repo to the Omarchy plugins dir and retire the owner's older private copy there (ids and files differ; nothing deploys from here yet).
- When the GitHub remote exists, add a repo-specific allow rule to `~/.config/agent-concepts/publish.yaml` (owner pushes that change).
- Before publishing: check asset licences for provider logos, and meet the Omarchy plugin library's requirements.
- When omacom/omarchy#18567 (Claude banked resets in usage records) ships in an Omarchy release, check Claude's reset credits appear on the bar; the PR also lists reset kinds (full, Fable) that the hover card could show.
- Replace remaining QML source slicing in `tests/unit/RecordsReader.test.mjs:8` and `tests/unit/SettingsPopup.test.mjs:21,27` with JS-module or offscreen QML tests.
- Learn the session-to-week exchange rate (weekly points one full 5-hour window costs) from how both windows move, so a nudge can tell whether the remaining windows could still spend the week (audit 2026-12-20; only if the half-day rule proves noisy).
- Add an offscreen capture for the bar pill itself; bar findings in the 2026-12-20 audit were visually unverified.
- Show banked reset credits on the bar only when their expiry is near; otherwise hover and Overview (design critique 2026-12-20, finding 11).
- Overview says "No fresh reading for 12m" for a fresh reading whose refresh failed; use failed wording plus the collector's advice (`Card.js`, design critique 2026-12-20, finding 15).
- Check the reset-credits glyph and the word "available" on the real host; consider "2 reset credits" (design critique 2026-12-20, finding 16).
- Idle reveal: check per provider whether an idle subscription's clock is running before keeping or dropping it (audit 2026-12-20).
- Weekly deficit lockout hours have one edge each (8 h, 24 h), so Tokenmaxxing can flicker with Vibecoding in the last three days; add lower exit levels when already at that step, for example 20 h and 6 h (review of item 019, 2026-12-20).
- A mild 5-hour deficit still colours its gauge amber while the week is Hoarding, when burning that window is the goal; decide with item 020's colour rule (live bar, 2026-12-20).
