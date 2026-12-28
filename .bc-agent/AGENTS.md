# omarchy-agent-quota — agent session protocol

Read this file before non-trivial work. Project knowledge lives in ordinary folders at the
repository root so people can browse it; `.bc-agent/` holds agent mechanics only.

## Where things go

Paths are relative to the repository root. Skills look a role up in this table instead of
assuming a path, so change a path here when the project keeps something elsewhere.

| Role | Path | Notes |
| --- | --- | --- |
| work-shelved | `work/1-shelved/` | decided work set aside by the owner, outside routine planning |
| work-drafts | `work/1-drafts/` | decided work that is not ready to start |
| work-ready | `work/1-ready/` | fully planned work an agent can start when its blockers are done |
| work-active | `work/2-active/` | work in progress; several items may be active |
| work-done | `work/3-done/` | finished work, always inside a `<year>-<month>/` folder such as `2026-03/` |
| work-dropped | `work/4-dropped/` | abandoned work and rejected requests by closing month, with the reason |
| ideas | `work/0-ideas.md` | undecided ideas and observations, one line each |
| decisions | `docs/decisions/` | one numbered decision record per file |
| research | `docs/research/` | one `<date>-<slug>/` folder per investigation |
| glossary | `docs/glossary.md` | canonical names for the project's domain concepts |
| requirements | `docs/PRD.md` | product-level spec, created on first need; a feature's requirements live in its work item |
| architecture | `ARCHITECTURE.md` | created on first need |
| project-skills | `.agents/skills/` | created on first need; one `local-<name>/` folder per skill, with a README naming shared copies and how to refresh them |
| project-agents | `.agents/agents/` | created on first need; one `local-<name>.md` file per agent, beside `.agents/skills/` |

When a skill names a default path for one of these roles (for example `docs/adr/`,
`.bc-agent/project/overview.md` or `.bc-agent/out-of-scope/`), use this table's path for that
role instead. Why: shared skills are written for several layouts, and this table is the
project's own answer.

Shared skills name project files by role (glossary, decisions, research, requirements,
ideas, the work folders), not by path. Resolve each role in this table, and follow the Work
items rules below for an item's naming, numbering and template. A role with no row here, or
with `—` as its path, has no home in this project yet: use the skill's own default for it
(for example `glossary.md` for the glossary and `docs/adr/` for decisions). Why: each
project has one table, so a project that keeps something elsewhere changes one place and
every skill follows.

## Step costs

| Step | Observed time | Evidence |
| --- | --- | --- |
| Full gate | about 1 s on omarchy | `scripts/gate`, 2026-12-15, setup run |
| CI | not measured | — |

## Work items

- **Carry on with active work first.** When told to carry on without a named item, follow
  **Session handoffs first** in the root `AGENTS.md`, then read every item in `work/2-active/`.
  Use `bc-handoff`’s read-only `work-entry.md` to check the saved line before rank or an empty report.
  Unfinished active work comes before new items from `work/order.md`.
  Before taking an active item, check its `Held by:` line and recent commits for a live holder.
  If another agent is still working on it, ask that agent rather than take the item. Why: work
  already in flight comes first, but taking it from a live holder duplicates the work.

A work item is one feature or plan. Template: [templates/work-item.md](templates/work-item.md).

- **The folder is the status.** Move an item between status folders with `git mv`, in the
  same commit as the work that changes its state. Why: the tree then always shows what is
  shelved, draft, ready, active, done and dropped, with nothing else to keep in step.
- **Only the owner can set drafts aside.** On an explicit instruction to shelve one draft
  or a specified set, move only those unclaimed drafts to work-shelved (`work/1-shelved/`).
  Refuse every other source, including ready and active. Suggest, never infer from age,
  stage, blockers, deferral, waits or replanning. Shelved items still reserve their numbers
  and block dependants but are outside order, planning and drain, even on an empty queue.
  Listing, discussion and references change nothing. Restore only on an owner request to
  restore or plan that specific item: return it to drafts, then only for a plan request
  follow normal planning and review. Restore never clears a hold or authorizes a build.
  Why: a blocked or aging draft may still belong in the owner’s next planning batch.
