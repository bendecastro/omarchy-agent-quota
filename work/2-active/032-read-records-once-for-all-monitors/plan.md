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
Held by: claude-code 63f85044 since 2026-12-22 15:38 +00:00

## Steps

- [x] Review the state model. Blocked by: nothing. User stories covered: 2, 3, 4. An independent reviewer (a fresh agent, not the planner) checks the table in `requirements.md` for missing states, events and orderings. Done when the reviewer approves it. Out of scope: code or test edits.
  Review: approved by reviewer 2026-12-22
  Gate: pass no code gate needed at a777b3f 2026-12-22
- [x] Decide from a baseline. Blocked by: Review the state model. User stories covered: 5. Run `scripts/perf-look` on the current commit. Done when a quiet run's poll result at both sizes is in Notes. If it says `met` at both sizes, stop: record it and move the item to work-dropped with that reason. Without a quiet period, leave this step open: this item is not built without that evidence. Out of scope: any code change.
  Gate: pass `scripts/perf-look 2547bdd 8c2304a` (5 quiet runs per size and commit) at 8c2304a 2026-12-22
- [x] Share one set of readings between bars. Blocked by: Decide from a baseline. User stories covered: 1, 2, 3, 4. Write the failing checks first. Done when one poll with three bars parses each record once (the check fails with three on the old code); every row of the state model has a check; `scripts/perf-look` counts 5 parses per poll on both 1 and 3 monitors; and `docs/guardrails/README.md` lists the check in the same commit. Out of scope: sharing published pills between bars, changing the poll interval or the refresh rules.
  Review: approved by reviewer (tier-2, spec and standards) 2026-12-22
  Gate: pass targeted checks (`node --test tests/unit/`, `scripts/qml-test`, `scripts/perf-look --wait 0`) at eac4256 plus the reviewed diff 2026-12-22
- [ ] Record whether the target is met. Blocked by: Share one set of readings between bars. User stories covered: 5. Compare the commit before the change with the new one using `scripts/perf-look`. Done when a quiet run's poll result at both sizes is in `## Outcome`, met or missed. Without a quiet period, leave this step open and say so; the change stays landed. Out of scope: further fixes.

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

Pending.
