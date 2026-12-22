# Requirements: Card view-model adapter and structured extraLines

## Problem Statement
`Card.js` currently exposes 11 tiny helper functions that `HoverCard.qml`, `SettingsPopup.qml` (Overview), and `UpdateLabel.qml` each reassemble independently. That low locality already caused drift fixes (Cooked label fallback colour on Hover card, update age hidden on fresh Failed refresh cards) and leaves real gaps (`HoverCard.qml` omits `!snapshot.error` on `cardWindows`/`cardExtraLines` while Overview checks it; Settings duplicates `Card.iconSize` inline). Both Hover card and Overview also regex-parse formatted `extraLines` strings with `/— 0% left\b/` even though `Usage.js` already knew `left === 0`. Because presentation logic sits in QML bindings, five card/update unit test blocks regex-slice QML files (six binding extractions plus one function extractor).

## Solution
Emit structured `{ text, exhausted }` entries from `Usage.js` `extraLines`, and deepen `Card.js` into two clean adapters: `Card.present(snapshot, { isAuto, overview, age, t, paceLabel })` for Hover card and Overview, and `Card.updateLine(snapshot, feedback, provider, { now, t, agentId, updateAge, hasStrings })` for `UpdateLabel.qml`. Both cards bind flat resolved fields while preserving their distinct 2-line vs 1-line layouts, and QML regex slices for cards and `UpdateLabel` are replaced with direct JS unit tests.

## User Stories
1. As an owner reading Hover card and Overview, I want both surfaces to agree on error hiding, blocker diagnosis, Cooked fallback colours, Grounded dimming, calm-percent softening, and exhausted scoped sub-limits by construction.
2. As an owner glancing at a fresh Failed refresh card, I want the update age visible on both Hover card and Overview while stale cards with windows avoid repeating the age already in the blocker line.
3. As a maintainer, I want `Usage.js` to emit structured `extraLines` (`{ text, exhausted }`) so no QML file regex-parses formatted display text.
4. As a maintainer, I want `UpdateLabel.qml`'s 10-second timer to call `Card.updateLine` instead of re-evaluating the entire card view-model on every tick.
5. As a maintainer, I want direct JS unit tests in `Card.test.mjs`, `RecordsReader.test.mjs`, and `Lifecycle.test.mjs` replacing the 5 card/update QML regex-sliced test blocks across `SettingsPopup.test.mjs` and `RecordsReader.test.mjs`.

## Implementation Decisions
- **Cross-JS dependency convention:**
  - Repository `.js` files never use `import`/`.import` (tests load them with bare `vm.runInContext`). Require injected sibling helpers explicitly (`paceLabel: Pace.label` into `Card.present`; `agentId: Usage.agentId` and `updateAge: Usage.updateAge` into `Card.updateLine`, with no duplicate fallback implementations) so `Card.js` introduces no new module-loading convention or duplicated logic.
- **Structured `extraLines` in `Usage.js`:**
  - Change each entry in `extraLines` from a string to `{ text, exhausted }` where `exhausted` is `left === 0`.
  - Keep `tooltip` as plain text by joining `data.extraLines.map(line => line.text)`.
  - Update JSDoc at `Usage.js:196` and `tests/unit/Usage.test.mjs` assertions accordingly.
