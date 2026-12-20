# Danger signals stay visible

Why: item 019 quietened the bar for surplus and planning-level cases, but three of its rules also hid or removed warnings that the owner's agents are about to stop for lack of quota. The owner, 2026-12-20: "i still am running the risk that my agents might abruptly stop due to quota consumption, and hiding that would definitely be wrong"; the bar must stay balanced. Waste at the weekly reset and an abrupt stop are two different harms; the lockout gate only answers the first.
Done when: the rules below hold, unit tests pin each one, and ADR 0001, ADR 0002, the glossary, the PRD, the README and `manifest.json` descriptions state them.
Stage: now
Blocked by: nothing
Kind: bug
Changes UI: a pill appears again for any 5-hour deficit (mild: logo and gauges; severe: with numbers and countdown) whatever the week's pace; a weekly sprint about to exhaust quota within two hours is red again however close the reset is; weekly deficit steps stop flickering near the 8 and 24 hour lockout edges
Source: owner instruction 2026-12-20 after item 019; review of item 019 (lockout edges)
Held by: pi Audit-pill-visibility-pacing-maths since 2026-12-20 18:54 UTC

## Rules

1. Weekly sprint (`Usage.js` `pace`, the imminent rule): recent use that exhausts quota before both the reset and two hours is severe (-2) again, with no lockout gate. Item 019 gated it by 24 and 8 hours of lockout, which turned "agents stop within the hour" green when the reset was under nine hours away.
2. Weekly projected run-out share keeps the lockout gate, now with exit levels: severe needs 24 hours of projected lockout to start and stays while it is at least 20 hours when the previous step was -2; mild needs 8 hours to start and stays while at least 6 hours when the previous step was below 0. The point rule and Cooked are unchanged.
3. Reveal (`Visibility.js` `layout`): a severe deficit in any monitored window reveals the provider on Auto and counts as urgent for Auto details, whatever the weekly pace. Remove the "only when the week is not behind" condition.
4. Reveal: a mild deficit (-1) in a monitored 5-hour window reveals the provider on Auto with logo and gauges and no Auto details (cause `mild`, priority above `nudge` and `hoarding`, below `severe`). A mild weekly deficit still does not reveal: it means a lockout days away, and severe covers it from 24 hours. Do not bring back the `compact` layout.
5. Colours are untouched: deficit steps keep `warning` and `urgent` in every window, including a 5-hour deficit during a Slacking or Hoarding week.

## Steps

- [x] Failing tests first for rules 1 to 4, including the exit levels (20 and 6 hours) and a sprint case with the reset under nine hours away
- [x] Rules 1 and 2 in `Usage.js`
- [x] Rules 3 and 4 in `Visibility.js`
- [x] ADR 0001 and ADR 0002 (extend the 2026-12-20 amendments so they state the current rules and say what the owner restored and why), glossary, PRD, README, `manifest.json` descriptions

## Outcome

