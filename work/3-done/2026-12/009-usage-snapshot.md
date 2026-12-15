# Make Usage.js produce the final snapshot

Why: ProviderItem serialises Usage.js output to JSON and re-validates it, keeps a dead path for the old private script, mirrors 13 properties, and hover/Overview re-derive fields from label text.
Done when: `Usage.snapshot(provider, record, now)` returns the final safe shape (window `kind`, numeric `resetsInMs`, status flags, nudge colour) and pill, hover card and Overview read it without re-parsing.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] `Usage.snapshot` with node tests (session/weekly kinds, missing data versus zero quota, stale, setup, error), watched failing first. Done when tests pass on made-up records.
- [x] `ProviderItem.qml` assigns the snapshot; delete `parsePayload`, `parsePace`, the `#cba6f7`/segments legacy path, the per-field mirrors, and the Overview's legacy %/h fallback. Hover card and Overview use `kind` instead of label text. Done when `scripts/gate` (including `scripts/qml-test`) passes and a live check shows the same bar, hover and Overview as before.

Review: reviewer (009/010/012 batch): no regressions; live Overview and bar unchanged
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 1 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. Usage.snapshot returns the final shape (window kind, resetsInMs, flags); the JSON round trip, parsePace legacy path and %/h fallback are gone.
