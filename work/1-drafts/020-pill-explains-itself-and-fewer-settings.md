# Pill explains itself and fewer settings

Why: the 2026-12-20 design critique (`~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/design.md`) found that nothing says why a pill is visible, that a stale but calm reading still takes a bar slot, and that three settings cover choices where users do not really differ.
Done when: the hover card and Overview mark the window that made the pill appear; on Auto a stale reading stays off the bar for up to an hour when its last fresh reading needed no action and its refresh is not failing, while failed, error and other stale readings keep their question mark; `iconPosition` and `showPace` are gone from settings, manifest, docs and tests; the 5-hour window options read Full / Gauge / Off; offscreen captures and a live bar check confirm it.
Stage: now
Blocked by: nothing
Kind: feature
Changes UI: reason window emphasised in hover and Overview; fewer question-mark pills; Provider logo and Pace bars settings removed; 5-hour window options renamed
Source: owner report 2026-12-20; design critique; owner accepted every recommendation ("all as recommended", 2026-12-20)
Planned: bc-draft-to-ready 2026-12-20
Planned by: pi · anthropic/claude-fable-5-2
Dependencies: none new
Weight: three changes, each the smallest that holds. Emphasis reuses existing opacity and weight steps (no glyph, colour or prose). Calm-stale adds one in-memory flag per provider and no bar mark. Settings removal deletes code. Considered and not built: a mark on the brain icon (see Requirements), a reason sentence in hover, reordering rows.
State model: none, the only new state is one in-memory flag per provider in `RefreshState.js`; it is lost on shell restart, where the existing question mark is the fallback
Plan review: pending

## Requirements

Facts and file anchors: `~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/scout-020.md`. Choices marked "agent judgment" were made on 2026-12-20 from that evidence, not by the owner.

### R1. The window that made the pill appear is emphasised

- A window row is the driver when the provider is on Auto, `pillLayout.reason` is one of `hoarding`, `nudge`, `mild`, `severe`, `cooked`, and the row matches `pillLayout.driver` by `kind` and `index`. Pinned (On) providers, hidden providers, `stale`, `failed`, `error` and an empty reason have no driver. (Agent judgment: a pinned pill shows because the user chose On.)
- New pure helper `Card.isDriver(snap, win)` returns that boolean; no data shape changes. `Card.js` already uses the local name `driver` for `snap.windows[0]`; keep that code as it is and do not reuse it for this rule.
- Overview (`SettingsPopup.qml` window rows): the driver row's label is bold at opacity 1; other labels keep regular weight at 0.72.
- Hover card (`HoverCard.qml` window rows): when the card has a driver row, the other rows' labels drop to opacity 0.65; with no driver every label stays as today. (Agent judgment: all hover labels are already bold, so weight cannot mark one.)
- No new glyph, colour, word or row order. Quota-left colours and pace colours are untouched.

### R2. A calm stale reading stays off the bar

