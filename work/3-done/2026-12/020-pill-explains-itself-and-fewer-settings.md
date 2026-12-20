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
Plan review: pi reviewer (anthropic/claude-opus-5-5:medium) 2026-12-20, changes requested; both blocking findings and the recommended notes applied with the reviewer's wording, not re-read (attended build in the same session, checked again by the build review)
Rounds: 1 blocking review, 0 replans
Built by: pi · anthropic/claude-opus-5-5:medium
Reviewed by: pi · anthropic/claude-opus-5-5:medium
Gate: pass 2026-12-20 at e10ef05 (quick gate locally, full gate on the offload host)
Review: changes requested 2026-12-20 at 7f36c4e, docs only (stored-value examples on `docs/design/controls.md`); fixed in e10ef05, not re-read

## Requirements

Facts and file anchors: `~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/scout-020.md`. Choices marked "agent judgment" were made on 2026-12-20 from that evidence, not by the owner.

### R1. The window that made the pill appear is emphasised

- A window row is the driver when the provider is on Auto, `pillLayout.reason` is one of `hoarding`, `nudge`, `mild`, `severe`, `cooked`, and the row matches `pillLayout.driver` by `kind` and `index`. Pinned (On) providers, hidden providers, `stale`, `failed`, `error` and an empty reason have no driver. (Agent judgment: a pinned pill shows because the user chose On.)
- New pure helper `Card.isDriver(snap, win, isAuto)` returns that boolean; no data shape changes. The snapshot does not carry the mode, so callers pass it: the hover card passes `root.isAuto`, Overview passes `root.providerMode(modelData) === "auto"`, and `tests/qml/hover/shell.qml` sets `isAuto` on the `HoverCard` (true for the Auto cases, false for the pinned one). `Card.js` already uses the local name `driver` for `snap.windows[0]`; keep that code as it is and do not reuse it for this rule.
- Overview (`SettingsPopup.qml` window rows): the driver row's label is bold at opacity 1; other labels keep regular weight at 0.72.
- Hover card (`HoverCard.qml` window rows): when the card has a driver row, the other rows' labels drop to regular weight at opacity 0.65, so they differ in both weight and opacity; with no driver every label stays bold as today. Only labels change: whole rows are never dimmed, which would weaken danger colours and read as stale. (Agent judgment after plan review.)
- No new glyph, colour, word or row order. Quota-left colours and pace colours are untouched.

### R2. A calm stale reading stays off the bar

