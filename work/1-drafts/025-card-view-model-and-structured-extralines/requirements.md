# Requirements: Card view-model adapter and structured extraLines

## Problem Statement
`Card.js` currently exposes 11 tiny helper functions that `HoverCard.qml`, `SettingsPopup.qml` (Overview), and `UpdateLabel.qml` each reassemble independently. That low locality already caused drift fixes (Cooked label fallback colour on Hover card, update age hidden on fresh Failed refresh cards) and leaves real gaps (`HoverCard.qml` omits `!snapshot.error` on `cardWindows`/`cardExtraLines` while Overview checks it; Settings duplicates `Card.iconSize` inline). Both Hover card and Overview also regex-parse formatted `extraLines` strings with `/— 0% left\b/` even though `Usage.js` already knew `left === 0`. Because presentation logic sits in QML bindings, seven unit test assertions regex-slice QML files.

## Solution
Emit structured `{ text, exhausted }` entries from `Usage.js` `extraLines`, and deepen `Card.js` into two clean adapters: `Card.present(snapshot, { isAuto, overview, age, t })` for Hover card and Overview, and `Card.updateLine(snapshot, feedback, provider, age, now, t)` for `UpdateLabel.qml`. Both cards bind flat resolved fields while preserving their distinct 2-line vs 1-line layouts, and QML regex slices for cards and `UpdateLabel` are replaced with direct JS unit tests.

## User Stories
1. As an owner reading Hover card and Overview, I want both surfaces to agree on error hiding, blocker diagnosis, Cooked fallback colours, Grounded dimming, calm-percent softening, and exhausted scoped sub-limits by construction.
2. As an owner glancing at a fresh Failed refresh card, I want the update age visible on both Hover card and Overview while stale cards with windows avoid repeating the age already in the blocker line.
3. As a maintainer, I want `Usage.js` to emit structured `extraLines` (`{ text, exhausted }`) so no QML file regex-parses formatted display text.
4. As a maintainer, I want `UpdateLabel.qml`'s 10-second timer to call `Card.updateLine` instead of re-evaluating the entire card view-model on every tick.
5. As a maintainer, I want direct JS unit tests in `Card.test.mjs` and `Lifecycle.test.mjs` replacing the 7 card/update QML regex slices across `SettingsPopup.test.mjs` and `RecordsReader.test.mjs`.

## Implementation Decisions
- **Structured `extraLines` in `Usage.js`:**
  - Change each entry in `extraLines` from a string to `{ text, exhausted }` where `exhausted` is `left === 0`.
  - Keep `tooltip` as plain text by joining `data.extraLines.map(line => line.text)`.
  - Update `tests/unit/Usage.test.mjs` assertions accordingly.
- **Deep `Card.present(snapshot, { isAuto, overview, age, t })` in `Card.js`:**
  - Returns `{ degraded, setupAction, summaryText, windows, extraLines, credits }`.
  - `windows` is empty when `!snapshot || snapshot.error || !Array.isArray(snapshot.windows)` (fixing the missing `!snapshot.error` guard on Hover card).
  - `extraLines` is empty when `!snapshot || snapshot.error || !Array.isArray(snapshot.extraLines)`; each entry returns `{ text, exhausted, colorRole, opacity }` (using `'urgent'` when `exhausted`, dimmed to `0.6` when `degraded`, `0.65` otherwise).
  - Each window entry resolves `{ label, left, leftText, percentColorRole, percentOpacity, percentBold, labelOpacity, labelBold, pace, paceLabel, paceColorRole, paceOpacity, paceVisible, resetText, resetAtText, resetOpacity, blocked, dimmed }`, encapsulating:
    - `isDriver` emphasis (bold at full opacity on driver; regular 0.72 Overview / 0.65 Hover when non-driver with a driver on Hover).
    - `isBlocked` (`Grounded` label, dimmed row `0.6`, hidden gauge on Hover and placeholder invisible gauge column on Overview).
    - `isCalmPercent` (Overview regular weight `0.72` opacity on calm plain-colour percentages and calm plain pace gauges/labels; Hover keeps percentages bold).
    - `Cooked` fallback colour (`winPace ? winPace.color : win.color`) when pace is null.
  - `summaryText` applies one rule: degraded → full blocker diagnosis (`primaryWindow` why line or status summary); fresh `setupAction !== ''` on Overview → `''` (button replaces prose); empty windows → `statusSummary`; otherwise `''`.
  - `credits` returns `{ visible, prefix, separator, expiry, expiryColorRole, fullText }` built via `resetCreditsText`.
