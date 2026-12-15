# Inventory the existing design

Why: The project's existing design is not recorded, so new work can duplicate controls or introduce a second theme.
Done when: The current design has a documented reuse path and text-search checks catch new departures without failing on existing ones.
Stage: next
Blocked by: nothing
Kind: design
Source: bc-setup-project
Planned: bc-setup-project 2026-12-15
Dependencies: none new

## Steps

- [x] Inventory the current surfaces following `bc-design`'s `existing-app.md` and `design-framework.md`. Record the existing themes, tokens by role, control kinds and where to reuse them on design pages linked under Pages in `docs/design/README.md`. Done when the pages point to the current implementations and distinguish shared controls from one-offs. Out of scope: redesigning surfaces, adding tokens or replacing existing controls.
- [x] For control rules that can be checked by text search, add checks to the project's own test runner and list them under Checks in `docs/design/README.md`. Name the part to reuse and the design-page rule in each diagnostic; record current hits in a per-file baseline that may only fall. Done when the checks pass at the recorded baseline and catch a new violation. Out of scope: fixing baseline hits or encoding visual-only judgments as text rules.

Review: integrator spot-check (docs and a source-text test only, no behaviour change); fixed one stale line after the poll setting was removed
Gate: scripts/gate passed on merged tree (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. `docs/design/theme.md` and `controls.md` record the current roles and controls; `Design.test.mjs` checks shell-control imports, extra MouseAreas, extra pace gauges and quota colour literals against per-file baselines that may only fall.
