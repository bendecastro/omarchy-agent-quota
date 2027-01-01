# File Layout

Where project knowledge and work items go: the "Where things go" table in
[AGENTS.md](../AGENTS.md).

## Source

Flat Omarchy shell plugin (QML, loaded by Quickshell); no build step.

| Path | Role |
| --- | --- |
| `manifest.json` | plugin id `bc.agent-quota`, version, bar-widget registration |
| `BarWidget.qml` | entry point: lays out provider pills, batches limits updates; the host watches and writes `settings.conf` |
| `RecordsReader.qml` | watches and parses every supported provider’s usage file; active only in the host bar, the first one registered |
| `ProviderItem.qml` | one provider pill: renders its snapshot and visibility layout |
| `PillPress.js` | provider pill press routing and popup tab toggling |
| `HoverCard.qml` | hover details card |
| `ProviderHeader.qml` | provider identity and status for the hover card and Overview |
| `PaceGauge.qml` | five-segment pace indicator for pills and cards |
| `SettingsPopup.qml` | keyboard and pointer panel: Overview and Settings tabs |
| `Settings.js` | settings defaults, migration from injected widget settings, parsing and line edits |
| `PanelCursor.js` | panel control rows, cursor movement and target resolution |
| `Shortcut.js` | panel shortcut discovery and free binding suggestion from Omarchy keybinding records |
| `Usage.js` | schema 1 record to display payload, including freshness, window colours and balance steps |
| `Visibility.js` | provider Auto rules, window details and pace gauge visibility |
| `Refresh.js` | batch selection and retry delays |
| `ShellState.js` | host election, host-only timers, the settings and readings all bars share, shared refresh state, sign-in ownership and monitor removal hand-offs |
| `Pace.js` | pace label helper shared by QML and tests |
| `Card.js` | shared card status, window pace, logo sizing and reset credit text |
| `i18n/en.json` | English strings |
| `assets/gemini.svg` | bundled Gemini drawing; `ProviderIcon.qml` loads other marks from Omarchy |
| `tests/unit/*.test.mjs` | `node:test` unit tests, one per covered file |
| `scripts/check-privacy.mjs` | gate check for personal data and secrets in tracked files |
| `scripts/gate` | full gate; `.github/workflows/gate.yml` runs it in CI |

External dependency: Omarchy writes usage records and provides `omarchy-agent-usage-update`.

## Agent guidance

- Confirm source/build relationships before editing generated-looking files.
- The four `work/` status folders keep their `.gitkeep` file permanently. Why: git drops an
  empty folder, and every stage must stay visible even when it holds no items.