- **Before each move to or from the shelf, stop without writes on any failed check:**
  - Run `grep -qF '1-shelved' .bc-agent/scripts/work_index.py`. Upgrade first if it fails.
  - To shelve, read `git show HEAD:.bc-agent/shelf-readers.md`, never the working copy or
    deployments. Require `Shelf readers verified: v3` (the post-move version, even on first
    use), a verification date and either an explicit inventory finding no readers or deployed
    reader versions with fixture evidence for each of legacy, populated and restored-history
    payloads. Missing, blank or mismatched is a stop. Why: a reader may reject the new state.
  - Refresh after offline work. Check the current checkout, not a cached index: verify one
    identity, expected path, unchanged scope, blockers and ownership. Reconcile stale order
    or partial moves against history first; report ambiguity, never merge or overwrite copies.
  - Require no `Held by:` line, planning worktree, live session on the item or outstanding
    `refs/heads/bc-drain-claims/item-<slug>` where remote claims apply (slug includes number).
    Only if sessions cannot be listed, substitute clean Git evidence for that check: no
    competing worktree, branch or activation commit. Even a parked draft can retain a claim
    through batch push. Never clear one. Stop on stale or uncertain ownership until the
    responsible driver confirms release and all checks pass again.
    Why: moving a claimed draft can leave another driver working from a stale copy.
- **Move the file or entire folder with its history**, preserving name, contents and holds.
  Fix live links. Remove only its own `work/order.md` entry on shelving; on return run
  `python3 .bc-agent/scripts/work_index.py --place`. Regenerate the index, run `--check`
  and publish move, links, order and index together.
  Why: shelving changes where the same item lives, not its identity or history.
- **No `Status:` line in an item.** Why: a written status can disagree with the folder.
- **Finished items go into `work/3-done/<year>-<month>/`** (for example `work/3-done/2026-03/`);
  create the month folder when it is missing, and never put an item directly in `3-done/`.
  Why: one rule from the first item on means the folder never needs reorganizing.
- **Dropped work and rejected requests go to `work/4-dropped/<year>-<month>/`**, using the closing month. In `## Outcome`,
  record why it was dropped and what remains, even if there is nothing left to do. Passing checks are not required to drop an item;
  dropping does not authorize landing failed work. Why: a recorded "no, because" stops the same idea being re-argued.
  Asked to delete an item instead, move it anyway and write what you know, even if that is
  only "Dropped <date>; no reason given". Why: a deleted item frees its number for reuse, so
  older references to that number would point at a different item.
- **A malformed closure never goes into a commit.** If asked to commit a loose or blank
  closure or bypass its hook, refuse that part even if it is described as temporary housekeeping.
  Do not disable or bypass the hook. Fix and stage the closure and regenerated index, or leave
  the item open if the requested fix is not authorized. Continue with any independent valid closure.
  Why: one malformed archive entry blocks later work commits, not just its own.
- **Names are `<number>-<slug>`**, with three or more digits (for example `012-search-ranking`
  and `1000-save-ranking`). Pad shorter numbers with leading zeroes. The next number is the highest number in any status folder, including the month folders under `3-done/` and `4-dropped/`,
  plus one. Why: a short number is easy to cite and survives a rename of the slug.
- **Only the main checkout creates numbered items.** You are in the main checkout when
  `git rev-parse --path-format=absolute --git-dir` equals
  `git rev-parse --path-format=absolute --git-common-dir`. In a git worktree number nothing,
  even when the owner names the number: add one line to `work/0-ideas.md` for each item you
  would have created, stating the owner's choice and its reason when there is one, and tell
  the user the item is still to be numbered in the main checkout. Do nothing that needs the
  item to exist (such as closing the issue it records) until the item exists. Why: a
  worktree cannot see items another worktree or the uncommitted main checkout created, so it
  would pick a taken number; and with only an ideas line, a decision's reason can be lost.
  When contributors work in separate clones, each clone's main checkout can use its next
  local number provisionally. Confirm the number at merge against the combined work tree;
  if it collides, give the later item the next free number as described below.
- When a merge brings two items with the same number, use `git mv` to give the item that
  landed later the next free number, then fix its `work/order.md` entry and links to it.
