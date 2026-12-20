# ADR 0001: Show pace as a balance of quota left against time left

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
The owner wants to spend all the quota a subscription gives each week, so spending too slowly is as much a problem as spending too fast. A plain percentage left does not say whether that is a lot or a little for the time remaining: 20% left with four hours to go differs from 20% left with ten minutes to go. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Judge each window at `limitsFetchedAt`. Keep the countdown and expiry on the current clock. An unchanged reading must not look safer each minute. The gauge lights the centre for even pace, grows downward for deficits and upward for surpluses.

- Let `u` be the reported fraction used and `t` the fraction of the window remaining at fetch, clamped to 0–1. For whole percentages subtract half a point from `u` (floor zero) to allow for rounding; call the result `b`. The smoothed rate is `(b + 0.25) / (1 - t + 0.25)`. The extra quarter window at even pace limits early overreaction.
- Keep up to 30 minutes of distinct, increasing fetch times in memory per provider and window. Start over on reset or shell restart. When the oldest and newest samples span at least ten minutes and usage rose at least three points, subtract one point from the rise and divide by the fraction of the window between them. Ignore this recent rate after three identical readings in a row.
- Below one day use the faster rate. For longer windows use the smoothed rate alone, except that recent use exhausting quota before both reset and two hours is severe. A short sprint need not last overnight.
- The share of time left without quota is `max(0, 1 - (1 - b) / rate / t)` for positive `t`. A severe deficit starts at 33% and clears below 28%. Mild starts at 10% and clears below 5% for short windows, 15% and 10% otherwise. Separate entry and exit levels reduce flicker.
- Keep the original point rule as a minimum warning: reported quota left minus time left at or below −7 points is at least mild, at or below −20 severe. Zero displayed quota is Cooked and severe. Without a deficit, +7 and +20 points mark surplus and large surplus: waste is an amount, not a time.

On 2026-12-15 the Claude 5-hour label went straight from On pace to Cooked. Points alone cannot warn in the final 21 minutes or show severe in the last hour. An interim projection measured how early the quota ran out, then also the share of remaining time lost. Switching projections on at a tenth of the window could jump two steps in one tick. Smoothing removes that boundary while retaining the late warning: 1% left with 20 minutes to go is severe.

The owner chose to reserve theme alerts for values that need attention (2026-12-15), updated on 2026-12-16 to follow the active Omarchy theme for positive pace states and align colour with actionable inference: a deficit uses `warning` at -1 and `urgent` at -2; `onPace` reads `green` (`color2`) from the theme’s `colors.toml` (falling back to plain text when absent); `surplus` reads `magenta` (`color5`) from `colors.toml` (falling back to `Commons.Color.accent` when absent or identical to `urgent`). `surplus` is reserved for actionable surpluses — weekly `+2` (`Hoarding`), weekly `+1`/`+2` within its last 24 hours, and an eligible 5-hour last-hour nudge; weekly `+1` outside the final 24 hours stays `onPace`, and non-nudge 5-hour surpluses display as `balanceStep: 0` (`On pace`, `onPace`) without altering cached history.

Quota and reset-credit lifetime use those same alerts below 20% and 10% left respectively, and plain text otherwise. Reset times stay plain. These colour thresholds do not change the balance steps.

## Alternatives considered
- A six-segment gauge of earned fair share (100% divided by window hours), mauve at 1.25 times fair share. Rejected: under-pace values were capped so bars sat full, and dividing by time left made them collapse just before a reset.
- Points only, for deficits too. Replaced on 2026-12-15: they cannot warn near a reset (see Decision).
- A floor on low quota left (always at least a mild deficit under 10% left). Rejected: it patches the last minutes and keeps the loose ±7-point band elsewhere.
- Fixed low-quota alerts (25% left). Rejected: they ignore the time remaining.

## Consequences
Pace needs a known reset time and fresh data; without them no step is shown. Colours carry meaning (see [glossary](../glossary.md)), so remaining-quota colour must not be confused with pace colour.

**Amendment (2026-12-20):** The weekly window is the real budget; the 5-hour window only caps how fast it can be spent. Pills that sat in the bar while nothing needed doing (Gemini for a 5-hour window expiring unused with its week on pace and six days left, Codex for a mild weekly deficit on day one) led the owner to accept these changes for weekly windows only; sub-day windows keep the rules above.

- **Surplus is a time, not only an amount.** This reverses "waste is an amount, not a time" for Hoarding. Slacking (+1) needs at least 7 points (`delta >= 7`, about half a day behind; a night's sleep is 5 to 6 points). Hoarding (+2) also needs quota left of at least 1.5 times time left, so the lag is at least half the time left. The fixed 20-point rule is gone for weekly windows. With no use at all, Hoarding cannot start before about 2.33 days into the week. There is no surplus hysteresis, so late in the week On pace can step straight to Hoarding.
- **A weekly run-out share deficit needs a projected lockout.** Running out a few hours before reset wastes nothing when the goal is to spend everything. A deficit from the projected run-out share needs at least 8 hours without quota (share times time left) to start Vibecoding and 24 hours to start Tokenmaxxing. Once shown, Tokenmaxxing stays while the lockout is at least 20 hours and Vibecoding while it is at least 6, so the step does not flicker as readings move around an edge. A Tokenmaxxing share below the Tokenmaxxing hours counts as Vibecoding from the Vibecoding hours, otherwise as no deficit. The point rule (−7 and −20) and Cooked are unchanged; at even pace they already imply 11.8 and 33.6 hours. The 8 and 24 hours are the owner's accepted guess for a workday pattern.
- **A weekly sprint is severe with no lockout gate.** Recent use that exhausts quota before both reset and two hours is Tokenmaxxing however close the reset is, as in the rules above.
- **Colour.** Weekly +2 is `surplus`; weekly +1 is plain text, because Slacking is not a call to act; 0 is `onPace`. The rule that coloured any weekly surplus `surplus` in its final 24 hours is removed. The 5-hour nudge keeps `surplus`, and other 5-hour surpluses still display as On pace. Deficit steps keep `warning` and `urgent` in every window, including a 5-hour deficit during a Slacking or Hoarding week.

**Restored (2026-12-20, after item 019):** Item 019 also gated the weekly sprint by the 8 and 24 hours of lockout, which turned "agents stop within the hour" green whenever the reset was under about nine hours away. The owner restored the ungated sprint: an abrupt stop of the owner's agents is a separate harm from quota wasted at reset, and the lockout gate answers only the second. The 20 and 6 hour exit levels were added at the same time, after review found the share step flickering at the 24 and 8 hour edges.
