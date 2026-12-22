# Read the records once for all monitors

Why: Every bar re-reads and parses the same five records on each poll, so three monitors do the work three times in the same moment.
Done when: One poll parses each record once however many bars are open, every bar shows the same reading, and a quiet-machine run records whether a poll stays within 16 ms on three monitors.
Stage: later
Blocked by: 029-performance-benchmark-script, 030-publish-once-per-poll
Kind: performance
Needs owner: pause other heavy sessions for a few minutes when the baseline and final timing steps find no quiet period.
Source: audit-performance (docs/research/2026-12-22-performance-review/report.html)
Planned: bc-draft-to-ready 2026-12-22
Dependencies: none new
Planned by: claude-code · anthropic/claude-opus-5-6
Weight: helps only setups with several monitors, and the owner has one → build it only if the poll still misses its target after `030-publish-once-per-poll`; then extend the existing `ShellState.js` coordinator, no new module.
Plan review: independent reviewer and re-reviewer (claude-opus-5-6), approved 2026-12-22
Built by: claude-code · claude-opus-5-6:medium
Reviewed by: claude-code · claude-opus-5-6:high

## Steps

- [x] Review the state model. Blocked by: nothing. User stories covered: 2, 3, 4. An independent reviewer (a fresh agent, not the planner) checks the table in `requirements.md` for missing states, events and orderings. Done when the reviewer approves it. Out of scope: code or test edits.
  Review: approved by reviewer 2026-12-22
  Gate: pass no code gate needed at a777b3f 2026-12-22
- [x] Decide from a baseline. Blocked by: Review the state model. User stories covered: 5. Run `scripts/perf-look` on the current commit. Done when a quiet run's poll result at both sizes is in Notes. If it says `met` at both sizes, stop: record it and move the item to work-dropped with that reason. Without a quiet period, leave this step open: this item is not built without that evidence. Out of scope: any code change.
  Gate: pass `scripts/perf-look 2547bdd 8c2304a` (5 quiet runs per size and commit) at 8c2304a 2026-12-22
- [x] Share one set of readings between bars. Blocked by: Decide from a baseline. User stories covered: 1, 2, 3, 4. Write the failing checks first. Done when one poll with three bars parses each record once (the check fails with three on the old code); every row of the state model has a check; `scripts/perf-look` counts 5 parses per poll on both 1 and 3 monitors; and `docs/guardrails/README.md` lists the check in the same commit. Out of scope: sharing published pills between bars, changing the poll interval or the refresh rules.
  Review: approved by reviewer (tier-2, spec and standards) 2026-12-22
  Gate: pass targeted checks (`node --test tests/unit/`, `scripts/qml-test`, `scripts/perf-look --wait 0`) at eac4256 plus the reviewed diff 2026-12-22
- [x] Record whether the target is met. Blocked by: Share one set of readings between bars. User stories covered: 5. Compare the commit before the change with the new one using `scripts/perf-look`. Done when a quiet run's poll result at both sizes is in `## Outcome`, met or missed. Without a quiet period, leave this step open and say so; the change stays landed. Out of scope: further fixes.
  Gate: pass `scripts/perf-look eac4256 31a7c70c` (5 quiet runs per size and commit; `31a7c70c` holds the same non-work files as `0f35af0`, except `.bc-agent/scripts/work_index.py`) 2026-12-22
  Gate: pass scripts/gate at 0f35af0 2026-12-22

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| `scripts/perf-look` with timings (unknown) | 2 | the baseline decides whether to build; then before and after together | the last run covers both commits and both sizes | review the state model during the first |
| `scripts/gate` (3.5–4.9 s, 2026-12-22) | 1 | once on the integrated tree | all checks | none |

## Notes

- Baseline (`8c2304a`, same production code as `a777b3f`; quiet run, 2026-12-22): poll median 4.3 ms, max 14.5 ms on 1 monitor (`met`); median 44.9 ms, max 84.9 ms on 3 monitors with 60 KB records (`missed`). Not a narrow miss, so this item is built. Counts per poll: 5 parses, 1 `publishAll`, 5 `publish` on 1 monitor; 15, 3, 15 on 3.
- Proof (owner's answer, 2026-12-22): land on a lower work count plus passing checks; the item stays open until a quiet-machine timing shows whether the target is met. The baseline is stricter here because it decides whether to build at all.
- Evidence: one poll makes 15 parses on three monitors and 5 on one.
- Existing tests that change with this item: `tests/unit/SettingsPopup.test.mjs` pins the text of the re-read function in `BarWidget.qml`; `tests/unit/ShellState.test.mjs` expects every peer to read on each tick, and its T7–T8 test gets peer readings the same way.
- `stage_qml_sandbox` skips `BarWidget.qml`, so a check with stand-in bars does not cover the real wiring. The three-bar parse check must run the real `BarWidget.qml`, staged the way `scripts/perf-look` does it.
- Not tested on real multi-monitor hardware: the owner's machine has one monitor.

## Outcome

Landed locally on `main` (local-only drain `2026-12-22-run6`) in `0f35af0`: only the host bar reads the records, and `ShellState.js` pushes the readings to every bar. A poll parses 5 records on 1 and on 3 monitors; before, 3 monitors parsed 15. `scripts/qml-test` runs three real bars and fails if a poll parses a record twice; `tests/unit/ShellState.test.mjs` covers the state model.

Target of 16 ms per poll, `eac4256` (before) against the landed code (after), 100 polls each:

| Size | Before: median, 95th, max | After: median, 95th, max | Result |
| --- | --- | --- | --- |
| 1 monitor, 6 KB records | 3.7 ms, 6.6 ms, 10.6 ms | 3.5 ms, 7.2 ms, 9.6 ms | met |
| 3 monitors, 60 KB records | 31.4 ms, 106.7 ms, 136.5 ms | 19.8 ms, 33.0 ms, 38.8 ms | missed |

The "before" median on 3 monitors was 44.9 ms in the baseline run 40 minutes earlier with the same production code, so compare numbers only within one run. What remains at the largest size: each bar still publishes its own pills, and closed cards recompute on every poll (ideas file).
Not tested on real multi-monitor hardware.
Spent: 1h 9m active, 10.8M tokens, cost unknown (estimated; pi 0 sessions, claude-code 5 sessions without cost, codex 0 sessions; other tools not counted)
