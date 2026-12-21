# ADR 0003: Show pace as words, not numbers

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
The bar showed a signed pace number (-20%, -9%) and the hover showed hourly rates. The owner found these meaningless at a glance and wants to read pace without doing arithmetic. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Each balance step has a word, chosen by the owner to be funny but readable: Tokenmaxxing (-2), Vibecoding (-1), On pace (0), Slacking (+1), Hoarding (+2), and Cooked for exhausted quota. The hover card and Overview show these labels with the quota left and the reset time; no signed delta and no hourly rates.

Pace is shown by the gauge and word alone: the owner removed pace-advice prose lines on 2026-12-16 as too noisy. Only stale readings and failed refreshes show an explanatory line (age, last known quota when available, and the collector’s `authHelpText` or middle-click refresh/retry advice). The owner declined projected run-out clock times on 2026-12-15: the projection is a warning, not an appointment.

## Alternatives considered
- Keep exact percentages on hover. Rejected by the owner: exact pace figures do not mean much to a person.
- Other word sets: Guzzling / Gulping / Sipping / Tapped out; Running hot / Room to run; AI-pilled / Touching grass.
- An earlier hover line, "Can spend X%/h (even pace is Y%/h)", replaced by the labels.

## Consequences
Labels live in `i18n/en.json` and `Pace.js`; translations must keep the tone. Tests check that hover text has no numeric pace or hourly rates.

**Amendment (2026-12-20):** Stale and failed blocker diagnoses now render above dimmed last-known windows on the hover card and directly inside Overview cards using input-neutral refresh wording (`Refresh to update.` / `Refresh to retry.`), paired with a keyboard-accessible refresh button per provider in Overview.

**Amendment (2026-12-21):** A non-empty 5-hour window while every tracked weekly window is Cooked shows `Grounded` instead of its pace label (see [ADR 0001](0001-pace-as-balance.md)).
