# Deepen Card.js into a card view-model adapter and structure extraLines

Why: HoverCard, Overview, and UpdateLabel reassemble 11 small Card.js helpers and regex-parse extraLines strings, causing card drift and 7 QML regex-sliced tests.
Done when: Usage.js emits structured extraLines, Card.present and Card.updateLine drive HoverCard, Overview, and UpdateLabel, and all 7 card/update QML regex slices are replaced by direct JS tests.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Eliminates Hover/Overview drift, duplicate /— 0% left\b/ regexes, and 7 QML regex-sliced tests → deepen Card.js and structure Usage.js extraLines rather than adding a new presentation layer.
State model: none, pure stateless transform from Usage snapshot and surface options to card/update view models; UpdateLabel's 10-second timer only supplies current now
Plan review: pending

## Steps

- [ ] Structure Usage.js extraLines and implement Card.present and Card.updateLine with unit tests. Blocked by: none. User stories covered: 1, 2, 3, 4. Change `Usage.js` to emit `extraLines: Array<{ text: string, exhausted: boolean }>` (updating `tooltip` generation and `tests/unit/Usage.test.mjs`). Implement `Card.present(snapshot, { isAuto, overview, age, t })` and `Card.updateLine(snapshot, feedback, provider, age, now, t)` in `Card.js` (folding the 11 micro-helpers behind them while keeping `iconSize`, `setupAction`, and `resetCreditsText` exported). Add/port unit tests in `tests/unit/Card.test.mjs` (new assertions watched failing first) and update `tests/unit/Lifecycle.test.mjs` card assertions (`isCalmPercent`, `isDriver`, `blocker`) to assert through `Card.present`. Done when `node --test tests/unit/Usage.test.mjs tests/unit/Card.test.mjs tests/unit/Lifecycle.test.mjs` passes. Out of scope: QML wiring.
- [ ] Wire HoverCard, Overview, Settings iconSize, and UpdateLabel to Card.present and Card.updateLine. Blocked by: Structure Usage.js extraLines and implement Card.present and Card.updateLine with unit tests. User stories covered: 1, 2, 3, 4, 5. Update `HoverCard.qml`, `SettingsPopup.qml` (Overview card plus reusing `Card.iconSize` in Settings provider rows), and `UpdateLabel.qml` to bind flat fields from `Card.present` / `Card.updateLine`; fix `HoverCard.qml`'s missing `!snapshot.error` guard via `Card.present`; delete both `/— 0% left\b/` regexes; remove the 7 card/update QML regex slices from `tests/unit/SettingsPopup.test.mjs` (keeping the pure `Pace.js` tests) and `tests/unit/RecordsReader.test.mjs` (`cardWindows` slice). Done when `scripts/gate`, `scripts/hover-look`, and `scripts/panel-look` pass with visually confirmed parity. Out of scope: `SignIn.js` (`024-signin-state-machine-and-view`) and `editSettingsFile` (`027-unify-qml-sandbox-and-retire-last-slicers`).

## Schedule: no slow steps

## Notes

- Shared files: `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `023`, `024`, `027`), `tests/unit/RecordsReader.test.mjs` (with `023`, `027`), `tests/unit/Lifecycle.test.mjs` (with `023`).
- `tests/unit/Lifecycle.test.mjs` currently calls `h.Card.isCalmPercent`, `h.Card.isDriver`, and `h.Card.blocker` in its exhaustive matrix; Step 1 updates those calls to cross `Card.present`.
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 3).

## Outcome

Pending.
