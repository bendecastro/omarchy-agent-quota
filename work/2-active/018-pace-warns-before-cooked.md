# Pace warns before a window runs out

Why: on 2026-12-15 the Claude 5-hour pace label went straight from On pace to Cooked. Pace in points (quota left minus time left) cannot fall below minus the time left, so no deficit step was reachable in the last 21 minutes of a 5-hour window and no severe step in its last hour.
Done when: once 10% of a window has passed, a deficit step comes from the projected run-out at the average burn rate so far (Vibecoding when the quota would run out 5% of the window or more before the reset, Tokenmaxxing at 20%); before that, and for surpluses, the point thresholds stay; the new rule is never less alarming than the old one; unit tests cover it across the input domain; ADR 0001, the glossary and the PRD describe it.
Stage: now
Blocked by: nothing
Kind: bug
Changes UI: deficit labels and colours appear earlier, especially near a reset; Auto providers appear on a severe deficit more often
Source: owner report 2026-12-15, fix option 1 chosen by the owner
Held by: pi 01a279c4 since 2026-12-15 13:05 +00:00

## Steps

- [x] Regression test and projected run-out deficit in `Usage.js`
  Gate: pass scripts/gate quick at ca53700 2026-12-15
  Gate: pass bc-offload -- scripts/gate at ca53700 2026-12-15
- [x] ADR 0001, glossary and PRD updated
- [ ] Close the remaining end-of-window gap: a run-out in percent of the window is capped by the time left, so no mild step in the last 5% of a window and no severe step in the last 20% (owner decision pending: measure the run-out against the time left)

## Outcome

<Filled when the item is finished or dropped.>