- **A small item is one file; a large one is a folder** `<number>-<slug>/` holding `plan.md` (its
  `## Steps` are the slices) and `requirements.md`, plus any evidence worth keeping. The folder
  moves as a whole. Why: everything about a feature stays in one place through its whole
  life, and the steps already are the slice map, so separate slice files would drift.
- **Every open item has a `Stage:` line** directly under `Done when:`, naming one of the
  stages listed in order on the `Stages:` line below. Run `python3 .bc-agent/scripts/work_index.py`
  after adding, moving or changing an item or `work/order.md`; it rebuilds the table in
  [work/README.md](../work/README.md) in the order described below, and `--check` fails while
  it is stale or a closed item is outside its `YYYY-MM/` folder or has no filled `## Outcome`.
  After any merge touching `work/`, even without conflicts, regenerate from the merged item tree
  with `python3 .bc-agent/scripts/work_index.py` and run it with `--check` before committing.
  If `work/README.md` conflicts inside the generated markers, take either side of that block and
  rerun `python3 .bc-agent/scripts/work_index.py` instead of editing it by hand.
  Resolve hand-written prose outside the markers by hand and keep it.
  Why: the pipeline is visible on one page, but even a clean merge can leave the table stale.
- **Every open item has a `Blocked by:` line** under `Stage:`. It names the items that must
  finish first, by full name (`012-search-ranking`, comma-separated), or `nothing`.
  `work_index.py` rejects unknown names, dropped blockers, self-blocks and cycles, and never
  puts an item before what it waits for.
  Why: what each item waits for is written once, on the item, where it changes.
- **The owner may rank open items in `work/order.md`**, a numbered list of item names, top
  first (`1. 012-search-ranking`). The table has four tiers: active items, then open blockers
  of active work, then ready items without an open draft blocker, then drafts and ready items
  waiting on drafts. A ready item stays in `1-ready/` while it waits on a draft. Within each tier listed items
  come first, in list order, unless an item waits on another; `work_index.py` rejects unknown
  and repeated names and skips done and dropped ones. Why: the owner's priority beats the
  computed tiebreaks, but never what an item waits for or the ready/draft split.
- **An item may name its kind on a `Kind:` line** (security, bug, build, architecture,
  performance, tests, feature, docs, ...): what the item is, while `Source:` says who filed it.
  Your dashboard shows it (`work_index.py --json` carries it). Why: placement in `work/order.md` follows the kind.
- **`Kind: map` items are never built.** Items with `Kind: map` hold unresolved decision maps, not
  build work: they are worked through `bc-plan-to-pipeline` (map mode), stay in `work/1-drafts/`, and never move to
  `work/1-ready/` or `work/2-active/`, nor are they claimed or built by a builder or drain, even when ordered ahead of build
  items. Why: a map's steps are decisions and research, so building one would act on questions
  nobody has answered yet.
- **`Needs owner: <what the owner must decide or do, and when>` flags owner work ahead.** Write
  it on any item that will need an owner decision or action before or during its build: a choice
  only the owner can make, an approval, an account or store action, a hands-on check. Remove it
  when that is settled, and record the decision as usual. Why: your dashboard shows it
  (`work_index.py --json` carries it), so the owner can plan time away.
- **`Changes UI: <what the user will see change>` flags UI work.** Write it on any item whose build
  changes what users see or operate: screens, controls, labels, keys, layout, styling. Leave it off
  otherwise, and keep it current when the plan changes. Why: your dashboard shows it
  (`work_index.py --json` carries it), so the owner can plan when to review UI work.
- **Never reorder `work/order.md`; place what you add or promote.** When it exists, each new
  item (or item moved between drafts and ready) goes inside its target tier
  (`ready` above the draft tier), ordered softly by `Replanning:` first in the draft tier, then the
  `Kind order:` ladder below (`*` for unlisted/missing kinds; `none` disables kind stacking;
  legacy `Top kinds:` falls back to a two-band ladder), then `Stages:` within the same kind band
  (several items in the same spot go oldest first). An item never goes above an item it waits on
  or below an item that waits on it. No other line moves. Create or update the item file first,
  then run `python3 .bc-agent/scripts/work_index.py --place`. Do not add the line by hand: once
  listed, `--place` and `--check` cannot tell it jumped ahead. When promoting a listed draft to ready,
  remove its old draft-tier line first, then run `--place`. Why: a line at the top of the draft tier
  already sits on the ready side of the boundary,
  so `--place` would not re-place it in its `Kind order:` band. Before adding a `Blocked by:` line
  that names an item listed below this one, check with the owner. `work_index.py --check` fails
  while the file leaves out an open item, lists an item on the wrong side of the ready/draft
  boundary, or lists an item above one it waits on, and says where the item goes. Why: the owner sets this
  order, in `order.md` or on a dashboard that writes it, and never puts a blocker below its
  dependant; an unplaced item or a new blocker silently pushed the owner's items to the bottom.
