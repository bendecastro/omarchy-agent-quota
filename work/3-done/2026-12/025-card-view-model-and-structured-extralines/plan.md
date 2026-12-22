# Deepen Card.js into a card view-model adapter and structure extraLines

Why: HoverCard, Overview, and UpdateLabel reassemble 11 small Card.js helpers and regex-parse extraLines strings, causing card drift and 5 QML regex-sliced tests.
Done when: Usage.js emits structured extraLines, Card.present and Card.updateLine drive HoverCard, Overview, and UpdateLabel, and all 5 card/update QML regex-sliced tests are replaced by direct JS tests.
Stage: next
Blocked by: nothing
Kind: architecture
Changes UI: Hover card hides windows and extra lines on record error snapshots, matching Overview
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Eliminates Hover/Overview drift, duplicate /— 0% left\b/ regexes, and 5 QML regex-sliced test blocks (6 binding extractions) → deepen Card.js and structure Usage.js extraLines rather than adding a new presentation layer.
State model: none, pure stateless transform from Usage snapshot and surface options to card/update view models; UpdateLabel's 10-second timer only supplies current now
Plan review: research subagent (Plan Re-Reviewer Card), approved (round 3)

## Steps

- [x] Structure Usage.js extraLines and add Card.present and Card.updateLine with unit tests (keeping old exports as shims). Blocked by: none. User stories covered: 1, 2, 3, 4. Change `Usage.js` to emit `extraLines: Array<{ text: string, exhausted: boolean }>` (updating `tooltip` generation, JSDoc at `Usage.js:196`, and `tests/unit/Usage.test.mjs`). Implement `Card.present(snapshot, { isAuto, overview, age, t, paceLabel })` and `Card.updateLine(snapshot, feedback, provider, { now, t, agentId, updateAge, hasStrings })` in `Card.js` (requiring injected sibling helpers—no `.import` in JS files and no duplicate fallback copies—keeping the old micro-helpers exported as shims during this step so `HoverCard.qml`, `SettingsPopup.qml`, `RecordsReader.test.mjs`, and `scripts/gate` remain green). Add unit tests in `tests/unit/Card.test.mjs` (new assertions watched failing first) and migrate `tests/unit/Lifecycle.test.mjs` card assertions (`isCalmPercent` → `w.calmPercent`, `isDriver` → `w.driver`, `blocker` → `card.summaryText`; loading `Pace.js` for the required `paceLabel` injection) to assert through `Card.present`. Done when `scripts/gate` passes (including `Usage.test.mjs`, `Card.test.mjs`, and `Lifecycle.test.mjs`). Out of scope: QML wiring and removing shims.
  Review: approved by bc-drain-reviewer 2026-12-22 (Spec and Standards; 2 Minor notes for Step 2)
  Gate: pass node --test tests/unit/Usage.test.mjs tests/unit/Card.test.mjs tests/unit/Lifecycle.test.mjs tests/unit/RecordsReader.test.mjs && scripts/qml-test at ed98354 2026-12-22
- [x] Wire HoverCard, Overview, Settings iconSize, and UpdateLabel to Card.present and Card.updateLine; remove shims and old test slices. Blocked by: Structure Usage.js extraLines and add Card.present and Card.updateLine with unit tests (keeping old exports as shims). User stories covered: 1, 2, 3, 4, 5. Update `HoverCard.qml`, `SettingsPopup.qml` (Overview card plus reusing `Card.iconSize` in Settings provider rows), and `UpdateLabel.qml` (still exposing `age` for `Card.present` callers) to bind flat fields from `Card.present` / `Card.updateLine`; fix `HoverCard.qml`'s missing `!snapshot.error` guard via `Card.present`; delete both `/— 0% left\b/` regexes; remove the folded `Card.js` shims (keeping `iconSize`, `setupAction`, `resetCreditsText`, `present`, `updateLine`); migrate `tests/unit/RecordsReader.test.mjs:196` (`Card.why`) and `:237` (`Card.paceForWindow`) to `Card.present` (loading `Pace.js` for the required `paceLabel` injection); remove the 5 card/update QML regex-sliced test blocks (`tests/unit/SettingsPopup.test.mjs:24-33,108-111,116,206,220` and `tests/unit/RecordsReader.test.mjs:134`, keeping the pure `Pace.js` tests); update `docs/design/controls.md` and `docs/design/theme.md` to name `Card.present`/`Card.updateLine` and structured `extraLines`. Done when `scripts/gate`, `scripts/hover-look`, and `scripts/panel-look` pass with visually confirmed parity. Out of scope: `SignIn.js` (`024-signin-state-machine-and-view`), `ProviderItem.qml` `labelColor` (`023-visibility-publish-seam`), and `editSettingsFile` (`027-unify-qml-sandbox-and-retire-last-slicers`).
  Review: changes requested by bc-drain-reviewer 2026-12-22 (round 1: Spec approved; Standards required restoring direct Pace.label test coverage)
  Review: approved by bc-drain-reviewer 2026-12-22 (round 2: Spec and Standards)
  Gate: pass node --test tests/unit/Card.test.mjs (23/23) with carried-forward 86/86 unit + qml-test + hover-look (13 PNGs) + panel-look (11 PNGs) at 713129b 2026-12-22

## Schedule: no slow steps

## Notes

- Shared files: `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `023`, `024`, `027`), `tests/unit/RecordsReader.test.mjs` (with `023`, `027`), `tests/unit/Lifecycle.test.mjs` (with `023`), and `docs/design/controls.md` (with `026`).
- `tests/unit/SettingsPopup.test.mjs:230` (`ProviderItem.qml` `labelColor` slice) belongs to `023-visibility-publish-seam`, not this item; actual card/update slices here are 5 test blocks (6 binding regex extractions + the `function` extractor).
- `tests/unit/SettingsPopup.test.mjs:108-111` checks `hover.indexOf('Card.blocker(') > 0 && < repeaterIndex`; replace that check to assert `summaryText` renders above `cardWindows` (or via `HoverCard` structure check without `Card.blocker`).
- Closeout integration review (`4896fb3`, Run 1 combined tree): `approved` by `bc-drain-reviewer` (`findings: []`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 3).

## Outcome

Landed locally on `main` (unpushed, local-only single-driver drain `2026-12-22-run1`):
- Step 1 (`713129b`): structured `Usage.js` `extraLines: { text, exhausted }` and added `Card.present` / `Card.updateLine` with unit tests and kept shims.
- Step 2 (`d10eb44`): wired `HoverCard.qml`, `SettingsPopup.qml` (Overview + `Card.iconSize`), and `UpdateLabel.qml` (direct `colorRole` mapping, exposed `age`); removed 8 `Card.js` shims, `/— 0% left\b/` regexes, and 5 QML regex-sliced test blocks; restored direct JS `Pace.label` tests in `tests/unit/Card.test.mjs`; updated `docs/design/controls.md` and `docs/design/theme.md`.
- Batch gate (`4896fb3`, tree `d91af1af`): `scripts/gate` pass (170/170 unit + `qml` + `privacy` + `json`), `scripts/hover-look` pass (13 PNGs, clean), `scripts/panel-look` pass (11 PNGs, clean).
- Closeout integration review: `approved` (`findings: []`).
- Deferred post-push: `scripts/bar-look` live check and visual review of regenerated PNGs.
