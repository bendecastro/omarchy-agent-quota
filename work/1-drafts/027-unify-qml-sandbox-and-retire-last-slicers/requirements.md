# Requirements: Unified QML sandbox staging and final slicer cleanup

## Problem Statement
Three QML scripts (`scripts/qml-test`, `scripts/panel-look`, `scripts/hover-look`) each maintain overlapping manual `cp` lists of root `.js` and `.qml` modules, so adding or renaming a module repeatedly requires patching multiple scripts. `OffscreenPanel.qml` is duplicated across `tests/qml/` and `tests/qml/panel-look/` and drifts whenever `KeyboardPanel` gains a property. `PanelCursor.js` and `SettingsPopup.qml` still pass an unused `displayOptions: []` parameter left over from removing `showPace`. Finally, two unit tests still regex-slice QML only for `RecordsReader.reloadUsage` (mocking `FileView`) and `SettingsPopup.qml`'s `editSettingsFile` button action.

## Solution
Provide one shared sandbox staging helper (`scripts/lib/qml-sandbox.sh`) and one shared `OffscreenPanel.qml` (`framed: bool`) used by all three QML scripts. Verify `RecordsReader.reloadUsage` against real temporary JSON files inside `tests/qml/shell.qml`, extract `Settings.editSettingsCommand(home)` for the `editSettingsFile` button, and remove the dead `displayOptions` parameter.

## User Stories
1. As a maintainer adding or renaming a root `.js` or `.qml` module, I want all three offscreen QML scripts to pick it up automatically without editing manual `cp` lists.
2. As a maintainer updating `KeyboardPanel` properties, I want one `OffscreenPanel.qml` shared by `qml-test` and `panel-look` so the two test doubles cannot drift.
3. As a maintainer, I want `RecordsReader.reloadUsage` verified against real `FileView` file reloads in `tests/qml/shell.qml` instead of regex-slicing `RecordsReader.qml` into a fake mock.
4. As a maintainer, I want the `editSettingsFile` launch command constructed by `Settings.editSettingsCommand(home)` and tested directly in `Settings.test.mjs`, retiring the `SettingsPopup.qml` button regex slice.
5. As a maintainer, I want the dead `displayOptions` parameter removed from `PanelCursor.js`, `SettingsPopup.qml`, and `PanelCursor.test.mjs`.

## Implementation Decisions
- **Shared sandbox helper (`scripts/lib/qml-sandbox.sh`):**
  - Stages root `*.js` and root `*.qml` excluding `BarWidget.qml` (never depends on a hardcoded module name list).
  - Supports replacing `^KeyboardPanel {` with `OffscreenPanel {` on the staged copy of `SettingsPopup.qml` (failing loudly if the substitution fails).
  - Symlinks `/usr/share/omarchy/shell/{Commons,Ui,services}` and repository `assets/`.
  - Accepts optional flags/args to generate `Labels.js` from `i18n/en.json` and copy theme files (`colors.toml`, `shell.toml`) from a chosen directory.
  - Scripts still own their `mktemp -d` under `${XDG_CACHE_HOME:-$HOME/.cache}` and `trap` cleanup so failed runs never leak temp folders.
- **One `tests/qml/OffscreenPanel.qml`:**
  - Add `property bool framed: false` and `BorderSurface` wrapper when `framed` is `true` (defaulting `false` for `qml-test`; `tests/qml/panel-look/shell.qml` sets `framed: true`).
  - Delete `tests/qml/panel-look/OffscreenPanel.qml`.
- **Real-file `RecordsReader.reloadUsage` test in `tests/qml/shell.qml`:**
  - `scripts/qml-test` creates a `usage/` directory inside its sandbox temp dir (cleaned automatically on exit), populates fixture JSON files for supported agents (including `agy.json` for Gemini and an invalid JSON file), and passes `USAGE_DIR` via environment variable (or default path inside `HOME`).
  - `tests/qml/shell.qml` instantiates `RecordsReader` with `usageDir: Quickshell.env("USAGE_DIR")` and checks: watching all supported providers, reloading only enabled agents, `onlyAgent` filter, `gemini` → `agy`, empty/invalid JSON handling, and `monitorSession` toggle reload.
  - Remove the `RecordsReader.qml` function slicer from `tests/unit/RecordsReader.test.mjs`, keeping the pure `Usage.js` freshness, burst-history, and multi-window tests as direct JS tests.
- **`Settings.editSettingsCommand(home)`:**
  - Returns `['omarchy-launch-editor', home + '/.config/omarchy/shell.json']`.
  - `SettingsPopup.qml`'s `editSettingsFile` button calls `Util.execArgv(Settings.editSettingsCommand(Quickshell.env("HOME")))` and `root.close()`.
  - Replace the regex-sliced button test in `tests/unit/SettingsPopup.test.mjs` with direct tests in `tests/unit/Settings.test.mjs` plus a lightweight `editSettingsFile` row check in `tests/qml/shell.qml`.
- **Remove dead `displayOptions`:**
  - Delete `for (var option of state.displayOptions) ...` from `PanelCursor.js`, `displayOptions: []` from `SettingsPopup.qml`, and any `displayOptions` fixture field in `tests/unit/PanelCursor.test.mjs`.

### State model
Not applicable (`State model: none` in `plan.md`): sandbox staging and `Settings.editSettingsCommand` are stateless, and the `RecordsReader` offscreen test checks existing `FileView` reload semantics on temporary files.

## Testing Decisions
- `bash -n scripts/lib/qml-sandbox.sh scripts/qml-test scripts/panel-look scripts/hover-look`.
- Confirm all three scripts (`scripts/qml-test`, `scripts/hover-look`, `scripts/panel-look`) run green and generate every expected PNG (`hover-look` 13 PNGs, `panel-look` 11 PNGs) while removing their temporary `sandbox` subdirs.
- Direct unit tests in `tests/unit/Settings.test.mjs` for `Settings.editSettingsCommand` (including paths with spaces) and `tests/unit/PanelCursor.test.mjs` updated without `displayOptions`.
- Confirm `rg "RecordsReader\\.qml|editSettingsFile.*onClicked" tests/unit/` finds zero QML regex slicing.
- Confirm `scripts/gate` passes all stages.

## Out of Scope
- `BarWidget.qml`/`ProviderItem.qml` slicing (`023-visibility-publish-seam`), sign-in slicing/greps (`024-signin-state-machine-and-view`), and card/update slicing (`025-card-view-model-and-structured-extralines`).
- Changes to `scripts/bar-look` (live shell restart check).
- Adding a live hover-card pointer activation check (still tracked in `work/0-ideas.md`).

## Further Notes
- Origin: `docs/research/2026-12-21-architecture-review/report.html` (Card 5 and minor cleanup note).
- Note: `scripts/qml-test` is invoked by `scripts/gate`; verify it fails non-zero when a check throws so errors cannot pass silently.
