# Pace warns before a window runs out

Why: on 2026-12-15 the Claude 5-hour pace label went straight from On pace to Cooked. Pace in points (quota left minus time left) cannot fall below minus the time left, so no deficit step was reachable in the last 21 minutes of a 5-hour window and no severe step in its last hour.
Done when: once 10% of a window has passed, a deficit step comes from the projected run-out at the average burn rate so far (Vibecoding at 5% of the window early or 10% of the time left without quota, Tokenmaxxing at 20% or a third), the council design is built and reviewed; before that, and for surpluses, the point thresholds stay; the new rule is never less alarming than the old one; unit tests cover it across the input domain; ADR 0001, the glossary and the PRD describe it.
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
- [x] Close the remaining end-of-window gap: also measure the run-out against the time left (owner chose option 1, 2026-12-15)
  Gate: pass scripts/gate quick at 423b12f 2026-12-15
  Gate: pass bc-offload -- scripts/gate at 423b12f 2026-12-15
- [x] Pace-math council (run folder ~/.local/state/bc-swarm/2026-12-15-pace-math-council/): memo at owner-notes/pace-warnings/current/council-memo.md; owner answers 2026-12-15: weekly mild 15/10 with 5-hour 10/5, weekly last-24-hours reveal kept always, no run-out clock time, never name another provider
- [ ] Build the council design: smoothed run-out share with on/off levels, recent rate from in-memory history, pace at fetch time, Auto reveals Vibecoding compactly and stale/failed as logo + "?", a plain why line in hover and Overview, promise under Auto in Settings, ADR 0001/0002/0003, glossary, PRD and README updated
- [ ] Independent review of the build

## Outcome

<Filled when the item is finished or dropped.>