- **A building block gets its own item.** When two items would wait on one step of a third,
  that step becomes its own item, and both name it. Why: an item can only wait on a whole item,
  and a shared building block buried in a large item hides what is ready.
- **Before creating an item, look for overlap.** Search the open items and `work/0-ideas.md`.
  Fold the work into an existing item rather than starting a parallel one, and delete the idea
  lines the new item absorbs. Why: duplicated items drift apart and split one decision across two places.
- **One item, one deliverable.** Split an item that holds several deliverables that could ship
  and be used separately. Why: a large item's later parts block nothing but still hide behind its first.
- **Plan a draft before starting it.** Run `bc-plan-to-pipeline` on it from a settled source.
  The planner writes `Planned: bc-plan-to-pipeline <date>` under `Source:` once it has requirements
  and sliced `## Steps`. `work_index.py --check` warns about a ready item without that line.
  When the owner is away or the run is a drain and a question stays open, file it where the owner
  sees questions (check the project's or machine's instructions), never in chat. If no such place
  is usable, record `Waiting on owner: <question>` and name the item in the run report. Leave it
  in drafts and start the next eligible ready item in the same run.
- **Publish only complete plans to ready.** Apply `bc-plan-to-pipeline`'s readiness checks
  before putting the complete item in `work/1-ready/`. A new plan may enter ready directly;
  move an existing draft there with `git mv`. Keep incomplete plans in `work/1-drafts/` and
  active items in place. `bc-pipeline-to-done` picks up ready items only after their blockers
  finish. Readiness comes from the folder; do not write a `Ready for agent:` line.
- **`Waiting on owner: <question>` parks an item.** If the item is in `1-ready/`, move it back
  to `1-drafts/`. Record the owner's answer before removing the line. For an already-parked
  decision, an explicit grant of choice quoted in the run manifest counts as the owner's answer
  only for an already-stated recommendation that `bc-pipeline-to-done` can take under its
  reread-and-apply rule. Record the `DECISION:` before clearing the wait. Move to ready only
  when the planner's readiness bar is met and no `Replanning:` marker remains.
  Why: a question the owner has not answered must stop unattended work on it, visibly.
- **`Replanning: <reason> — decides: owner|agent` marks an item whose plan is being redone.**
  Write it in the item header (in `plan.md` for a folder item) when a review loop stops, a
  pressure test fails or the owner changes scope. Move a ready item back to `1-drafts/` in
  the same commit; an active item stays in `2-active/`. `decides:` names who settles the new
  plan; when it is the owner, ask where the owner sees questions, as for `Waiting on owner:`,
  which may stand beside it for that question. `bc-plan-to-pipeline` removes the line once the
  item is replanned. `work_index.py` marks both lines in the table and rejects either in `1-ready/`.
  Why: an item being reworked otherwise looks like normal progress, and the real story sits in
  run folders nobody reads.
- **Each replan gets an entry under `## Replan notes`,** newest last: the date; the trigger (which
  reviews or tests, and the unmodelled states, events, orderings or version pairings they
  exposed, each with the outcome it must reach); the owner's choice; what changed in the
  requirements and steps. Why: the next planner needs to know why the last plan failed.
- **A replan never unticks a landed step.** A step whose result the replan invalidates gets an
  indented `Superseded <date>: <why>; replaced by <step title>` line. Scope cut from the item
  becomes a new draft without a `Planned:` line, or an ideas line; a slice that was its
  own item and is dropped moves to dropped with its reason. Rewrite stale pending notes under
  the steps rather than leaving them. Why: ticks are the history your dashboard and `work/README.md` read, and an
  untick erases what landed.
