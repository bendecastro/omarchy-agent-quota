# Danger signals stay visible

Why: item 019 quietened the bar for surplus and planning-level cases, but three of its rules also hid or removed warnings that the owner's agents are about to stop for lack of quota. The owner, 2026-12-20: "i still am running the risk that my agents might abruptly stop due to quota consumption, and hiding that would definitely be wrong"; the bar must stay balanced. Waste at the weekly reset and an abrupt stop are two different harms; the lockout gate only answers the first.
Done when: the rules below hold, unit tests pin each one, and ADR 0001, ADR 0002, the glossary, the PRD, the README and `manifest.json` descriptions state them.
Stage: now
Blocked by: nothing
Kind: bug
Changes UI: a pill appears again for any 5-hour deficit (mild: logo and gauges; severe: with numbers and countdown) whatever the week's pace; a weekly sprint about to exhaust quota within two hours is red again however close the reset is; a weekly window projected to run out before its reset is amber or red again however few hours the lockout lasts
Source: owner instruction 2026-12-20 after item 019; review of item 019 (lockout edges)
Rounds: 0 blocking reviews, 1 replan
Built by: pi · anthropic/claude-opus-5-5:medium
Reviewed by: pi · anthropic/claude-opus-5-5:medium
Gate: pass 2026-12-20 at 371b385 (quick gate locally, full gate on the offload host)
Review: approve with notes 2026-12-20 at ef3646c; its P1 (the lockout gate hid a weekly stop hours away) became step 5, checked against commit 30574cf over 58,692 deficit cells with 0 mismatches

## Rules

1. Weekly sprint (`Usage.js` `pace`, the imminent rule): recent use that exhausts quota before both the reset and two hours is severe (-2) again, with no lockout gate. Item 019 gated it by 24 and 8 hours of lockout, which turned "agents stop within the hour" green when the reset was under nine hours away.
2. Weekly projected run-out share: the lockout gate from item 019 is removed altogether, with its 8, 24, 20 and 6 hour levels. The weekly deficit step is again exactly what it was before item 019 (commit 30574cf): severe from a share of .33 (stays from .28), mild from .15 (stays from .10), plus the point rule, the sprint rule and Cooked. Amended 2026-12-20 after the review of this item: with under 24 hours left the gate could never reach severe, so in a week's final day only a sprint or Cooked could turn the weekly window red; 2% left with 12 hours to go read green "On pace" with agents about four hours from stopping. The gate answered waste at the reset and hid the abrupt stop, which is the harm the owner said must stay visible. The first build of this item added exit levels to the gate (steps 1 to 4 below); step 5 removes the gate.
3. Reveal (`Visibility.js` `layout`): a severe deficit in any monitored window reveals the provider on Auto and counts as urgent for Auto details, whatever the weekly pace. Remove the "only when the week is not behind" condition.
4. Reveal: a mild deficit (-1) in a monitored 5-hour window reveals the provider on Auto with logo and gauges and no Auto details (cause `mild`, priority above `nudge` and `hoarding`, below `severe`). A mild weekly deficit still does not reveal: at most a third of the time left is projected without quota, and severe, the sprint rule and Cooked cover the stop itself. Do not bring back the `compact` layout.
5. Colours are untouched: deficit steps keep `warning` and `urgent` in every window, including a 5-hour deficit during a Slacking or Hoarding week.

## Steps

- [x] Failing tests first for rules 1 to 4, including the exit levels (20 and 6 hours) and a sprint case with the reset under nine hours away
- [x] Rules 1 and 2 in `Usage.js`
- [x] Rules 3 and 4 in `Visibility.js`
- [x] ADR 0001 and ADR 0002 (extend the 2026-12-20 amendments so they state the current rules and say what the owner restored and why), glossary, PRD, README, `manifest.json` descriptions
- [x] Remove the weekly lockout gate (rule 2 as amended): code, tests, glossary entry "Projected lockout", ADR 0001 and 0002 amendments, PRD, README (also fix the details sentence: details join for the same causes except a 5-hour Vibecoding deficit, and for hoarding only when the weekly reset is under 24 hours away), `manifest.json` descriptions if they name lockout hours

## Outcome

Built in two rounds and live on the owner's bar at 371b385. The first build restored the ungated weekly sprint, the severe reveal in any window and the mild 5-hour reveal, and gave the lockout gate exit levels. The review then showed the gate itself hid a weekly stop hours away in a week's final day, so step 5 removed it: weekly deficit steps equal the rules before item 019. Item 019's surplus rules are unchanged.

Not measured: how often a mild 5-hour deficit puts a pill on the bar in real use. Review notes left as they are: a sprint or a mild 5-hour deficit can reveal a pill minutes before a reset, when the time without quota is short.
