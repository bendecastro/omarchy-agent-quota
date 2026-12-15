# ADR 0001: Show pace as a balance of quota left against time left

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
The owner wants to spend all the quota a subscription gives each week, so spending too slowly is as much a problem as spending too fast. A plain percentage left does not say whether that is a lot or a little for the time remaining: 20% left with four hours to go differs from 20% left with ten minutes to go. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Pace is the percentage of quota left minus the percentage of time left in the window, in percentage points. It maps to five balance steps from -2 to +2: at or below -20 is a severe deficit, at or below -7 a mild deficit, between -7 and +7 on pace, at or above +7 a surplus, at or above +20 a large surplus. Exhausted quota overrides every step. The bar draws this as a five-bar gauge balanced on the centre bar: on pace lights the centre, a deficit grows downward, a surplus upward. The thresholds come from the data script's `lib/quota-pace.mjs`; the owner accepted them.

From 2026-12-15, once a tenth of the window has passed, a deficit is measured by projected run-out instead of points: at the average rate so far, how much of the window would be left when the quota runs out. Five percent of the window or more is a mild deficit (15 minutes of a 5-hour window), 20% or more a severe one (an hour). This equals 100 times the deficit in points divided by the percentage used, so it is never less alarming than the point rule. Why: on 2026-12-15 the Claude 5-hour label went from On pace straight to Cooked. Points cannot fall below minus the time left, so no deficit step was reachable in the last 21 minutes of a 5-hour window and no severe step in its last hour (owner chose this fix). The first tenth keeps the point rule because a short burst at the start of a window would otherwise project a run-out that has not happened. Surpluses stay in points because wasted quota is an amount, not a time. A run-out in percent of the whole window is still capped by the time left, so the same day the owner added a second measure (option 1 of three offered): how much of the time left would pass with no quota at the average rate. Ten percent or more is a mild deficit and a third or more a severe one, and the more alarming of the two measures wins. This one does not shrink toward the reset: 1% left with 20 minutes to go is severe. Past the first tenth, On pace or better therefore means the average rate lasts until at least 90% of the time left has passed. A council is reviewing whether a recent-rate projection should replace the average rate.

The owner chose to reserve theme alerts for values that need attention (2026-12-15). A deficit uses `warning` at -1 and `urgent` at -2. Green for on pace and purple for weekly surplus or a session nudge stay fixed because the theme has no equivalents. Other session surpluses stay green.

Quota and reset-credit lifetime use those same alerts below 20% and 10% left respectively, and plain text otherwise. Reset times stay plain. These colour thresholds do not change the balance steps.

## Alternatives considered
- A six-segment gauge of earned fair share (100% divided by window hours), mauve at 1.25 times fair share. Rejected: under-pace values were capped so bars sat full, and dividing by time left made them collapse just before a reset.
- Points only, for deficits too. Replaced on 2026-12-15: they cannot warn near a reset (see Decision).
- A floor on low quota left (always at least a mild deficit under 10% left). Rejected: it patches the last minutes and keeps the loose ±7-point band elsewhere.
- Fixed low-quota alerts (25% left). Rejected: they ignore the time remaining.

## Consequences
Pace needs a known reset time and fresh data; without them no step is shown. Colours carry meaning (see [glossary](../glossary.md)), so remaining-quota colour must not be confused with pace colour.
