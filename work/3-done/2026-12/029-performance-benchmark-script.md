# Repeatable benchmark for the bar and its popups

Why: The 2026-12-22 performance review measured with a throwaway rig, and other work on the machine spoiled most of its timings. Three performance items need the same before-and-after measurement.
Done when: `scripts/perf-look` prints work counts and quiet-machine timings for the agreed journeys at both sizes, for the working tree or for named commits side by side.
Stage: next
Blocked by: nothing
Kind: performance
Source: audit-performance (docs/research/2026-12-22-performance-review/report.html)
Planned: bc-draft-to-ready 2026-12-22
Dependencies: none new
Planned by: claude-code · anthropic/claude-opus-5-6
Built by: claude-code · claude-opus-5-6:medium
Reviewed by: claude-code · claude-opus-5-6:high
Weight: three items need the same comparison, some of it weeks apart → one script beside `scripts/panel-look`, run by hand, not a gate stage and not a framework.
State model: none, the script is a one-shot run in its own temporary folder and leaves nothing behind.
Plan review: independent reviewer and re-reviewer (claude-opus-5-6), approved 2026-12-22

## Requirements

**Problem.** Nobody can tell whether a performance change helped. A single timing on this machine swings several-fold with load, and the review's rig is gone.

**Solution.** One command that runs the real bar widget offscreen on generated records and reports the same measurements each time.

**User stories**
1. As the owner, I want to see whether an agreed target is met, so that "faster" is a measurement.
2. As a builder, I want the commit before my change and my change measured in the same quiet period, so that load does not decide the result.
3. As a builder, I want work counts even on a busy machine, so that I can continue without a quiet one.

**Decisions** (agent judgment 2026-12-22 unless marked)
- Journeys, sizes and targets are the owner's (2026-12-22): hover card and Overview within 100 ms, a poll within 16 ms, "Refreshing…" within 100 ms. Normal is 5 providers, 1 monitor, 6 KB records. Most is 5 providers, 3 monitors, 60 KB records with 8 limits each.
- `scripts/perf-look` measures the working tree. `scripts/perf-look <commit> [<commit>]` stages each commit from `git archive` and alternates runs between them.
- Counts per poll and per first opening: records parsed, `publishAll`, `publish`, `Card.present`, and popup buttons created. Counters go into the sandbox copy only.
- Timings: one poll (synchronous); first and repeated openings of the hover card and Overview up to the first rendered frame; a manual refresh until "Refreshing…" is drawn; and the first switch from Overview to Settings, reported without a target. Poll timings are taken after both cards have been opened once on every bar. Print median, 95th percentile, maximum and number of samples.
- **Met** means every sample of a quiet run is within the target. The script prints `met`, `missed` or `not measured` per journey and size.
- A run counts as quiet when the CPU is under 25% busy just before and just after it. Other runs are discarded and counted in the output. When too few quiet runs arrive within the wait limit (default 5 minutes, `--wait <seconds>`), the script still prints the counts, marks the timings `not measured` and exits 3.
- Safety: generated records only, a temporary home and runtime directory, and a PATH holding only stand-ins for `omarchy-agent-usage-update` and `omarchy-menu-keybindings`. It never touches the live bar, real records or a provider.

**Testing.** The script is measurement tooling with no test suite, like `scripts/panel-look`. Its proof is reproducing the review's counts, which do not depend on load.

## Steps

- [x] Add `scripts/perf-look`. Blocked by: nothing. User stories covered: 1, 2, 3. Done when, on the commit `090c7ae`, it reports per poll on 1 monitor 5 parses, 5 `publishAll`, 25 `publish` and 30 `Card.present` after both cards were opened, 15 parses and 75 `publish` on 3 monitors, and 51 popup buttons after the first Overview opening; timings cover the poll, the hover card, Overview, a manual refresh and the first switch to Settings at both sizes; two commits can be compared in one run; a deliberately busy machine gives `not measured` and exit 3; no process or folder is left behind after success, failure or Ctrl-C; and `.bc-agent/conventions/validation.md` and `.bc-agent/references/commands.md` say how to run it. Out of scope: production code, a gate stage, timing limits in `scripts/gate`, the live bar, GPU or layer-shell timing.
  Review: approved by reviewer (Spec) 2026-12-22
  Review: approved by reviewer (Standards) 2026-12-22
  Gate: pass targeted checks (`scripts/perf-look 090c7ae` counts, privacy, marketplace, index) at d79c5a7 plus the reviewed diff 2026-12-22
  Gate: fail scripts/gate at 41aeef3 2026-12-22 (two hard-coded colours in the rig broke the quota-colours design check)
  Review: approved by re-reviewer (gate fix) 2026-12-22
  Gate: pass scripts/gate at 43657ff 2026-12-22

## Schedule
| Slow step | Runs | Why that many | Batched | During the wait |
| --- | --- | --- | --- | --- |
| `scripts/perf-look` with timings (unknown) | 1 | proves the timing path once | both sizes in one run | write the docs |

## Notes

- The review's rig worked like this: `stage_qml_sandbox --rewrite-panel`, then `BarWidget.qml` copied in under another name (the staging function skips it) with `i18n/`, one instance per monitor in a small host window, and a stand-in bar object. A `git archive` export carries its own `scripts/lib/qml-sandbox.sh`, which stages that export.
- Traps it hit: the offscreen cursor sits at (0,0) and hovers a pill placed there; `OffscreenPanel` lacks `owner`, `anchorItem`, `bar` and `close`; `Qt.callLater` in a retry loop never lets the window appear, so use a 1 ms timer; the hover card gives no frame signal, so render it with `grabToImage`; the staging file needs bash, not zsh.
- Pinning to one core (`taskset -c 0`) made runs steadier, but only a quiet machine made them usable. `qmlprofiler` did not attach to `qs`.
- Poll records need a fetch time under 5 minutes old, or the poll starts a refresh. Manual-refresh records must be 3 to 5 minutes old, with no refresh history, or the refresh is skipped and "Refreshing…" never appears.

## Outcome

Landed locally on `main` (local-only drain `2026-12-22-run4`):
- `41aeef3`: `scripts/perf-look` and its rig in `tests/qml/perf-look/`, with `validation.md` and `commands.md` updated. On `090c7ae` it repeats the review's counts: per poll 5 parses, 5 `publishAll`, 25 `publish`, 30 `Card.present` on 1 monitor; 15, 15, 75, 90 on 3; 51 popup buttons after the first Overview opening. Commit comparison, exit 3 on a busy machine and cleanup after Ctrl-C were each run.
- `43657ff`: the rig takes its colours from the shell's theme.
- No quiet-machine timing exists yet. The first try (`41aeef3`, 15:10-15:17) kept 1 of the 10 runs it needs and found the CPU too busy 399 times.
- Runs are pinned to CPU 0 while the quiet check averages all CPUs, so other work on CPU 0 can cause a false `missed`, not a false `met`. Repeat the run before acting on a narrow miss.
Spent: 1h 16m active, 8.5M tokens, cost unknown (estimated; pi 0 sessions, claude-code 5 sessions without cost, codex 0 sessions; other tools not counted)
