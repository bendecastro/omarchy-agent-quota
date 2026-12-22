# Requirements: Unified QML sandbox staging and final slicer cleanup

## Problem Statement
Three QML scripts (`scripts/qml-test`, `scripts/panel-look`, `scripts/hover-look`) each maintain overlapping manual `cp` lists of root `.js` and `.qml` modules, so adding or renaming a module repeatedly requires patching multiple scripts. `OffscreenPanel.qml` is duplicated across `tests/qml/` and `tests/qml/panel-look/` and drifts whenever `KeyboardPanel` gains a property. `PanelCursor.js` and `SettingsPopup.qml` still pass an unused `displayOptions: []` parameter left over from removing `showPace`. Finally, two unit tests still regex-slice QML only for `RecordsReader.qml` (three tests in `RecordsReader.test.mjs`) and `SettingsPopup.qml`'s `editSettingsFile` button action.

## Solution
Provide one shared sandbox staging helper (`scripts/lib/qml-sandbox.sh`) and one shared `OffscreenPanel.qml` (`framed: bool`) used by all three QML scripts. Verify `RecordsReader.reloadUsage` against real temporary JSON files inside `tests/qml/shell.qml`, migrate/retire the other two `RecordsReader.qml` slicer tests, extract `Settings.editSettingsCommand(home)` for the `editSettingsFile` button, and remove the dead `displayOptions` parameter.

## User Stories
1. As a maintainer adding or renaming a root `.js` or `.qml` module, I want all three offscreen QML scripts to pick it up automatically without editing manual `cp` lists.
2. As a maintainer updating `KeyboardPanel` properties, I want one `OffscreenPanel.qml` shared by `qml-test` and `panel-look` so the two test doubles cannot drift.
3. As a maintainer, I want `RecordsReader.reloadUsage` verified against real `FileView` file reloads in `tests/qml/shell.qml` instead of regex-slicing `RecordsReader.qml` into a fake mock.
4. As a maintainer, I want the `editSettingsFile` launch command constructed by `Settings.editSettingsCommand(home)` and tested directly in `Settings.test.mjs`, retiring the `SettingsPopup.qml` button regex slice.
5. As a maintainer, I want the dead `displayOptions` parameter removed from `PanelCursor.js`, `SettingsPopup.qml`, and `PanelCursor.test.mjs`.

## Implementation Decisions
- **Shared sandbox helper (`scripts/lib/qml-sandbox.sh`):**
  - Stages root `*.js` and root `*.qml` excluding `BarWidget.qml` (no hardcoded module name list).
  - Stages `SettingsPopup.qml` (rewriting `^KeyboardPanel {` → `OffscreenPanel {` and failing loudly if the substitution fails) and `tests/qml/OffscreenPanel.qml` ONLY when panel rewriting is requested, so `scripts/hover-look` does not receive an unrewritten `SettingsPopup.qml` referencing `KeyboardPanel`.
  - Symlinks `/usr/share/omarchy/shell/{Commons,Ui,services}` and repository `assets/`.
  - Accepts optional flags/args to generate `Labels.js` from `i18n/en.json` and copy theme files (`colors.toml`, `shell.toml`) from a chosen directory.
  - Scripts still own their `mktemp -d` under `${XDG_CACHE_HOME:-$HOME/.cache}` and `trap` cleanup so failed runs never leak temp folders.
  - `scripts/qml-test` keeps its `grep -F 'PASS SettingsPopup'` check because `tests/qml/shell.qml` catches exceptions and calls `Qt.quit()` (exit 0).
- **One `tests/qml/OffscreenPanel.qml`:**
  - Add `property bool framed: false` (defaulting `false` for `qml-test`; `tests/qml/panel-look/shell.qml` sets `framed: true`).
  - Import `qs.Commons` and `qs.Ui` (already required by `scripts/qml-test`).
  - Keep `BorderSurface` (`objectName: "panelCard"`) **always mounted** so `contentHolder` (`default property alias contentItem: contentHolder.children`) is never hidden when `framed: false` and `findSurface()` in `tests/qml/panel-look/shell.qml` keeps finding `panelCard`; toggle `color`, `borderSpec` (`Border.none()` when unframed), `padding`, `width`, `height`, and `anchors.margins` by `framed`.
  - Delete `tests/qml/panel-look/OffscreenPanel.qml`.
