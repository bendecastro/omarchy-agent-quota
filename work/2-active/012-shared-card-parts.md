# Share the pace gauge, provider header and card helpers

Why: the pace gauge exists three times, Overview and hover card copy helpers and render reset credits differently, and three hover phrases bypass the strings file.
Done when: one `PaceGauge.qml` with a size property, a shared provider header, a `Card.js` of helpers with node tests, hover strings in `i18n/en.json`, and the design baselines for these at 0 with a rule flagging QML text literals.
Stage: next
Blocked by: 009-usage-snapshot
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] `Card.js` (statusSummary, paceForWindow, icon size, reset-credits text) with node tests, watched failing first; one reset-credits wording for both cards.
- [ ] One `PaceGauge.qml` and `ProviderHeader.qml` used by pill, hover card and Overview; lower `Design.test.mjs` baselines to 0; add the text-literal rule; move the three hover phrases to `i18n/en.json`. Done when gate passes and a live look matches before/after crops.

## Outcome

_To be filled when finished or dropped._
