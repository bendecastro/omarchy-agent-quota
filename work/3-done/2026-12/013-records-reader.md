# Read usage records outside the pills

Why: each pill owns its record reader, so Off providers have no data, refresh reaches into Repeater items, and the visible-provider count is kept by hand from six call sites.
Done when: a non-visual records module produces snapshots for every supported provider, pills are views, and the visible count is a binding.
Stage: next
Blocked by: 009-usage-snapshot, 010-visibility-rules-module
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] Non-visual reader (one FileView per supported provider) in BarWidget feeding snapshots; refresh reads `limitsFetchedAt` from it. Done when gate passes and live refresh still works.
- [x] Off providers stay out of the Overview (owner 2026-12-15); visible count as a binding. Done when checked live.

Review: reviewer (011/013/007 batch): reader lookup hardened; live refresh verified (Refreshing… then Updated just now). Off-in-Overview covered by exhaustive unit test
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. RecordsReader watches every provider outside the pills; the visible count is a binding; Off providers stay out of the Overview.