- **Real-file `RecordsReader.reloadUsage` test in `tests/qml/shell.qml` and retirement of all three `RecordsReader.qml` slicer tests:**
  - `scripts/qml-test` creates a `usage/` directory inside its sandbox temp dir (cleaned automatically on exit), pre-creates distinct fixture JSON files across providers (valid JSON, `agy.json` for Gemini, empty file, invalid JSON) — avoiding any mid-test shell spawn under `env -i PATH="$tmp"` — and passes `USAGE_DIR` with a **trailing `/`** (since `RecordsReader.qml` concatenates `root.usageDir + Usage.agentId(modelData) + ".json"` with no slash separator).
  - `tests/qml/shell.qml` uses a **dedicated** `RecordsReader` instance with its own `paceHistory` (separate from `testSharedHistory()`'s `reader` and `history` so `onLoaded` never collides with `testSharedHistory()`) to verify: watching all supported providers, reloading only enabled agents, `onlyAgent` filter, `gemini` → `agy`, empty/invalid JSON handling, and `monitorSession` toggle reload.
  - In `tests/unit/RecordsReader.test.mjs`, remove all three `load('RecordsReader.qml', ...)` uses:
    1. line 15 (`reloadUsage`): migrated to the offscreen test (keep valid→invalid reload handling coverage via direct `Usage.snapshotFromText` assertions in JS).
    2. line 154 (monitored-session freshness): migrated to direct `Usage.snapshot` calls.
    3. line 174 (successive reads append to pace history): retired as duplicate of `testSharedHistory()` in `tests/qml/shell.qml`.
- **`Settings.editSettingsCommand(home)`:**
  - Returns `['omarchy-launch-editor', home + '/.config/omarchy/shell.json']`.
  - `SettingsPopup.qml`'s `editSettingsFile` button calls `Util.execArgv(Settings.editSettingsCommand(Quickshell.env("HOME")))` and `root.close()`.
  - Replace the regex-sliced button test in `tests/unit/SettingsPopup.test.mjs` with direct tests in `tests/unit/Settings.test.mjs` (including paths with spaces); `tests/qml/shell.qml`'s `testRowOrder` already verifies row presence/order without trying to exec an editor under `env -i PATH="$tmp"`.
- **Remove dead `displayOptions`:**
  - Delete `for (var option of state.displayOptions) ...` from `PanelCursor.js`, `displayOptions: []` from `SettingsPopup.qml`, and `displayOptions` usage from `tests/unit/PanelCursor.test.mjs` (fixture at line 58, layout test at lines 62–71, and vertical-move test at lines 128–144).

### State model
Not applicable (`State model: none` in `plan.md`): sandbox staging and `Settings.editSettingsCommand` are stateless, and the `RecordsReader` offscreen test checks existing `FileView` reload semantics on temporary files.

## Testing Decisions
- `bash -n scripts/lib/qml-sandbox.sh scripts/qml-test scripts/panel-look scripts/hover-look`.
- Confirm all three scripts (`scripts/qml-test`, `scripts/hover-look`, `scripts/panel-look`) run green and generate every expected PNG (`hover-look` 13 PNGs, `panel-look` 11 PNGs) while removing their temporary `sandbox` subdirs.
- Direct unit tests in `tests/unit/Settings.test.mjs` for `Settings.editSettingsCommand` (including paths with spaces), `tests/unit/RecordsReader.test.mjs` (`Usage.snapshot` / `Usage.snapshotFromText`), and `tests/unit/PanelCursor.test.mjs` updated without `displayOptions`.
- Confirm `rg "RecordsReader\\.qml|editSettingsFile.*onClicked" tests/unit/` finds zero QML regex slicing.
- Confirm `scripts/gate` passes all stages and fails when a check in `tests/qml/shell.qml` throws.

## Out of Scope
- `BarWidget.qml`/`ProviderItem.qml` slicing (`023-visibility-publish-seam`), sign-in slicing/greps (`024-signin-state-machine-and-view`), and card/update slicing (`025-card-view-model-and-structured-extralines`).
- Changes to `scripts/bar-look` (live shell restart check).
- Adding a live hover-card pointer activation check (still tracked in `work/0-ideas.md`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 5 and minor cleanup note).
- Note: `scripts/qml-test` is invoked by `scripts/gate`; verify it fails non-zero when a check throws so errors cannot pass silently.