- **Focused sibling `Card.updateLine(snapshot, feedback, provider, age, now, t)` in `Card.js`:**
  - Absorbs `UpdateLabel.qml`'s `blockerShowsAge`, 15-minute quiet rule, `refresh.running`/`refresh.busy`/`refresh.failed`/`refresh.justNow`/`refresh.age` wording, colour role (`'urgent'`, `'accent'`, or `''`), and opacity (`1` or `0.65`).
  - Returns `{ visible, text, colorRole, opacity, blockerShowsAge }` so `UpdateLabel.qml` stays a thin timer + `Text` adapter and never forces `Card.present` to re-run every 10 seconds.
- **Public exports retained (settled grilling decision):**
  - Keep `Card.iconSize`, `Card.setupAction`, `Card.resetCreditsText`, `Card.present`, and `Card.updateLine` exported; fold the remaining presentation micro-helpers (`statusSummary`, `paceForWindow`, `isDriver`, `isBlocked`, `isCalmPercent`, `primaryWindow`, `why`, `blocker`) inside `Card.js`.
  - Reuse `Card.iconSize` inside `SettingsPopup.qml` Settings provider rows (removing the inline duplicate).
- **Caller updates:**
  - Update `tests/unit/Lifecycle.test.mjs` exhaustive matrix assertions from `Card.isCalmPercent`/`Card.isDriver`/`Card.blocker` to `Card.present`.

### State model
Not applicable (`State model: none` in `plan.md`): both `Card.present` and `Card.updateLine` are pure stateless transforms of their arguments.

## Testing Decisions
- Port and expand `tests/unit/Card.test.mjs` to test `Card.present` (both `overview: true` and `overview: false`, `error`, `stale`, `failed`, `setup`, `reauth`, `blockedByWeekly`, `isDriver`, `isCalmPercent`, `Cooked` fallback colour, structured `extraLines`) and `Card.updateLine` (fresh < 15m quiet, >= 15m age, stale with windows vs without windows, fresh failed keeps age, refresh status feedback).
- Update `tests/unit/Usage.test.mjs` for structured `extraLines` (`{ text, exhausted }`) and `tooltip`.
- Update `tests/unit/Lifecycle.test.mjs` card invariants to assert against `Card.present`.
- Delete the 7 card/update QML regex-sliced tests from `tests/unit/SettingsPopup.test.mjs` (Overview/Hover pace labels, Overview setup summary suppression, HoverCard Cooked colour fallback, UpdateLabel `blockerShowsAge`, plus keeping the pure `Pace.js` tests) and `tests/unit/RecordsReader.test.mjs` (`cardWindows` slice).
- Visually verify parity with `scripts/hover-look` and `scripts/panel-look` (especially `overview.png`, `overview-stale.png`, `overview-weekly-cooked.png`, `overview-setup.png`, and all hover cases).

## Out of Scope
- Changing visual styling, spacing, font sizes, or wording on Hover card, Overview, or `UpdateLabel` (outside fixing Hover card's missing `!snapshot.error` guard).
- `Visibility.js` publication (`023-visibility-publish-seam`) or `SignIn.js` (`024-signin-state-machine-and-view`).
- `SettingsPopup.qml` `editSettingsFile` command (`027-unify-qml-sandbox-and-retire-last-slicers`).
- `ProviderItem.qml` `labelColor` (handled by `023-visibility-publish-seam`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 3).
- Owner's grilling decision (2026-12-21): structured `extraLines: { text, exhausted }`, sibling `Card.updateLine`, and `labelRole` placed on `Visibility.js` (item `023`).
