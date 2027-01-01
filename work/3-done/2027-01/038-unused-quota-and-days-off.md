# Settings for unused quota and days off

Why: Pace assumes two things that are not true for everyone: that leaving quota unused is a failure, and that people work all seven days. Someone who pays for headroom is nagged in purple, and someone who works Monday to Friday sees red for spending evenly.
Done when: Both settings work from the settings file on the live bar, the docs explain them, and nothing changes for anyone who sets neither.
Stage: now
Blocked by: 034-own-settings-file, 035-quiet-providers, 037-council-design-fixes
Kind: feature
Changes UI: none by default; `unused-quota = off` removes purple and Hoarding/Slacking; `days-off` changes when weekly pace turns red, yellow or purple
Source: owner request, 2027-01-01: "1 but build the days off as well if it could be a real way people might use it"
Planned: bc-draft-to-ready 2027-01-01
Dependencies: none new
Plan driver: self
Planned by: pi · anthropic/claude-opus-5-6:high
Build driver: pi · anthropic/claude-opus-5-6:high
Built by: pi · openai-codex/gpt-6.3-astra:low
Plan review: none: the pace change was simulated before planning, the diff is reviewed before it lands, and the owner looks at the live bar before a push
Review: OK with notes, fixed
Reviewed by: pi · anthropic/claude-opus-5-6:medium
Gate: `scripts/gate` passed on fe2f731
Rounds: 0 blocking reviews, 0 replans

## Evidence

- Other quota tools were asked for this and built it: CodexBar (steipete/CodexBar#1356, #1451, #2176, #4548, the last from someone who works Monday to Saturday), Claude-Usage-Tracker (hamed-elfayome/Claude-Usage-Tracker#367), usage-monitor-for-claude (discussion 39).
- Simulated with this plugin's `pace()`: someone who spends evenly Monday to Friday, 9:00 to 17:00, over 21 reset times, hours with at least 10% left. Today: 640 of 3023 hours Tokenmaxxing, 313 Hoarding. With Saturday and Sunday off: 55 and 46.

## Requirements

1. **Two settings, in the file only.** They are not in the Settings panel. Both follow the rules the file already has: a missing line means the default, a bad value falls back to the default and is named in the panel, a save applies on every monitor.
   - `unused-quota = on | off`, default `on`.
   - `days-off = none`, or days separated by spaces or commas: `sat sun`. Three-letter and full English names. Default `none`. An unknown word, or all seven days, is a bad value: the whole line counts as `none`.
   - A newly created file lists both, with a comment that a reader understands without the docs. An existing file is not edited.
2. **`unused-quota = off`: only warn about running out.** A surplus is never pointed out: no purple, no Hoarding or Slacking, no 5-hour nudge, nothing revealed on Auto or Quiet because of a surplus. The window reads On pace, as a 5-hour surplus already does. Deficits, low quota and Cooked are untouched. Banked resets keep their own setting.
3. **`days-off`: weekly pace counts working days only.** For 7-day windows, "time left" and "time in the window" count only time outside days off, in local calendar days, correct across a clock change. 5-hour windows, percentages, countdowns and reset times stay on the clock. The rule that turns red when quota will run out within two hours stays on the clock too.
4. **On a day off, a surplus is not pointed out**, exactly as in requirement 2. It can be pointed out again from midnight when the next working day starts. Deficits still show if quota is used.
5. **"The last day" means the last 24 hours of working time.** With Saturday and Sunday off and a reset on Monday at 00:00, Friday is the last day. This holds wherever the plugin asks whether weekly Hoarding is in its last day: Auto details, Quiet's purple gauge, and renewing a lapsed login on Quiet.
6. **Saving applies at once.** A changed setting shows without waiting for the next reading, also where pace is kept between readings.
7. **Defaults change nothing.** With neither setting, every pace, colour and visibility result is the same as before.

One place decides whether a surplus may be pointed out, and one function measures working time. No caller repeats either rule.

Not built: working hours within a day, different days per provider, learning the pattern from use, and a control in the panel. Nights already count the same for every day, and nobody has asked this project for the rest.

## Steps

- [x] Settings, test first: both keys parsed, written and described (`Settings.js`), including bad values, all seven days, commas, full names and letter case.
- [x] Working time and weekly pace, test first (`Usage.js`): requirements 3, 6 and 7, with a clock change, a reset inside a day off, and the even Monday to Friday week above for all seven reset days.
- [x] Surplus rule and last day, test first (`Usage.js`, `Visibility.js`, `Refresh.js`): requirements 2, 4 and 5 on On, Auto and Quiet.
- [x] QML passes the settings through; `scripts/qml-test` covers a save that changes pace on the bar.
- [x] Docs in the same commits: `docs/settings.md`, `docs/glossary.md`, dated amendments to ADR 0001 (working time, unused quota) and ADR 0002 (last day), one short mention in `README.md`.

## Outcome

Built 2027-01-01 in `aef8f16`; the review notes were fixed in the commit that adds this section. Checked with the real code: 95,964 simulated readings gave identical snapshots and layouts with default settings, and the even Monday to Friday week fell from 640 to 55 Tokenmaxxing hours and from 313 to 46 Hoarding hours of 3023, none of them on a day off. Accepted as is:
- When only days off remain before the reset, use on those days warns only at low quota, at 0% or within two hours of running out (`docs/settings.md`). Going back to clock time there would bring back the false reds.
- If a reading goes stale while Hoarding and the setting then mutes the surplus, Auto can keep its `?` until the next fresh reading.
