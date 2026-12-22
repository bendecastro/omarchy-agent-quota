# Build the Settings tab when it is first opened

Why: The first Overview opening after login also builds the hidden Settings tab. It took 111 ms (median; 63–251) against a target of 100 ms.
Done when: Opening Overview creates no Settings controls, Settings behaves as before, and a quiet-machine run records whether the first opening stays within 100 ms.
Stage: next
Blocked by: 029-performance-benchmark-script
Kind: performance
Needs owner: pause other heavy sessions for a few minutes if the final timing step finds no quiet period.
Source: audit-performance (docs/research/2026-12-22-performance-review/report.html)
Planned: bc-draft-to-ready 2026-12-22
Dependencies: none new
Planned by: claude-code · anthropic/claude-opus-5-6
Weight: skips building controls nobody asked for on the first click → a `Loader` around the existing tab, the pattern `BarWidget.qml` already uses for both cards.
State model: none, the tab is either not built or built, changes once per popup, and nothing is saved.
Plan review: independent reviewer and re-reviewer (claude-opus-5-6), approved 2026-12-22
Built by: claude-code · claude-opus-5-6:medium
Reviewed by: claude-code · claude-opus-5-6:high

## Steps

- [x] Record the baseline. Blocked by: nothing. User stories covered: 4. Run `scripts/perf-look` on the commit before the change. Done when Notes hold the button count and, if a quiet period came within the default wait, the first-opening timings. If they say `met` at both sizes, stop: record them and move the item to work-dropped with that reason. If they say `not measured`, continue; the last step measures this commit too. Out of scope: any code change.
  Gate: pass `scripts/perf-look` counts at 41aeef3 2026-12-22
- [x] Build Settings on first use. Blocked by: Record the baseline. User stories covered: 1, 2, 3, 5. Write the failing check in the offscreen QML harness first. Done when opening Overview creates no Settings control (the check fails on the old code); the first switch to Settings by click, by Tab key and by opening the popup straight on Settings gives the same rows, focus and keyboard order as today; switching back and forth builds it once; `scripts/panel-look` shows Overview and Settings unchanged; `scripts/perf-look` reports the lower button count; and `docs/guardrails/README.md` lists the check in the same commit. Out of scope: building the popup in the background, changes to the button list, any visual change.
  Review: approved by reviewer (tier-1) 2026-12-22
  Gate: pass targeted checks (`node --test tests/unit/`, `scripts/qml-test`, `scripts/perf-look --wait 0`, `scripts/panel-look` pictures) at 17f68dc plus the reviewed diff 2026-12-22
- [x] Record whether the target is met. Blocked by: Build Settings on first use. User stories covered: 4. Compare the commit before the change with the new one using `scripts/perf-look`. Done when a quiet run's results for the first Overview opening and the first switch to Settings, at both sizes, are in `## Outcome`. Without a quiet period, leave this step open and say so; the change stays landed. If the first opening is missed, add `Replanning: first opening still misses 100 ms, plan the background build the owner chose as the fallback — decides: agent` instead of closing the item. Out of scope: building the fallback in this step.
  Gate: pass `scripts/perf-look 2547bdd 8c2304a` (5 quiet runs per size and commit) at 8c2304a 2026-12-22
  Gate: pass scripts/gate at 8c2304a 2026-12-22

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| `scripts/perf-look` with timings (unknown) | 2 | baseline, then before and after together | the last run covers both commits and both sizes | none |
| `scripts/gate` (3.5–4.9 s, 2026-12-22) | 1 | once on the integrated tree | all checks | none |

## Notes

- Baseline before the change (`scripts/perf-look` at `41aeef3`, 2026-12-22; production code unchanged since `090c7ae`): 51 popup buttons after the first Overview opening and after the first switch to Settings, at both sizes. Timings `not measured`: 1 of 10 quiet runs in 420 s. The last step measures this commit too.
- Owner's answers, 2026-12-22: build Settings on first open; move to building the popup in the background after login only if the benchmark still misses 100 ms. Land on a lower work count plus passing checks; the item stays open until a quiet-machine timing shows whether the target is met.
- The rule to drop the item when the baseline already meets the target is the owner's (2026-12-22): it was stated in the question on proof that they answered with the recommendation.
- Evidence: leaving out only the five provider rows cut the buttons from 51 to 26. Its timings suggested a gain, but a later comparison was too noisy to confirm it.
- `SettingsPopup.qml:194` reads the choices of two Settings rows by id for the keyboard layout. Those ids are out of reach once the rows sit inside a `Loader`, so the choices need a home outside it.
- Batching the button list updates was tried and gave no visible gain; do not add it here.
- The `qml` gate stage is skipped where Quickshell is missing, so CI does not run the new check; the local gate does.
- `tests/qml/shell.qml` is also changed by `030-publish-once-per-poll`.

## Outcome

Landed locally on `main` (local-only drain `2026-12-22-run5`) in `8c2304a`: the Settings tab is built when it is first shown, then kept. The first Overview opening builds 18 buttons instead of 51. `scripts/qml-test` fails if Overview builds a Settings control or the tab is built twice.

Target of 100 ms for the first Overview opening, `2547bdd` (before) against `8c2304a` (after), 5 openings each:

| Size | Before: median, max | After: median, max | Result |
| --- | --- | --- | --- |
| 1 monitor, 6 KB records | 71.9 ms, 97.4 ms | 27.4 ms, 42.8 ms | met |
| 3 monitors, 60 KB records | 59.5 ms, 109.5 ms | 44.0 ms, 52.1 ms | met |

The first switch to Settings now takes the cost: median 11.0 to 39.7 ms and 13.7 to 39.8 ms, max 64.8 ms. The background build is not needed.
Offscreen checks do not cover the real layer-shell surface; the live bar check is `scripts/bar-look`.
Spent: 31m active, 8.3M tokens, cost unknown (estimated; pi 0 sessions, claude-code 5 sessions without cost, codex 0 sessions; other tools not counted)
