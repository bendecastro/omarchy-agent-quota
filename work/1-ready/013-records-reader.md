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

- [ ] Non-visual reader (one FileView per supported provider) in BarWidget feeding snapshots; refresh reads `limitsFetchedAt` from it. Done when gate passes and live refresh still works.
- [ ] Overview behaviour for Off providers per the owner's answer; visible count as a binding. Done when checked live.

## Outcome

_To be filled when finished or dropped._
