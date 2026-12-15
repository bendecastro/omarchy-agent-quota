# Handle settings through one table

Why: each setting is handled in several places: 8 local copies, 4 near-identical readers, 6 handlers, defaults in three places that disagree, legacy keys, and 9 props + 8 signals between bar and panel.
Done when: a table-driven `Settings.js` (`read`, `apply → {next, writes}`) checked against `manifest.json` drives BarWidget and the panel, which emits one `change(key, value)` signal.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] `Settings.js` with node tests: defaults match manifest, enum validation, On/Auto/Off provider changes as writes, legacy keys `showCountdowns`/`showSession` dropped (owner 2026-12-15: drop; owner's shell.json checked free of them). Watched failing first.
- [x] BarWidget and SettingsPopup use it; ProviderItem defaults come from it. Done when gate and `scripts/qml-test` pass and live toggles save to `shell.json` as before.
- [x] Update `docs/settings.md` if legacy keys change. Done when `SettingsReference.test.mjs` passes.

Review: reviewer (011/013/007 batch): save queue across monitors correct; live Pace bars toggle saved and restored
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. Settings.js reads and applies all panel settings from one table; the panel emits one change signal; one bar writes for all monitors; legacy keys dropped.
