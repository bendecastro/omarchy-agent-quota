# Unify offscreen QML sandbox staging and retire remaining QML slicers

Why: Three QML scripts duplicate file-copy lists and OffscreenPanel.qml, PanelCursor keeps dead displayOptions, and two unit tests still regex-slice QML.
Done when: One sandbox staging helper and one OffscreenPanel.qml serve all three QML scripts, RecordsReader.reloadUsage runs offscreen on real files, editSettingsFile uses Settings.js, and displayOptions is gone.
Stage: next
Blocked by: nothing
Kind: architecture
Source: improve-codebase-architecture (docs/research/2026-12-21-architecture-review/report.html)
Planned: bc-draft-to-ready 2026-12-21
Dependencies: none new
Planned by: antigravity · gemini-neon:high
Weight: Removes 3 duplicated file manifests, a duplicate OffscreenPanel.qml, dead PanelCursor displayOptions, and the final two QML regex slicers → one scripts/lib/qml-sandbox.sh helper, one OffscreenPanel.qml, and real-file RecordsReader testing in tests/qml/shell.qml.
State model: none, sandbox staging and Settings.editSettingsCommand are stateless; RecordsReader offscreen test exercises existing FileView reload behaviour on temporary files
Plan review: pending

## Steps

- [ ] Unify QML sandbox staging and OffscreenPanel.qml across all three QML scripts. Blocked by: none. User stories covered: 1, 2. Create `scripts/lib/qml-sandbox.sh` staging root `*.js` and root `*.qml` (excluding `BarWidget.qml`, substituting `OffscreenPanel {` for `KeyboardPanel {` on `SettingsPopup.qml` when requested), symlinking `/usr/share/omarchy/shell/{Commons,Ui,services}` and `assets/`, and optionally writing `Labels.js` and copying theme files. Add `property bool framed: false` to `tests/qml/OffscreenPanel.qml`, delete `tests/qml/panel-look/OffscreenPanel.qml`, and update `scripts/qml-test`, `scripts/panel-look`, and `scripts/hover-look` to use the helper. Done when `bash -n scripts/lib/qml-sandbox.sh scripts/qml-test scripts/panel-look scripts/hover-look`, `scripts/qml-test`, `scripts/hover-look`, and `scripts/panel-look` all pass and leave no stray sandbox directories. Out of scope: JS/QML test migrations.
- [ ] Move RecordsReader.reloadUsage test offscreen, extract editSettingsCommand, and remove dead displayOptions. Blocked by: Unify QML sandbox staging and OffscreenPanel.qml across all three QML scripts. User stories covered: 3, 4, 5. Add real-file `reloadUsage` verification (using temp JSON files inside the sandbox directory, covering enabled subset, `onlyAgent`, `gemini` → `agy`, invalid/empty JSON, and `monitorSession`) to `tests/qml/shell.qml` and remove `RecordsReader.qml` function slicing from `tests/unit/RecordsReader.test.mjs` (keeping pure `Usage.js` freshness/pace-history tests as direct JS tests). Add `Settings.editSettingsCommand(home)` in `Settings.js`, call it from `SettingsPopup.qml`'s `editSettingsFile` button, replace the regex-sliced `SettingsPopup.test.mjs` test with direct `Settings.test.mjs` coverage plus an offscreen button check in `tests/qml/shell.qml`. Remove unused `displayOptions` from `PanelCursor.js`, `SettingsPopup.qml`, and `tests/unit/PanelCursor.test.mjs`. Done when `scripts/gate` passes and `rg "RecordsReader\\.qml|editSettingsFile.*onClicked" tests/unit/` finds no QML slicing. Out of scope: `BarWidget.qml`/`HoverCard.qml`/`SignIn` slicing (`023`–`025`).

## Schedule: no slow steps

## Notes

- Tooling note: Step 1 edits `scripts/qml-test`, which `scripts/gate` runs. Confirm `scripts/qml-test` fails cleanly on a deliberate break (or bad exit) during verification, not silently skipping.
- Shared files: `tests/unit/RecordsReader.test.mjs` (with `023`, `025`), `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `024`, `025`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 5 and minor cleanup note).

## Outcome

Pending.