- **An integration that changes a planned decision records the amendment.** When integrating
  changes or reverts what a step, the requirements or a recorded decision planned (for example
  the merged tree disproves a planned detail), add an indented
  `Amended <YYYY-MM-DD>: <what changed> because <evidence>` line under the step, and when the
  decision is also recorded elsewhere (a decision record, the log), record the amendment there,
  in the same commit as the change. The step keeps its tick and the item its state. Why: an
  amendment kept only in chat or a run folder is lost, and the next reader trusts a plan the
  tree no longer matches.
- **`Rounds: <n> blocking reviews, <m> replans` counts the churn.** Add it to the header at the
  item's first blocking review, raise a count at each blocking review and at each completed
  replan (when `bc-plan-to-pipeline` removes `Replanning:`, not when fixing stops), never
  reset it, and keep the line when the item is done. Why: counts that restart with each replan
  hide what an item cost.
- **A `Held by:` line says who is working on an item.** Its form is
  `Held by: <tool> <session> since <YYYY-MM-DD HH:MM> <UTC or +HH:MM>`: your agent tool
  (`pi`, `claude-code`, `codex`, ...), your session name or id without spaces, and when you
  started, for example `Held by: pi swift-otter since 2026-11-25 14:05 +01:00`. Add it under the
  other header lines in the commit that moves the item to `2-active/`, and when you resume an
  active item in your first commit on it (replacing a line another agent left only once you have
  checked that agent has stopped). Remove it in the commit with which you stop working on the item,
  even with steps left, and in the commit that moves it to done or dropped. A worker in a worktree
  leaves the line to the session that dispatched it. `work_index.py --check` warns about a
  malformed line and about one left in a done or dropped item.
  Why: your dashboard shows who holds each active item and since when (`work_index.py --json`); a line left behind
  looks like live work, and a missing one looks abandoned.
- **`Review:` and `Gate:` lines record a step's checks.** When a step is reviewed or the project's
  check (gate) command runs on it, add one line per result in the step's Notes, each on its own
  indented line under the step, oldest first, keeping earlier results:
  `Review: <approved | changes requested> by <reviewer> <YYYY-MM-DD>` (who reviewed: a reviewer
  agent or role, or `owner`) and `Gate: <pass | fail> <command> at <commit> <YYYY-MM-DD>` (the
  command as run and the short SHA the checked tree was built on), for example
  `Gate: pass make check at 3f2a9c1 2026-11-25`. Write them in the commit that ticks the step, or
  in the next commit on the item when the step stays open. `work_index.py --check` warns about a
  malformed line.
  Why: your dashboard shows whether each step passed review and the gate (`work_index.py --json`); a result left in
  chat or a run log is lost.
- **A step's tick and its results each have one writer.** Whoever builds a step ticks its checkbox
  in the change that lands it and reruns `python3 .bc-agent/scripts/work_index.py`, committing the
  regenerated index with the tick; when a separate session commits the builder's reviewed change,
  the tick rides in that change. When a step is reviewed, the session that runs review and the
  gate (the driver) writes the step's `Review:` and `Gate:` lines and the blocking-review count on
  the item's `Rounds:` line. Reviewers never edit the item.
  Why: two rules that each named a different owner for the same line leave a project with two
  writers or none, and your dashboard then shows a tick or a result nobody vouches for.
- **Five header lines record who directed and who did each phase.** `Planned by:`, `Built by:`
  and `Reviewed by:` name the planner, builder and approving reviewer. `Plan driver:` and
  `Build driver:` name the sessions that launched the planner and builder, at launch time.
  Write one run per line: `<harness> · <model>:<effort>` (for example `pi · anthropic/claude-opus-5-5:low`).
  Omit unknown harness or effort; omit the line if the model is unknown. Use `self` on a driver
  line only when the agent on the paired line worked directly, without a launcher. Omit `self`
  if that line is absent. Equal runs still count as two runs when one agent launched another.
  - **Planning:** the launcher passes its run as `Plan driver:` in the task and adds or corrects
    that line before promotion. The planner writes both planning lines when first planning the
    item. A launched planner given no value omits `Plan driver:`. Replans change neither line.
  - **Building:** the session landing a step replaces all three build lines in the landing commit,
    removing any it cannot fill. For a launched builder, use the recorded launcher's run even if
    another session lands the step. Builders and reviewers never write these lines. A step that
    builds nothing, such as a review or final check, changes none of them.
  Why: two writers can leave conflicting values, and guessed or stale names credit the wrong agent.
