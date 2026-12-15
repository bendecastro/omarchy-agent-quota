# ADR 0001: Show pace as a balance of quota left against time left

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
The owner wants to spend all the quota a subscription gives each week, so spending too slowly is as much a problem as spending too fast. A plain percentage left does not say whether that is a lot or a little for the time remaining: 20% left with four hours to go differs from 20% left with ten minutes to go. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Pace is the percentage of quota left minus the percentage of time left in the window, in percentage points. It maps to five balance steps from -2 to +2: at or below -20 is a severe deficit, at or below -7 a mild deficit, between -7 and +7 on pace, at or above +7 a surplus, at or above +20 a large surplus. Exhausted quota overrides every step. The bar draws this as a five-bar gauge balanced on the centre bar: on pace lights the centre, a deficit grows downward, a surplus upward. The thresholds come from the data script's `lib/quota-pace.mjs`; the owner accepted them.

The owner chose to reserve theme alerts for values that need attention (2026-12-15). A deficit uses `warning` at -1 and `urgent` at -2. Green for on pace and purple for weekly surplus or a session nudge stay fixed because the theme has no equivalents. Other session surpluses stay green.

Quota and reset-credit lifetime use those same alerts below 20% and 10% left respectively, and plain text otherwise. Reset times stay plain. These colour thresholds do not change the balance steps.

## Alternatives considered
- A six-segment gauge of earned fair share (100% divided by window hours), mauve at 1.25 times fair share. Rejected: under-pace values were capped so bars sat full, and dividing by time left made them collapse just before a reset.
- Fixed low-quota alerts (25% left). Rejected: they ignore the time remaining.

## Consequences
Pace needs a known reset time and fresh data; without them no step is shown. Colours carry meaning (see [glossary](../glossary.md)), so remaining-quota colour must not be confused with pace colour.
