# Build keyboard rows from the panel's data

Why: the cursor discovers controls by walking the live widget tree, so rebuilt delegates leave stale or reordered rows (three keyboard bugs on 2026-12-15).
Done when: PanelCursor builds rows from the same data that draws the panel, a pure reducer owns row/action/goal, QML only maps (row, action) to an Item, and `scripts/qml-test` plus node tests pass.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-15-architecture-review/report.html)
Planned: parent session 2026-12-15 (owner chose all findings)
Dependencies: none new

## Steps

- [x] Pure `PanelCursor.layout(state)` returning rows `[[{row, action, enabled, keepWhenDisabled}]]` from header, provider order, display options and fixed setting rows; move the up/down disabled exception onto a control property. Done when node tests cover nested rows, disabled arrows and option changes, watched failing first.
- [x] Pure reducer `PanelCursor.next(state, key)` owning row, action and column goal; `SettingsPopup.qml` keeps only the (row, action) → Item lookup for the focus ring. Remove the regex-sliced handler tests that the reducer tests replace. Done when `scripts/qml-test` and the node tests pass and the Overview tab behaviour is unchanged.
- [ ] Update `docs/design/controls.md` keyboard section. Done when it describes the data-built rows.

## Outcome

_To be filled when finished or dropped._
