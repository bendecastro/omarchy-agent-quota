# Move Auto and visibility rules into one JS module

Why: the rules of decision 0002 live in ProviderItem.qml and decide by matching label words and parsing the countdown text; tests regex-slice the QML. Two ideas-list edge cases come from these rules.
Done when: `Visibility.layout(snapshot, settings, now)` returns shown, autoNeeded and per-window flags from numbers and kinds, ProviderItem binds to it, and the two edge cases are fixed with tests.
Stage: next
Blocked by: 009-usage-snapshot
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] `Visibility.js` with node tests ported from `ProviderItem.test.mjs` plus: 5-hour window Off must not make an Auto provider show for a 5-hour deficit; 5-hour "Bar only" with Pace bars off must not leave an empty window. Watched failing first. Done when tests pass.
- [x] `ProviderItem.qml` binds to the layout; delete the QML rule functions and the regex-slicing test. Done when the gate passes and a live check shows unchanged visibility for the owner's providers.

Review: reviewer (009/010/012 batch): equivalent to old rules except the two intended fixes; ADR 0002 updated
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 1 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. Visibility.layout decides pills and windows from numbers and kinds; 5-hour Off, or Bar only with Pace bars off, no longer reveals an Auto provider.
