# Pace warns before a window runs out

Why: on 2026-12-15 the Claude 5-hour pace label went straight from On pace to Cooked. Pace in points (quota left minus time left) cannot fall below minus the time left, so no deficit step was reachable in the last 21 minutes of a 5-hour window and no severe step in its last hour.
Done when: a deficit step comes from the share of the time left without quota at a smoothed burn rate (and a recent rate on sub-day windows), with separate on/off levels, never less alarming than the old point rule; Auto reveals Vibecoding compactly and stale or failed readings as a "?"; hover and Overview say why; unit and grid tests cover it; ADR 0001–0003, the glossary, the PRD and the README describe it.
  Amended 2026-12-15: replaces the interim projected run-out rule because the council found a jump at 10% elapsed and a rounding false alarm
Stage: now
Blocked by: nothing
Kind: bug
Changes UI: deficit labels and colours appear earlier, especially near a reset; Auto providers appear on a severe deficit more often
Source: owner report 2026-12-15, fix option 1 chosen by the owner
Rounds: 2 blocking reviews, 0 replans
Built by: pi · openai-codex/gpt-6.3-astra:low
Reviewed by: pi · anthropic/claude-opus-5-5:medium

## Steps

- [x] Regression test and projected run-out deficit in `Usage.js`
  Gate: pass scripts/gate quick at ca53700 2026-12-15
  Gate: pass bc-offload -- scripts/gate at ca53700 2026-12-15
- [x] ADR 0001, glossary and PRD updated
- [x] Close the remaining end-of-window gap: also measure the run-out against the time left (owner chose option 1, 2026-12-15)
  Gate: pass scripts/gate quick at 423b12f 2026-12-15
  Gate: pass bc-offload -- scripts/gate at 423b12f 2026-12-15
- [x] Pace-math council (run folder ~/.local/state/bc-swarm/2026-12-15-pace-math-council/): memo at owner-notes/pace-warnings/current/council-memo.md; owner answers 2026-12-15: weekly mild 15/10 with 5-hour 10/5, weekly last-24-hours reveal kept always, no run-out clock time, never name another provider
- [x] Build the council design: smoothed run-out share with on/off levels, recent rate from in-memory history, pace at fetch time, Auto reveals Vibecoding compactly and stale/failed as logo + "?", a plain why line in hover and Overview, promise under Auto in Settings, ADR 0001/0002/0003, glossary, PRD and README updated
- [x] Independent review of the build
  Review: changes requested by reviewer 2026-12-15
  Gate: pass scripts/gate quick at ad4274d 2026-12-15
  Gate: pass bc-offload -- scripts/gate at ad4274d 2026-12-15
  Review: changes requested by re-reviewer 2026-12-15
  Review: approved by fix-verifier 2026-12-15
  Gate: pass scripts/gate quick at a42aec9 2026-12-15
  Gate: pass bc-offload -- scripts/gate at a42aec9 2026-12-15

## Outcome

Pace now warns by the share of the time left you would spend without quota, at a smoothed average rate plus a recent rate for bursts on sub-day windows, with on/off levels (mild 10/5 on sub-day windows, 15/10 weekly; severe 33/28) and the old point rule as a floor. Pace is judged at fetch time. Auto reveals Vibecoding compactly and stale or failed providers as a "?"; hover and Overview give a plain why line; Settings states the Auto promise. Reviews also fixed failed-refresh handling for On providers, several windows of one kind (per-window pace and history, worst gauge), expired unmonitored rows and a stray separator. Council memo: owner-notes/pace-warnings/current/council-memo.md. Not verified: live layer-shell placement on the bar.
Spent: 1h 52m active, 21.6M tokens, $17.34 (estimated; pi 9 sessions, claude-code 0 sessions, codex 0 sessions; other tools not counted)
