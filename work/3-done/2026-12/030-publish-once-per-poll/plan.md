# Publish once per poll, not once per provider

Why: Each 30-second poll publishes all five providers five times, so at the largest agreed size it holds up the bar for 55–66 ms against a target of 16 ms.
Done when: A re-read of any number of providers publishes once, and a quiet-machine run records whether a poll stays within 16 ms at both sizes.
Stage: next
Blocked by: 029-performance-benchmark-script
Kind: performance
Needs owner: pause other heavy sessions for a few minutes if the final timing step finds no quiet period.
Source: audit-performance (docs/research/2026-12-22-performance-review/report.html)
Planned: bc-draft-to-ready 2026-12-22
Dependencies: none new
Planned by: claude-code · anthropic/claude-opus-5-6
Weight: removes four of five publications per poll → collect the re-read snapshots inside the existing function and assign once; no new module.
State model: none, the collected snapshots live only inside one synchronous `reloadUsage` call; file changes outside it keep today's path.
Plan review: independent reviewer and re-reviewer (claude-opus-5-6), approved 2026-12-22
Built by: claude-code · claude-opus-5-6:low
Reviewed by: claude-code · claude-opus-5-6:high

## Steps

- [x] Record the baseline. Blocked by: nothing. User stories covered: 3. Run `scripts/perf-look` on the commit before the change. Done when Notes hold its counts and, if a quiet period came within the default wait, its timings. If the timings say `met` for the poll at both sizes, stop: record them and move the item to work-dropped with that reason. If they say `not measured`, continue; the last step measures this commit too. Out of scope: any code change.
  Gate: pass `scripts/perf-look` counts at 41aeef3 2026-12-22
- [x] Publish once per re-read. Blocked by: Record the baseline. User stories covered: 1, 2, 4. Write the failing check in the offscreen QML harness first. Done when re-reading all five providers changes the reader's published snapshots exactly once (the check fails with five on the old code); `scripts/perf-look` counts per poll 1 `publishAll` and 5 `publish` on 1 monitor, 3 and 15 on 3 monitors; the existing re-read, history and session-toggle checks still pass; and `docs/guardrails/README.md` lists the check and its limit in the same commit. Out of scope: sharing reads between monitors, pausing closed cards, the session-window setting change, timing limits in the gate.
  Review: approved by reviewer (tier-1) 2026-12-22
  Gate: pass targeted checks (`node --test tests/unit/`, `scripts/qml-test`, `scripts/perf-look --wait 0`) at 2547bdd plus the reviewed diff 2026-12-22
- [x] Record whether the target is met. Blocked by: Publish once per re-read. User stories covered: 3. Compare the commit before the change with the new one using `scripts/perf-look`. Done when a quiet run's result for the poll at both sizes is in `## Outcome`, met or missed. Without a quiet period, leave this step open and say so; the change stays landed. If it is missed, add one ideas line naming what remains (closed cards still recompute once per poll) and close the item with the measurement. Out of scope: further fixes.
  Gate: pass `scripts/perf-look 2547bdd 8c2304a` (5 quiet runs per size and commit) at 8c2304a 2026-12-22
  Gate: pass scripts/gate at 8c2304a 2026-12-22

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| `scripts/perf-look` with timings (unknown) | 2 | baseline, then before and after together | the last run covers both commits and both sizes | none |
| `scripts/gate` (3.5–4.9 s, 2026-12-22) | 1 | once on the integrated tree | all checks | none |

## Notes

- Baseline before the change (`scripts/perf-look` at `41aeef3`, 2026-12-22; production code unchanged since `090c7ae`): per poll 5 parses, 5 `publishAll`, 25 `publish`, 30 `Card.present` on 1 monitor; 15, 15, 75, 90 on 3 monitors. Timings `not measured`: 1 of 10 quiet runs in 420 s. The last step measures this commit too.
- Proof (owner's answer, 2026-12-22): land on a lower work count plus passing checks; the item stays open until a quiet-machine timing shows whether the target is met.
- The rule to drop the item when the baseline already meets the target is the owner's (2026-12-22): it was stated in the question on proof that they answered with the recommendation.
- Evidence: the review tried this in a scratch copy and counted 25 → 5 `publish` and 30 → 6 `Card.present` per poll on one monitor. It could not prove a time saving.
- The `qml` gate stage is skipped where Quickshell is missing, so CI does not run the new check; the local gate does.
- `032-read-records-once-for-all-monitors` changes the same reader and waits for this item.

## Outcome

Landed locally on `main` (local-only drain `2026-12-22-run5`) in `17f68dc`: a re-read collects its snapshots and publishes once. Per poll, `publish` calls went from 25 to 5 on 1 monitor and 75 to 15 on 3; `Card.present` from 30 to 6 and 90 to 18. `scripts/qml-test` fails if one re-read publishes more than once.

Target of 16 ms per poll, `2547bdd` (before) against `8c2304a` (after, which also holds `031-build-settings-tab-on-first-open`), 100 polls each:

| Size | Before: median, max | After: median, max | Result |
| --- | --- | --- | --- |
| 1 monitor, 6 KB records | 9.7 ms, 18.6 ms | 4.3 ms, 14.5 ms | met |
| 3 monitors, 60 KB records | 65.0 ms, 103.0 ms | 44.9 ms, 84.9 ms | missed |

What remains at the largest size: 15 parses of 60 KB records, which `032-read-records-once-for-all-monitors` cuts to 5, and closed cards that still recompute once per poll (ideas file).
Spent: 31m active, 8.3M tokens, cost unknown (estimated; pi 0 sessions, claude-code 5 sessions without cost, codex 0 sessions; other tools not counted)
