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
Plan review: research subagent (Plan Re-Reviewer Stateless), approved (round 2)

## Steps

- [x] Unify QML sandbox staging and OffscreenPanel.qml across all three QML scripts. Blocked by: none. User stories covered: 1, 2. Create `scripts/lib/qml-sandbox.sh` staging root `*.js` and root `*.qml` (excluding `BarWidget.qml`; staging `SettingsPopup.qml` and `tests/qml/OffscreenPanel.qml` only when panel rewriting is requested so `hover-look` does not receive an unrewritten `SettingsPopup.qml`), symlinking `/usr/share/omarchy/shell/{Commons,Ui,services}` and `assets/`, and optionally writing `Labels.js` and copying theme files. Merge `framed: false` into `tests/qml/OffscreenPanel.qml` keeping `BorderSurface` (`objectName: "panelCard"`) always mounted (toggling `color`, `borderSpec`, `padding`, `width`, `height`, and `anchors.margins` by `framed` so `contentHolder` is never hidden and `panel-look`'s `findSurface()` keeps working), set `framed: true` in `tests/qml/panel-look/shell.qml`, delete `tests/qml/panel-look/OffscreenPanel.qml`, and update `scripts/qml-test`, `scripts/panel-look`, and `scripts/hover-look` to use the helper (keeping `grep -F 'PASS SettingsPopup'` in `scripts/qml-test`). Done when `bash -n scripts/lib/qml-sandbox.sh scripts/qml-test scripts/panel-look scripts/hover-look`, `scripts/qml-test`, `scripts/hover-look`, and `scripts/panel-look` all pass and leave no stray sandbox directories. Out of scope: JS/QML test migrations.
  Review: approved by bc-drain-reviewer 2026-12-22 (Spec and Standards; 3 pre-existing adjacent notes)
  Gate: pass bash -n && scripts/qml-test && scripts/hover-look (13 PNGs) && scripts/panel-look (11 PNGs) && negative throw check (exit 1) at 8e34a26 2026-12-22
- [x] Move RecordsReader.reloadUsage test offscreen, extract editSettingsCommand, and remove dead displayOptions. Blocked by: Unify QML sandbox staging and OffscreenPanel.qml across all three QML scripts. User stories covered: 3, 4, 5. Pre-create fixture JSON files (valid, empty, invalid JSON, plus `agy.json` for Gemini) inside `scripts/qml-test`'s sandbox `usage/` dir (passing `USAGE_DIR` with a trailing `/`) and add real-file `reloadUsage` checks to `tests/qml/shell.qml` using a dedicated `RecordsReader` instance with its own `paceHistory` (so it never collides with `testSharedHistory`). In `tests/unit/RecordsReader.test.mjs`, delete all three `RecordsReader.qml` slicer uses: migrate line 15 (`reloadUsage`) to the offscreen test (retaining valid→invalid reload coverage via `Usage.snapshotFromText` in JS), migrate line 154 (monitored-session freshness) to direct `Usage.snapshot` calls, and retire line 174 (already covered by `testSharedHistory` in `tests/qml/shell.qml`). Add `Settings.editSettingsCommand(home)` in `Settings.js`, call it from `SettingsPopup.qml`'s `editSettingsFile` button, replace the regex-sliced `SettingsPopup.test.mjs` test with direct `Settings.test.mjs` coverage (keeping row-order coverage in `tests/qml/shell.qml` without trying to exec an editor under `env -i PATH="$tmp"`). Remove unused `displayOptions` from `PanelCursor.js`, `SettingsPopup.qml`, and `tests/unit/PanelCursor.test.mjs` (`lines 58, 62-71, 128-144`). Done when `scripts/gate` passes and `rg "RecordsReader\\.qml|editSettingsFile.*onClicked" tests/unit/` finds no QML slicing. Out of scope: `BarWidget.qml`/`HoverCard.qml`/`SignIn` slicing (`023`–`025`).
  Review: approved by bc-drain-reviewer 2026-12-22 (Spec and Standards)
  Gate: pass bash -n && node --test (50/50) && scripts/qml-test && scripts/panel-look (11 PNGs) && rg zero-hit checks at f1b3ef3 2026-12-22

## Schedule: no slow steps

## Notes

- Tooling note: Step 1 edits `scripts/qml-test`, which `scripts/gate` runs. Keep `grep -F 'PASS SettingsPopup'` (since `tests/qml/shell.qml` catches exceptions and calls `Qt.quit()` with exit 0) and confirm `scripts/qml-test` fails cleanly on a deliberate break during verification.
- Shared files: `tests/unit/RecordsReader.test.mjs` (with `023`, `025`), `SettingsPopup.qml` and `tests/unit/SettingsPopup.test.mjs` (with `024`, `025`).
- Closeout integration review (`4896fb3`, Run 1 combined tree): `approved` by `bc-drain-reviewer` (`findings: []`).
- Review provenance: `docs/research/2026-12-21-architecture-review/report.html` (Card 5 and minor cleanup note).

## Outcome

Landed locally on `main` (unpushed, local-only single-driver drain `2026-12-22-run1`):
- Step 1 (`f1b3ef3`): added `scripts/lib/qml-sandbox.sh`, merged `tests/qml/OffscreenPanel.qml` (`framed`, always-mounted `BorderSurface` `panelCard`, `Border.none()`), deleted `tests/qml/panel-look/OffscreenPanel.qml`, and updated `scripts/{qml-test,panel-look,hover-look}` (negative throw check exits 1).
- Step 2 (`4896fb3`): moved `RecordsReader.reloadUsage` offscreen with pre-created fixtures and trailing-`/` `USAGE_DIR`, removed all 3 `RecordsReader.qml` slicers from `tests/unit/RecordsReader.test.mjs`, extracted `Settings.editSettingsCommand(home)` (preserving the `'Edit settings file'` label assertion), and deleted dead `displayOptions`.
- Batch gate (`4896fb3`, tree `d91af1af`): `scripts/gate` pass (170/170 unit + `qml` + `privacy` + `json`), `scripts/hover-look` pass (13 PNGs, clean), `scripts/panel-look` pass (11 PNGs, clean).
- Closeout integration review: `approved` (`findings: []`).
- Deferred post-push: live `Edit settings file` click check and visual inspection of merged `OffscreenPanel.qml` screenshots.
