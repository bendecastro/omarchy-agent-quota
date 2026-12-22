# Agent instructions for omarchy-agent-quota

Before non-trivial work, read `.bc-agent/AGENTS.md`. It holds the "Where things go" table
and the work-item rules; pick further context with `.bc-agent/map.md`.

## At a glance

- `work/` — what is planned, active, done and dropped. The folder an item sits in is its status.
- `docs/decisions/`, `docs/research/` — decision records and investigations.
- `docs/glossary.md` — the project's vocabulary. Use its terms in code, issues and docs.
- `.bc-agent/` — agent mechanics only: instructions, conventions, references, templates, scripts, log.

## Planning loop trigger

If the request sounds like planning future work (feature ideas, architecture direction,
slicing, "what should we build"), pause and ask whether to enter `/bc-plan-to-pipeline`
before implementing. A concrete edit or fix proceeds normally. When the question is
architectural runway, check `.bc-agent/conventions/architecture-runway.md` and offer
`/bc-improve-codebase-architecture` first. Skill map: `.bc-agent/references/agent-skills.md`.

## Scope rules

- Project knowledge goes where the table says, in the same commit as the work it describes.
- Source-tree README files, other `docs/` pages and JSDoc follow `bc-codebase-docs`. It does
  not apply to the paths named in the "Where things go" table: those are records.
- Keep personal, cross-project and machine-global knowledge out of this repository.
- No secrets or `.env` values anywhere in tracked files.

## Publishing

Never ask the owner whether to push, and do not offer it as an option or a next step. This
replaces any general rule to ask after committing. Without a matching rule in the user-owned
publish policy (`~/.config/agent-concepts/publish.yaml`), leave commits local until the owner says
to push; with one, push without asking. When a piece of work is finished, you may state once that
its commits are local. Why: the owner got the question at every turn and told agents to stop
(2026-12-22).

Close issues only when the policy or the owner authorizes it.

After committing a change the bar shows, refresh the live bar with `scripts/bar-look` (it installs
the local commit) and tell the owner it is ready to look at. Push such a change only after the
owner has seen it. Why: on 2026-12-22 a push came first and the live check after, backwards from
how the owner reviews changes.

Before landing, check the latest trunk run in the project's CI:
red blocks landing anything except the change that makes it green.
Why: a red trunk nobody looked at hides every later regression behind the first one.