- On Auto, a stale reading does not show the question-mark pill when all of these hold (four conditions): the provider's last fresh layout in this shell run had `autoNeeded` false; the reading is less than one hour old (`0 <= now - fetchedAt < hour`, the exact complement of the `age >= hour` staleness rule in `Usage.js`); no window in the stale reading has `left === 0`; the last refresh of that agent did not fail (`RefreshState.shared.history[agent]?.failed` is not true). Otherwise the question mark shows as today. Failed and error readings always keep it. The wake grace rule is unchanged.
- Why these conditions: the common case is a 5-hour window that reset after the last fetch (`Usage.js` expired-window rule), which the next poll repairs within minutes. A collector that stopped or a broken login must still surface: a failing refresh shows at once, and anything else shows after an hour. (Agent judgment, following the owner's rule that danger must stay visible.)
- No mark on the brain icon. The draft asked for one; dropped as agent judgment because the hidden state repairs itself, needs no action, and is bounded by the hour; the brain icon also appears only when no pill is shown (`BarWidget.qml`: `visible: root.visibleProviderCount === 0`), so it could not carry the mark beside visible pills without taking the slot the rule frees. The critique allowed "on the existing brain icon or in Overview", and Overview already says Stale. The hover card and Overview still say Stale. The owner can ask for the mark back.
- Memory: `RefreshState.js` gains a per-provider map of the last fresh `autoNeeded`, written where `BarWidget.qml` builds the layout, whenever the usage passed to `Visibility.layout` has `!stale && !failed && !error`, whatever the provider's mode (a pinned provider never gets a question layout, and a stale reading has its paces cleared, so writing from any non-question layout would store "calm" from stale data). `Visibility.layout` receives the remembered value and the refresh-failed flag as plain arguments or snapshot fields, so it stays pure. With nothing remembered, the question mark shows.
- A calm stale provider counts as hidden for the brain fallback and reads "Auto · hidden" in Overview like any other hidden provider.

### R3. Two settings go, one is renamed

- `showPace` and `iconPosition` are removed from `Settings.js`, `manifest.json` (defaults and schema), `i18n/en.json`, `docs/settings.md`, `docs/design/controls.md`, QML and tests. Leftover keys in `shell.json` are ignored without error (`Settings.read` reads only known fields); a unit test pins that.
- Pace gauges always show on a visible pill when the window has a pace. `monitorsSession` becomes `sessionMode !== 'off'`. A user who had Bar only with Pace bars off now gets 5-hour staleness and reveals: intended.
- The logo keeps the `center` behaviour; the left-logo branches, the divider and `hasLeftSection` / `hasRightSection` go if nothing else reads them.
- The 5-hour window options read Full / Gauge / Off. Stored values stay `full`, `bar`, `off`. Every place that says "Bar only" or "On" for this setting changes with it: popup choices, `i18n/en.json`, manifest labels and description, `docs/settings.md`, `controls.md`, glossary, the code comment in `SettingsPopup.qml`. ADR 0002 gets a dated amendment for the removed settings and the calm-stale rule; its older text is history and stays.
- `.bc-agent/conventions/validation.md` line about "after toggling Pace bars" is corrected.

### Test seams

- `tests/unit/Card.test.mjs`: `isDriver` over every reason value x Auto/pinned x shown/hidden x matching/non-matching window (a full table).
- `tests/unit/Visibility.test.mjs`: calm-stale as a full table over remembered `autoNeeded` (true, false, none) x age (negative, under and over one hour, with the edge) x a window at `left === 0` x refresh failed x failed/error x inside/after wake grace; `monitorsSession` and pace flags without `showPace`.
- `tests/unit/Settings.test.mjs`, `SettingsLabels.test.mjs`, `SettingsReference.test.mjs`, `PanelCursor.test.mjs` (fixture key), `RecordsReader.test.mjs`, `SettingsPopup.test.mjs`, `Design.test.mjs`, `tests/qml/shell.qml` (its separator test loops over `iconPosition` and is rewritten for the one layout): updated for the removed settings and new labels.
- Captures: `tests/qml/hover/shell.qml` gains cases for hoarding, mild, severe, cooked and a pinned provider (the existing nudge case covers nudge once `isAuto` is set); `tests/qml/panel-look/shell.qml` sets `shownOnBar` and a driver in `overview`.

## Notes

- Quota-left colours stay. The critique proposed plain numbers and the owner first accepted, then said on 2026-12-20 that colours conveying danger must not be weakened: a low level warns that agents may stop, which pace alone does not say.
- A 5-hour deficit keeps its warning colour during a Slacking or Hoarding week (owner, 2026-12-20).
- The owner removed pace-advice prose in commit f37fd37, hence emphasis and no sentence.
- Removing settings changes what marketplace users see: the owner approved it on 2026-12-20.
- No offscreen capture covers the bar pill or the brain icon; R2 is proven by unit tests and the live check.

## Steps

- [x] R1: driver window emphasised. Done when `Card.isDriver` passes its table test; Overview and hover rows follow R1; `scripts/hover-look` and `scripts/panel-look` pass with the new cases and their PNGs show one emphasised row for each of hoarding, nudge, mild, severe and cooked and none for the pinned case. Out of scope: prose, glyphs, new colours, row order, changes to `Card.why` or `Card.blocker`.
- [x] R2: calm stale reading stays off the bar. Blocked by: nothing. Done when the `Visibility` table test passes, the flag is written only from usage that is not stale, failed or error, ADR 0002 has the dated amendment and `docs/design/controls.md` and the glossary's stale wording state the rule. Out of scope: any brain-icon mark, changes to staleness rules in `Usage.js`, poll timing in `Refresh.js`, wake grace.
- [x] R3: `showPace` and `iconPosition` removed and 5-hour options renamed. Blocked by: R1, R2 (shared files: `Visibility.js`, `SettingsPopup.qml`, the hover and panel-look fixtures). Done when `rg -n "showPace|iconPosition" --glob '!work/**' --glob '!docs/research/**' --glob '!docs/decisions/**'` finds only the leftover-keys test; `rg -n "Bar only"` outside `work/`, `docs/research/` and `docs/decisions/` finds nothing; `docs/settings.md` prose and examples match; the unit tests named in Test seams and `scripts/qml-test` pass. Out of scope: other settings, stored values, migration code.
- [x] Parent: quick gate, one full gate on the integrated tree, captures read by a fresh reviewer, push, plugin update, full Omarchy shell restart, journal check and a bar capture. Done when each has its evidence on the item's `Gate:` and `Review:` lines or in Outcome.

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| Full gate on the offload host (unknown) | 1 | one integrated tree | all three build steps | reviewer reads the captures |
| `scripts/hover-look` and `scripts/panel-look` (unknown) | 2 each | once by the builder, once on the integrated tree | with the quick gate | none |

## Outcome

Built in three commits and live on the owner's bar at e10ef05. The hover card and Overview emphasise the window that made an Auto pill appear, by label weight and opacity only. A calm stale reading stays off the bar for under an hour unless its refresh failed or a window is at 0%. The Pace bars and Provider logo settings are gone and the 5-hour window options read Full / Gauge / Off.

Checked: unit tables for both rules, offscreen hover and panel captures read by a reviewer who had not seen the UI (`~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/captures-020/`), and a bar capture after a full shell restart showing the centred-logo pill with no QML errors in the journal. Not checked live: the hover card on the real bar, and a calm stale reading staying hidden (it needs a window to reset between two polls). The reviewer noted the emphasis shows which row matters but does not say why; a new user has to learn it. The brain-icon mark from the draft was not built (see Requirements R2); the owner was told and can ask for it.