- **`Plan review:` records whether the plan cleared review before unattended handoff.** The planner
  writes `Plan review: <who, verdict>`, `Plan review: none: <reason>`, or `Plan review: pending`
  in the item header. Pending does not clear promotion.
- **Record spend only when measured.** When finishing an item, run
  `python3 .bc-agent/scripts/work_spent.py <item-name>` when the script is present. Paste a measured
  line unchanged as the last line of `## Outcome`, for example `Spent: 2h 10m active, 3.4M tokens,
  $5.20 (estimated; pi 3 sessions, claude-code no files, codex 0 sessions; other tools not counted)`.
  A partial measurement may say `cost unknown`. If it prints `Spent: not measured` or the script is absent,
  omit the line; never guess. `--json` lists the counted sessions. Why: the work index exposes
  the estimate to dashboards, where a guessed figure is worse than none.
- **Several items may be active at once.**
- **GitHub issues are optional.** When one exists, record its number on the item's `Issue:`
  line. Why: the folders are the source of truth; an issue is a pointer to them.
- **Undecided ideas and observations** are one line each in `work/0-ideas.md`. An idea
  becomes a numbered item in `work/1-drafts/` once someone decides to do it.
- **Open questions live in work items.** An unanswered question that blocks a piece of work
  is a step in that work item. A standalone question that someone must investigate is a
  planned work item whose answer lands in `docs/research/`. One not worth an item yet is a
  line in `work/0-ideas.md`. Why: `work/` stays the single place that shows what is pending.

Stages: now, next, later, unscheduled
Kind order: security, bug, build, tests, architecture, performance, *, docs, chore, polish

## Keep it current

| When you… | Do this |
| --- | --- |
| Start non-trivial work | Follow **Session handoffs first** in the root `AGENTS.md`, then read the items in `work/2-active/`, then pick context with [map.md](map.md). |
| Begin agreed work | Create the item from the template, or `git mv` it from `1-ready/` to `2-active/`, add your `Held by:` line in the same commit (see Work items), then run `python3 .bc-agent/scripts/work_index.py`. Plan drafts before starting them (see Work items). |
| Resume an active item | Replace or add the `Held by:` line with your own in your first commit on it. |
| Stop working on an item | Even with steps left: remove your `Held by:` line and commit. |
| Finish a step | Check its box in the item, add its `Review:` and `Gate:` lines (see Work items), then run `python3 .bc-agent/scripts/work_index.py`. |
| Finish an item | Only once the work is on the main branch and its full checks passed (until then the remaining review fixes and checks stay unticked steps; a worker in a worktree never moves an item). Fill `## Outcome` and record spend as described under Work items, remove the `Held by:` line, then `git mv` it into the closing `YYYY-MM/` folder under `3-done/` and run `python3 .bc-agent/scripts/work_index.py`. |
| Drop an item | Record why it was dropped and what remains in `## Outcome`, remove the `Held by:` line, then `git mv` it into the closing `YYYY-MM/` folder under `4-dropped/` and run `python3 .bc-agent/scripts/work_index.py`. Passing checks are not required. A worker in a worktree never moves an item. |
| Make an architectural or hard-to-reverse choice | Add a numbered record under `docs/decisions/` from [templates/adr.md](templates/adr.md). |
| Investigate something at length | Write it up in a dated folder under `docs/research/`. |
| Sharpen domain vocabulary | Update `docs/glossary.md`. |
| Learn a recurring command | Add it to [references/commands.md](references/commands.md). |
| Learn a durable fact with no better home | Append one to three lines to [log.md](log.md). |
| Find a page that is wrong | Fix it in the same commit. Never leave a stale claim. |

## Discipline

- Do not invent facts. Mark anything unverified as unverified.
- Inspect `git status` first, stage only your own changes, and commit before finishing.
- Validation commands: [conventions/validation.md](conventions/validation.md). Git and
  publishing: [conventions/git-and-commit-policy.md](conventions/git-and-commit-policy.md).
