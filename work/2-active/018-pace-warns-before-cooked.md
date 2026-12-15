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

- [ ] Regression test and projected run-out deficit in `Usage.js`
- [ ] ADR 0001, glossary and PRD updated

## Outcome

<Filled when the item is finished or dropped.>
