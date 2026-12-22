# Guardrails

This page lists the limits this project must stay within: how fast, how small,
how lean and how well-structured it is. Every limit has a check in
`scripts/gate` that fails when a change breaks it. Agents read this page before
changing anything that could make the project slower, bigger or more tangled.
The generic method behind it is the `bc-performance-guardrails` skill.

Design-consistency checks live on the design page, `docs/design/README.md`,
not here.

## Who chooses a limit

- Agents set limits themselves and mark each one as the agent's choice; the
  owner may change any of them.
- A limit marked as the owner's choice is never loosened to make a check pass.
  Fix the change instead, or ask the owner.
- A page line lands in the same commit as the check that enforces it.

## Where a rule lives

| Kind of check | What it does | Use it when |
|---|---|---|
| static | reads the source or settings without running anything | the problem shows in the code (a banned call, a forbidden import) |
| artifact | measures a built output without running the program | the problem is size (download size, number of dependencies) |
| dynamic | runs the program and measures | only running shows it (startup time, time per frame, memory) |

Use the cheapest kind that reliably catches the problem.

## How to measure

- With no limit yet, measure today's value with repeated runs, and set the
  limit at today's value plus an allowance for run-to-run noise. Anything worse
  fails; this is a ratchet.
- After a verified improvement, tighten the limit in the same commit.
- Write down the command and input used, so the next measurement matches.

## Targets

<!-- One line per user-facing target: measure, limit, published source, who chose it. -->

(none yet)

## Budgets

<!-- One line per measured limit: measure, limit, source (date, runs, median, allowance), who chose it. -->

(none yet)

## Checks

<!-- One line per check: file, what it rejects or measures, the target or budget it enforces. -->

- `tests/qml/shell.qml` (dynamic, about 1.3 s; run by `scripts/qml-test` on every gate, skipped where Quickshell is
  missing, as in CI): one `reloadUsage` call changes the records reader's `snapshots` at most once, and not at
  all when it reads no record. Agent's choice. Source: the
  [performance review](../research/2026-12-22-performance-review/report.html), where one poll published five times.
- `tests/qml/shell.qml`, run by `scripts/qml-test` (dynamic, every change, under 6 s; skipped where Quickshell is
  missing, so not in CI): opening on Overview creates no Settings control, and switching back and forth builds the
  Settings tab once. It counts controls, not time. Source: the performance review of 2026-12-22. Agent's choice.
- `tests/qml/ThreeBars.qml`, run by `scripts/qml-test` (dynamic, every change, about 0.5 s of that script's 2 s;
  skipped where Quickshell is missing, so not in CI): with three real bars, one poll parses each of the five records
  once and publishes once on each bar. Starting the bars and a change of host also parse each record once; adding a
  bar parses none. It counts parses, not time. Source: the performance review of 2026-12-22, where three bars parsed
  15 records per poll. Agent's choice.
