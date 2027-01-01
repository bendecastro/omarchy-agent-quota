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
- **Weekly deficits keep the rules above.** The projected run-out share is Tokenmaxxing from 33% (staying from 28%) and Vibecoding from 15% (staying from 10%); the point rule (−7 and −20), the sprint rule (recent use that exhausts quota before both reset and two hours) and Cooked apply however close the reset is.
- **Colour.** Weekly +2 is `surplus`; weekly +1 is plain text, because Slacking is not a call to act; 0 is `onPace`. The rule that coloured any weekly surplus `surplus` in its final 24 hours is removed. The 5-hour nudge keeps `surplus`, and other 5-hour surpluses still display as On pace. Deficit steps keep `warning` and `urgent` in every window, including a 5-hour deficit during a Slacking or Hoarding week.

**Restored (2026-12-20, after item 019):** Item 019 also gated weekly deficits by projected lockout (run-out share times time left): the run-out share and the sprint needed 8 hours without quota for Vibecoding and 24 for Tokenmaxxing, on the view that running out a few hours before reset wastes nothing. The gate was tried and removed the same day. It turned "agents stop within the hour" green whenever the reset was under about nine hours away, and with under 24 hours left the share could never reach Tokenmaxxing, so it hid a stop hours away in a week's final day: 2% left with 12 hours to go read On pace with agents about four hours from stopping. An abrupt stop of the owner's agents is a separate harm from quota wasted at reset, and the gate answered only the second.

**Note (2026-12-21):** The weekly under-10% floor added in [ADR 0002](0002-auto-visibility.md) reveals the provider and its Auto details (matching the red quota-left threshold) without altering balance steps.

**Amendment (2026-12-21):** When every tracked weekly window is Cooked (`0%` left), a non-empty 5-hour window is marked Grounded (`blockedByWeekly: true`) in the snapshot post-pass without altering cached pace history. Its pace is cleared (`null`) and its remaining-quota alert colour is reset to plain text so the bar hides the 5-hour pace gauge and Hover/Overview dim the row with the muted `Grounded` label instead of showing green `On pace` or competing red alarms. A 5-hour window that is itself at `0%` stays Cooked. Scoped sub-limits in `extraLines` neither prevent nor trigger blocking.

**Amendment (2026-12-21): cross-window signal muting.** In the same snapshot post-pass (without altering cached pace history): when Weekly is in red danger (`1%–9%` left or `balanceStep === -2`), a 5-hour `On pace` step (`0`) drops its green `onPace` colour to plain text (`''`) while 5-hour deficits (`-1`/`-2`) keep `warning`/`urgent`; and when every tracked 5-hour window is Cooked (`0%` left), Weekly `Hoarding` (`+2`) drops its `surplus` magenta colour to plain text (`''`) so it does not urge spending while locked out.

**Amendment (2027-01-01): working time.** For weekly pace, divide working time from fetch to reset by working time in the 168 hours ending at reset. Split at local midnight so a clock change removes only the actual hours of a day off. Keep the recent-use sprint and the two-hour deadline on elapsed time. Changing the calendar rejudges the latest sample without carrying over the old alarm threshold or discarding recent usage.

**Amendment (2027-01-01): unused quota.** Some subscriptions buy headroom, not a spending target. With `unused-quota = off` or on a local day off, display positive steps as On pace and skip the 5-hour nudge. Decide at display time, not fetch time, so reminders can resume at midnight without new usage. Keep deficits, low quota and reset credits independent.
