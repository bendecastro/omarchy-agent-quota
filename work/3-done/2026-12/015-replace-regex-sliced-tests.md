# Replace regex-sliced QML tests

Why: two node tests still cut functions out of QML source as text; they broke on correct refactors on 2026-12-15 (a missing `saveQueue` in the sliced context, a renamed handler) and cannot see QML wiring.
Done when: `tests/unit/Refresh.test.mjs` and `tests/unit/ProviderItem.test.mjs` no longer regex-extract QML; the logic they covered is tested through a pure-JS module or the offscreen QML harness (`scripts/qml-test`), and each replacement test was watched failing on a deliberate break.
Stage: next
Blocked by: nothing
Kind: tests
Source: self-improve (~/Sync/Automation-reports/agent-reflect/2026-12-15-agent-quota-architecture-session.md, proposal 4)
Planned: parent session 2026-12-15
Dependencies: none new

## Steps

- [x] Move the BarWidget destruction release (refresh hand-off and save-queue hand-off) into a pure function in `Refresh.js` or a new module, called by `Component.onDestruction`; port the test. Done when the destruction test imports real JS only.
- [x] Replace the remaining `ProviderItem.test.mjs` source slicing with JS-module tests or an offscreen QML case for `ProviderItem.qml`. Done when `rg "source.match\\(" tests/unit/{Refresh,ProviderItem}.test.mjs` finds nothing.

## Outcome

Refresh.detach and PillPress.js now hold the logic the two tests sliced; tests import real JS. Remaining slicing in RecordsReader/SettingsPopup tests noted in work/0-ideas.md.

Review: parent read of worker report and rendered output
Gate: scripts/gate exit 0 on bb21c68
Rounds: 0 blocking reviews, 0 replans
