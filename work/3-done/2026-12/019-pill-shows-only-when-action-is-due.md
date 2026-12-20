# Pill shows only when action is due

Why: on 2026-12-20 Gemini sat on the bar because a 5-hour window was expiring unused while its week was on pace with six days left, and Codex sat there for a mild deficit on day one. The weekly window is the real budget and the 5-hour window only caps how fast it can be spent, so several reveal rules showed a pill when nothing needed doing. Audit: `~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/` (`maths.md`, `design.md`).
Done when: on Auto a pill appears only for the cases in "Rules" below; the 2026-12-20 live readings give Claude shown (Hoarding), Gemini hidden and Codex hidden; unit tests cover every rule and the live case; ADR 0001, ADR 0002, the glossary, the PRD, the README, `manifest.json` descriptions and `docs/settings.md` describe the new rules.
Stage: now
Blocked by: nothing
Kind: bug
Changes UI: Auto pills appear less often: no pill for a 5-hour surplus unless the week is behind, none for the final 24 hours by itself, none for mild deficits; Hoarding depends on time left; weekly Slacking is plain text, not green
Source: owner report 2026-12-20; audit by two scouts; owner accepted every recommendation ("all as recommended", 2026-12-20)
Rounds: 0 blocking reviews, 0 replans
Built by: pi · anthropic/claude-opus-5-5:medium
Reviewed by: pi · anthropic/claude-opus-5-5:medium

## Rules

Owner decisions, 2026-12-20. One weekly point is 1% of 168 hours, so 1.68 hours behind an even schedule.

Pace (`Usage.js`), weekly windows only:

1. Surplus. `delta` is quota left minus time left in points, as today. Step +1 (Slacking) when `delta >= 7` (half a day behind; a night's sleep alone is 5 to 6 points). Step +2 (Hoarding) when `delta >= 7` and quota left divided by time left is at least 1.5, which means the lag is at least half of the time left. The fixed 20-point rule goes. Deficit steps still take precedence. No hysteresis on the surplus side: nothing noisy feeds it.
2. Deficit lockout gate. A weekly deficit that comes from the projected run-out share needs a projected lockout (share of time left without quota times time left) of at least 8 hours for mild and 24 hours for severe; a severe candidate under 24 hours falls to mild when it is at least 8 hours, otherwise to no deficit. The imminent rule uses its own lockout (time left minus the time to exhaust at the recent rate) against the same 24 and 8 hours. The point rule (`delta <= -7` mild, `<= -20` severe) and Cooked (zero displayed quota) are unchanged: they already imply 11.8 and 33.6 hours at even pace. The 8 and 24 hours are the owner-accepted guess for a workday pattern.
3. Colour. Weekly +2 is `surplus`. Weekly +1 is plain (empty role), not `onPace`. Step 0 is `onPace`. Deficits unchanged. Remove the override that coloured a weekly surplus `surplus` in its final 24 hours.

Sub-day windows keep today's maths. A 5-hour surplus outside a nudge still displays as step 0, On pace: a 5-hour window has no surplus of its own.

Nudge (`Usage.js` `sessionNudge`): as today, but the week must be behind: worst weekly step at least +1 (was at least 0).

Auto reveal (`Visibility.js` `layout`), causes in priority order:

4. `cooked`: any monitored window with zero quota left.
5. `severe`: a weekly severe deficit; a 5-hour severe deficit only when the worst weekly step is 0 or lower, or there is no weekly pace. With the week behind, hitting the 5-hour cap is the goal.
6. `nudge`: as today (needs a session detail to show).
7. `hoarding`: a weekly window at +2 when the worst weekly step (`snapshot.weeklyPace`) is also +2.
8. Idle and the stale, failed and error question mark are unchanged in this item.

Removed as causes: `mild` (both windows; Vibecoding stays in the gauge, hover and Overview when the pill is visible for another reason or the provider is On) and `lastDay`. With `mild` gone the `compact` layout has no use: remove it and its uses.

Auto details (numbers and countdown): exhausted, severe deficit, a nudge, and weekly Hoarding with its reset under 24 hours away. The "weekly window always in its final 24 hours" rule goes.

## Steps

- [x] Failing tests first: the live case (Gemini fetched 1797790542234: 5-hour used 0.0179 resets 2026-12-20T19:06:33Z, weekly used 0.0807 resets 2026-12-27T03:10:30Z, hidden; Claude fetched 1797790604294: 5-hour 0.21 resets 2026-12-20T22:10:00Z, weekly 0.04 resets 2026-12-22T03:00:00Z, shown as `hoarding`; Codex fetched 1797790622635: weekly 0.18 resets 2026-12-26T22:01:04Z, hidden), each rule above, and the boundaries (ratio 1.5, 7 points, 8 and 24 hours)
- [x] Pace rules 1 to 3 and the nudge gate in `Usage.js`
- [x] Reveal rules 4 to 8, removal of `mild`, `lastDay` and `compact`, and Auto details in `Visibility.js` and the QML that reads `compact`
- [x] Offscreen fixtures (`tests/qml/`) still show a valid nudge (week behind) and no removed state
- [x] ADR 0001 and ADR 0002 amended (dated 2026-12-20, reversing "waste is an amount, not a time" for Hoarding and "always in its final 24 hours"), glossary (Surplus, Hoarding, Slacking meaning, Nudge), PRD, README, `manifest.json` descriptions, `docs/settings.md`, `i18n/en.json` where a string names a removed rule
  Gate: pass scripts/gate quick at bc5aace 2026-12-20
  Gate: pass bc-offload -- scripts/gate at bc5aace 2026-12-20 (offscreen Settings keys skipped on the offload host; they passed in the quick gate)
  Review: approved by reviewer 2026-12-20
- [x] Review notes applied: README Hidden and deficit wording, ADR 0001 amendment context, the sprint rule's 24-hour edge pinned by a test

## Outcome

Done 2026-12-20. On Auto a pill now appears only for Cooked, a severe deficit (a 5-hour one only while the week is not behind), a 5-hour nudge with the week at Slacking or worse, and weekly Hoarding, which now means at least 7 points behind with quota left at least 1.5 times time left. The final-24-hours reveal, both mild reveals and the compact layout are gone; weekly deficits from a projected run-out need 8 or 24 hours of lockout. Pushed and checked live after a full shell restart: with the day's readings only Claude (Hoarding) is on the bar; Gemini and Codex are hidden. The worker also renamed `PaceGauge.qml`'s unrelated `compact` property to `card`. Left for later (in `work/0-ideas.md`): exit levels for the lockout hours, the amber 5-hour gauge during a Hoarding week, and item 020.