- **Deep `Card.present(snapshot, { isAuto, overview, age, t, paceLabel })` in `Card.js`:**
  - Returns `{ degraded, setupAction, summaryText, windows, extraLines, credits }`.
  - `windows` is empty when `!snapshot || snapshot.error || !Array.isArray(snapshot.windows)` (fixing the missing `!snapshot.error` guard on Hover card).
  - `extraLines` is empty when `!snapshot || snapshot.error || !Array.isArray(snapshot.extraLines)`; each entry returns `{ text, exhausted, colorRole, opacity }` matching existing parity: `colorRole: exhausted ? 'urgent' : ''`, `opacity: degraded ? 0.6 : exhausted ? 1.0 : 0.65`.
  - Each window entry resolves `{ label, left, leftText, percentColorRole, percentOpacity, percentBold, labelOpacity, labelBold, driver, calmPercent, pace, paceLabel, paceColorRole, paceGaugeOpacity, paceLabelOpacity, paceVisible, paceLabelVisible, resetText, resetAtText, resetOpacity, blocked, dimmed }`, preserving existing per-surface parity:
    - **Hover card (`overview: false`):** percentages always bold (`percentOpacity: 1.0`, `percentBold: true`); with a driver, non-driver labels are regular at `0.65`, with no driver all non-blocked labels stay bold at `1.0`; `resetOpacity: blocked ? 0.85 : 0.65` applies to `"Resets in "` and `" · " + resetAtText` while the middle `resetText` duration stays at `1.0` opacity; `paceVisible: winPace !== null`; `paceGaugeOpacity: 1.0`; `paceLabelOpacity: 1.0`; `paceLabelVisible: paceLabel !== ''`.
    - **Overview (`overview: true`):** driver label bold at `1.0`, non-driver labels regular at `0.72` (blocked/degraded labels `1.0`); calm plain-colour percentages (`isCalmPercent`) regular at `0.72` (not double-dimmed when blocked/degraded), calm plain pace gauges/labels at `0.72`; `resetOpacity: blocked || degraded ? 0.85 : 0.7`; `paceVisible: winPace !== null || blocked` (with `paceGaugeOpacity: winPace !== null ? (calmPace ? 0.72 : 1.0) : 0` to hold column alignment, and `paceLabelOpacity: calmPace ? 0.72 : 1.0` so `Grounded` stays visible at `1.0` when `winPace === null`); `paceLabelVisible: paceLabel !== '' || (degraded && windows.some(w => w.left === 0))`.
    - **Both surfaces:** `isBlocked` shows `Grounded`, dims the row to `0.6`, and uses regular label weight; `Cooked` fallback colour uses `winPace ? winPace.color : win.color` when pace is null.
  - `summaryText` applies one rule: degraded → full blocker diagnosis (`primaryWindow` why line or status summary); fresh `setupAction !== ''` on Overview → `''` (button replaces prose); empty windows → `statusSummary`; otherwise `''`.
  - `credits` returns `{ visible, prefix, separator, expiry, expiryColorRole, fullText }` built via `resetCreditsText`.
