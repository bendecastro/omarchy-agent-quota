# Support bars docked to the left or right edge

Why: The bar widget always lays its pills out as a horizontal `Row` (`BarWidget.qml:278`) and never reads `root.vertical` or `root.fixedEdge`, so on a left or right Omarchy bar it draws sideways. The Omarchy Plugin Marketplace publish guide (plugins.omarchy.org/publish.html, section 03) lists vertical-bar support for listed plugins; its CI check passes only because `root.barSize` matches its pattern.
Done when: On a vertical bar the pills stack along the bar, fit within `root.barSize`, and the hover card and Overview open beside the bar; an offscreen check renders the vertical layout and horizontal bars render unchanged.
Stage: later
Blocked by: nothing
Kind: feature
Changes UI: Pills stack vertically when the Omarchy bar is docked to the left or right edge.
Source: marketplace compatibility check 2026-12-22 (~/.local/state/bc-drain/runs/omarchy-agent-quota/2026-12-22-publish-checks/result.task-1.md)

## Steps

- [ ] Plan with bc-draft-to-ready: decide what each pill shows in a narrow vertical strip (gauge only, percentages, countdowns), and how the hover card and Overview anchor to a side bar.

## Outcome

Pending.
