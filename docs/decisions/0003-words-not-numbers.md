# ADR 0003: Show pace as words, not numbers

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
The bar showed a signed pace number (-20%, -9%) and the hover showed hourly rates. The owner found these meaningless at a glance and wants to read pace without doing arithmetic. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Each balance step has a word, chosen by the owner to be funny but readable: Tokenmaxxing (-2), Vibecoding (-1), On pace (0), Slacking (+1), Hoarding (+2), and Cooked for exhausted quota. The hover card and Overview show these labels with the quota left and the reset time; no signed delta and no hourly rates.

Under the driving window, a plain line explains the reason and what to do. Name the window first, never another provider. For stale readings and failed refreshes, keep the age and last known quota when available and show the collector’s `authHelpText` instead of the middle-click advice when supplied. Use the existing reset time for Cooked. The owner declined projected run-out clock times on 2026-12-15: the projection is a warning, not an appointment.

## Alternatives considered
- Keep exact percentages on hover. Rejected by the owner: exact pace figures do not mean much to a person.
- Other word sets: Guzzling / Gulping / Sipping / Tapped out; Running hot / Room to run; AI-pilled / Touching grass.
- An earlier hover line, "Can spend X%/h (even pace is Y%/h)", replaced by the labels.

## Consequences
Labels live in `i18n/en.json` and `Pace.js`; translations must keep the tone. Tests check that hover text has no numeric pace or hourly rates.
