# Let each user make a provider Quiet

Why: The owner barely uses Grok and Muse and does not want reminders about them, while others may use them most. Today Muse is silenced by a rule written into the code for everyone.
Done when: Every provider offers On / Auto / Quiet / Off, Quiet follows the rules below, and no rule in the code names one provider.
Stage: now
Blocked by: 034-own-settings-file
Kind: feature
Changes UI: a fourth choice, Quiet, on each provider's row; Quiet tag on the cards; Quiet pills show only the logo and the gauge that is due
Source: owner interview, 2027-01-01
Planned: bc-draft-to-ready 2027-01-01
Dependencies: none new
Plan driver: self
Planned by: pi · anthropic/claude-opus-5-6:high
Build driver: pi · anthropic/claude-opus-5-6:high
Built by: pi · openai-codex/gpt-6.3-astra:low
Plan review: none: cheap to undo, and every diff is reviewed before the next item builds on it; the owner looks at the live bar before a push
Review: OK with notes after one added test
Reviewed by: pi · anthropic/claude-opus-5-6:medium
Gate: `scripts/gate` passed on 43c6290
Rounds: 1 blocking reviews, 0 replans

## Requirements

1. **Mode.** `quiet` is a fourth provider mode in the file and the panel, in the order On, Auto, Quiet, Off. Quiet providers are always in the Overview and refresh like the others. File comment: `quiet   appears only when you are running out, or about to waste a lot in the week's last day`. New users still start with everything on Auto.
2. **Red gauge.** A Quiet pill appears when a monitored window (the 5-hour one only when `5-hour-window` is not off) has the red gauge (`balanceStep` -2, which includes nothing left), and quota was used recently.
   - "Used recently": the percentage left of any window of that provider dropped between two readings, the later fetched less than an hour ago. A reset alone raises it, so it is not use; the reset times are not compared, because services shift them slightly.
   - It hides after an hour without a drop and returns on the next drop while the gauge is still red.
   - After a shell restart nothing is known about recent use, so it stays hidden until the next drop.
3. **Purple gauge.** It also appears when the weekly window is Hoarding in the last 24 hours before its reset: Auto's existing `hoardingLastDay` rule, shared, not copied. It goes when enough is used or at the reset. No recent use needed.
4. **What it shows.** Logo and only the gauge or gauges that are due; never an unexplained green or plain one. Never percentages, countdowns or the banked-resets badge, even if those are On. Hover and clicks work as on any pill.
5. **What never shows it.** `?`, `—`, setup, idle, errors, failed refreshes, yellow gauges, the 5-hour nudge, banked resets. A reading too old to trust (the existing staleness limit) hides the warning.
6. **Quota drain.** A live drain entry still shows a Quiet pill: logo and flame, plus a due gauge if any.
7. **Cards.** The header tag that reads `Auto` / `Auto · hidden` reads `Quiet` / `Quiet · hidden` for these.
8. **Muse back to normal.** On Auto, no provider appears just because it reports no limits (`idle`): drop that reveal for all, so the Muse exception goes. On still shows the dash.
9. **Four buttons fit** the provider row with the longest name and both arrows at the panel's normal width, without truncation or uneven jumps; the three-choice rows keep their look.

### State model

| Gauge due | Used in the last hour | Reading trusted | Quiet pill |
| --- | --- | --- | --- |
| red | yes | yes | logo + red gauge |
| red | no or unknown | yes | hidden |
| purple, last day | any | yes | logo + purple gauge |
| any other | any | yes | hidden |
| any | any | no | hidden |
| any, drain live | any | any | logo + flame, plus a trusted due gauge |

## Steps

- [x] Rules in `Visibility.js`, test first: each row above, the hour's exact edge, a reset between readings, several bars reading the same snapshot, a provider switched to Quiet while already red, and the Muse rule.
- [x] Mode in `Settings.js`, the file, the panel and keyboard navigation (`tests/qml`); card tag; add Quiet red, Quiet purple and the four-choice Settings tab to `scripts/hover-look` / `scripts/panel-look`.
- [x] Docs in the same change: `docs/settings.md`, `README.md`, `docs/glossary.md`, `docs/PRD.md`, `docs/design/controls.md`, a dated amendment to ADR 0002.

## Outcome

Built 2027-01-01, merged in `54f0ce6`, test and wording fixes in `43c6290`. Every provider offers On / Auto / Quiet / Off, and no rule names one provider. Any drop in quota left between two readings counts as recent use; comparing reset times was dropped because services shift them. Left as is: when the 5-hour window is used up, a Quiet pill's purple weekly gauge shows as a plain Hoarding gauge on the cards. The owner has not seen it on the live bar yet.