- On Auto, a stale reading does not show the question-mark pill when all of these hold: the provider's last fresh layout in this shell run had `autoNeeded` false; the reading is less than one hour old (`now - fetchedAt < hour`); the last refresh of that agent did not fail (`RefreshState.shared.history[agent]?.failed` is not true). Otherwise the question mark shows as today. Failed and error readings always keep it. The wake grace rule is unchanged.
- Why the three conditions: the common case is a 5-hour window that reset after the last fetch (`Usage.js` expired-window rule), which the next poll repairs within minutes. A collector that stopped or a broken login must still surface: a failing refresh shows at once, and anything else shows after an hour. (Agent judgment, following the owner's rule that danger must stay visible.)
- No mark on the brain icon. The draft asked for one; dropped as agent judgment because the hidden state repairs itself, needs no action, and is bounded by the hour. The hover card and Overview still say Stale. The owner can ask for the mark back.
- Memory: `RefreshState.js` gains a per-provider map of the last fresh `autoNeeded`, written where `BarWidget.qml` builds the layout whenever the layout is not a question. `Visibility.layout` receives the remembered value and the refresh-failed flag as plain arguments or snapshot fields, so it stays pure. With nothing remembered, the question mark shows.
- A calm stale provider counts as hidden for the brain fallback and reads "Auto · hidden" in Overview like any other hidden provider.

### R3. Two settings go, one is renamed

- `showPace` and `iconPosition` are removed from `Settings.js`, `manifest.json` (defaults and schema), `i18n/en.json`, `docs/settings.md`, `docs/design/controls.md`, QML and tests. Leftover keys in `shell.json` are ignored without error (`Settings.read` reads only known fields); a unit test pins that.
- Pace gauges always show on a visible pill when the window has a pace. `monitorsSession` becomes `sessionMode !== 'off'`. A user who had Bar only with Pace bars off now gets 5-hour staleness and reveals: intended.
- The logo keeps the `center` behaviour; the left-logo branches, the divider and `hasLeftSection` / `hasRightSection` go if nothing else reads them.
- The 5-hour window options read Full / Gauge / Off. Stored values stay `full`, `bar`, `off`. Every place that says "Bar only" or "On" for this setting changes with it: popup choices, `i18n/en.json`, manifest labels and description, `docs/settings.md`, `controls.md`, glossary, the code comment in `SettingsPopup.qml`. ADR 0002 gets a dated amendment for the removed settings and the calm-stale rule; its older text is history and stays.
- `.bc-agent/conventions/validation.md` line about "after toggling Pace bars" is corrected.

### Test seams

- `tests/unit/Card.test.mjs`: `isDriver` over every reason value x Auto/pinned x shown/hidden x matching/non-matching window (a full table).
- `tests/unit/Visibility.test.mjs`: calm-stale as a full table over remembered `autoNeeded` (true, false, none) x age (under and over one hour, with the edge) x refresh failed x failed/error x inside/after wake grace; `monitorsSession` and pace flags without `showPace`.
- `tests/unit/Settings.test.mjs`, `SettingsLabels.test.mjs`, `RecordsReader.test.mjs`, `SettingsPopup.test.mjs`, `Design.test.mjs`, `tests/qml/shell.qml`: updated for the removed settings and new labels.
- Captures: `tests/qml/hover/shell.qml` gains cases for hoarding, mild, severe, cooked and a pinned provider; `tests/qml/panel-look/shell.qml` sets `shownOnBar` and a driver in `overview`.

## Notes

- Quota-left colours stay. The critique proposed plain numbers and the owner first accepted, then said on 2026-12-20 that colours conveying danger must not be weakened: a low level warns that agents may stop, which pace alone does not say.
- A 5-hour deficit keeps its warning colour during a Slacking or Hoarding week (owner, 2026-12-20).
- The owner removed pace-advice prose in commit f37fd37, hence emphasis and no sentence.
- Removing settings changes what marketplace users see: the owner approved it on 2026-12-20.
- No offscreen capture covers the bar pill or the brain icon; R2 is proven by unit tests and the live check.

## Steps

- [ ] R1: driver window emphasised. Done when `Card.isDriver` passes its table test; Overview and hover rows follow R1; `scripts/hover-look` and `scripts/panel-look` pass with the new cases and their PNGs show one emphasised row for each of hoarding, nudge, mild, severe and cooked and none for the pinned case. Out of scope: prose, glyphs, new colours, row order, changes to `Card.why` or `Card.blocker`.
- [ ] R2: calm stale reading stays off the bar. Blocked by: nothing. Done when the `Visibility` table test passes, the flag is written only from fresh layouts, ADR 0002 has the dated amendment and `docs/design/controls.md` and the glossary's stale wording state the rule. Out of scope: any brain-icon mark, changes to staleness rules in `Usage.js`, poll timing in `Refresh.js`, wake grace.
- [ ] R3: `showPace` and `iconPosition` removed and 5-hour options renamed. Blocked by: R2 (both edit `Visibility.js` and its tests). Done when `rg -n "showPace|iconPosition" --glob '!work/**' --glob '!docs/research/**' --glob '!docs/decisions/**'` finds only the leftover-keys test; `rg -n "Bar only"` outside `work/`, `docs/research/` and ADR history finds nothing; the unit tests named in Test seams and `scripts/qml-test` pass. Out of scope: other settings, stored values, migration code.
- [ ] Parent: quick gate, one full gate on the integrated tree, captures read by a fresh reviewer, push, plugin update, full Omarchy shell restart, journal check and a bar capture. Done when each has its evidence on the item's `Gate:` and `Review:` lines or in Outcome.

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| Full gate on the offload host (unknown) | 1 | one integrated tree | all three build steps | reviewer reads the captures |
| `scripts/hover-look` and `scripts/panel-look` (unknown) | 2 each | once by the builder, once on the integrated tree | with the quick gate | none |

## Outcome
