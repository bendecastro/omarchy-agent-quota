# <title>

Why: <the problem or goal, in one or two sentences>
Done when: <the observable outcome that means this is finished>
Stage: <one of the stages on the `Stages:` line in .bc-agent/AGENTS.md>
Blocked by: <full names of the items this waits for, such as 012-search-ranking, or "nothing">
Issue: <optional issue number; delete the line when there is none>
Kind: <optional: security, bug, build, architecture, performance, tests, feature, docs, ...; delete the line when unclear>
Needs owner: <optional: what the owner must decide or do, and when; delete the line when nothing, or once it is settled>
Changes UI: <optional: what the user will see change, e.g. new launcher box in the side panel; delete the line when the build changes nothing users see or operate>
Source: <optional: the skill or review that produced this item, e.g. bc-plan-to-pipeline; delete the line when unknown>
Who else runs this: <for changes to a concept body or other public instructions, name two project kinds unlike this one and what the rule does in each; delete this line for other changes>
Planned: <written by bc-plan-to-pipeline once it has planned this item, e.g. bc-plan-to-pipeline 2026-11-24; delete the line until then>
Dependencies: <required before moving to 1-ready/: none new, may add <name> (<why>) (owner's answer, <date>), or the owner's refusal; written by bc-plan-to-pipeline>
Waiting on owner: <optional: the question that parks this item; delete the line when there is none, and never keep it in 1-ready/>
Replanning: <optional: why the plan is being redone — decides: owner or agent; never kept in 1-ready/; delete the line when there is none>
Rounds: <optional: <n> blocking reviews, <m> replans; added at the first blocking review, counts never reset; delete the line until then>
Plan driver: <optional: the run that launched the planner, or self when none did; written by the planner; delete the line when not known>
Planned by: <optional: <harness> · <model>:<effort>, e.g. pi · anthropic/claude-opus-5-5:low; delete the line until planned>
Build driver: <optional: the run that launched the builder, or self when none did; written when a step lands; delete the line until then>
Built by: <optional: <harness> · <model>:<effort>; written when a step lands; delete the line until then>
Reviewed by: <optional: <harness> · <model>:<effort>; written at review; delete the line until then>

## Steps

- [ ] <first step>

## Outcome

<Filled when the item is finished or dropped: what happened, or why it was dropped.>