- **Focused sibling `Card.updateLine(snapshot, feedback, provider, { now, t, agentId, updateAge, hasStrings })` in `Card.js`:**
  - Computes `age` internally using `updateAge(snapshot?.limitsFetchedAt, now)` and exposes `age` in its return value so `UpdateLabel.qml` keeps exporting `readonly property string age` for `HoverCard.qml` and `SettingsPopup.qml`.
  - Preserves every existing `UpdateLabel.qml` rule:
    - `hasStrings === false` (i.e. `!strings`) or `!shouldShow` returns `text: ''` (and `visible: false`).
    - `blockerShowsAge`: `!!(snapshot && snapshot.stale === true && Array.isArray(snapshot.windows) && snapshot.windows.length > 0 && age !== '')`.
    - `shouldShow`: `status !== '' || (!blockerShowsAge && (snapshot?.stale === true || snapshot?.failed === true || isOld))` where `isOld` is `>= 15 * 60000`.
    - `text`: `refresh.running` / `refresh.busy` / (`status === 'failed' && !snapshot?.failed` → `refresh.failed`) / (`status === 'skipped' || age === 'now'` → `refresh.justNow`) / (`age ? t('refresh.age', 'Updated %1 ago').replace('%1', age) : ''` — using `.replace('%1', age)` rather than Qt's `.arg()`).
    - `colorRole`: `status === 'failed' ? 'urgent' : status ? 'accent' : ''` (note: stays `'urgent'` even when `refresh.failed` text is suppressed on a `snapshot.failed` card).
    - `opacity`: `status ? 1 : 0.65`.
  - Returns `{ visible, text, age, colorRole, opacity, blockerShowsAge }` so `UpdateLabel.qml` stays a thin timer + `Text` adapter and never forces `Card.present` to re-run every 10 seconds.
- **Public exports & shim transition:**
  - Step 1 keeps old helper exports (`statusSummary`, `paceForWindow`, `isDriver`, `isBlocked`, `isCalmPercent`, `primaryWindow`, `why`, `blocker`) as shims so `scripts/gate` stays green between Step 1 and Step 2.
  - Step 2 migrates all QML and test callers (including `RecordsReader.test.mjs:196` `Card.why` and `:237` `Card.paceForWindow`) and removes the shims, leaving `Card.iconSize`, `Card.setupAction`, `Card.resetCreditsText`, `Card.present`, and `Card.updateLine` exported.
  - Reuse `Card.iconSize` inside `SettingsPopup.qml` Settings provider rows (removing the inline duplicate).
- **Docs updated in Step 2:**
  - Update `docs/design/controls.md` (naming `Card.present`/`Card.updateLine` instead of the retired micro-helper list) and `docs/design/theme.md` (structured `extraLines` instead of `— 0% left` string matching).

### State model
Not applicable (`State model: none` in `plan.md`): both `Card.present` and `Card.updateLine` are pure stateless transforms of their arguments.

## Testing Decisions
- Port and expand `tests/unit/Card.test.mjs` to test `Card.present` (both `overview: true` and `overview: false`, `error`, `stale`, `failed`, `setup`, `reauth`, `blockedByWeekly`, `isDriver`, `isCalmPercent`, `Cooked` fallback colour, Overview degraded-column alignment, structured `extraLines` with healthy exhausted `opacity: 1.0`) and `Card.updateLine` (`!strings`, fresh < 15m quiet, >= 15m age, stale with windows vs without windows, fresh failed keeps age and suppresses duplicate `refresh.failed` while keeping `colorRole: 'urgent'`, `status: 'skipped'`, and refresh status feedback).
- Update `tests/unit/Usage.test.mjs` for structured `extraLines` (`{ text, exhausted }`) and `tooltip`.
- Update `tests/unit/Lifecycle.test.mjs` card invariants to assert against `Card.present` (`w.calmPercent`, `w.driver`, and `card.summaryText`).
- Migrate `tests/unit/RecordsReader.test.mjs:196` (`Card.why`) and `:237` (`Card.paceForWindow`) to assert through `Card.present`.
- Delete the 5 card/update QML regex-sliced test blocks from `tests/unit/SettingsPopup.test.mjs` (Overview/Hover pace labels at `:24-33`, `Card.blocker(` ordering check at `:108-111` replaced with a `summaryText` placement check, Overview setup summary suppression at `:116`, HoverCard Cooked colour fallback at `:206`, UpdateLabel `blockerShowsAge` at `:220`, keeping pure `Pace.js` tests) and `tests/unit/RecordsReader.test.mjs:134` (`cardWindows` slice).
- Visually verify parity with `scripts/hover-look` and `scripts/panel-look` (especially `overview.png`, `overview-stale.png`, `overview-weekly-cooked.png`, `overview-setup.png`, and all hover cases).

## Out of Scope
- Changing visual styling, spacing, font sizes, or wording on Hover card, Overview, or `UpdateLabel` (outside fixing Hover card's missing `!snapshot.error` guard).
- `Visibility.js` publication (`023-visibility-publish-seam`) or `SignIn.js` (`024-signin-state-machine-and-view`).
- `SettingsPopup.qml` `editSettingsFile` command (`027-unify-qml-sandbox-and-retire-last-slicers`).
- `ProviderItem.qml` `labelColor` (handled by `023-visibility-publish-seam`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 3).
- Owner's grilling decision (2026-12-21): structured `extraLines: { text, exhausted }`, sibling `Card.updateLine`, and `labelRole` placed on `Visibility.js` (item `023`).
