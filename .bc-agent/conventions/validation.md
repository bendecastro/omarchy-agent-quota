# Validation

Run from the repository root. `bc-pipeline-to-done` reads this page to know what "validated" means.
Each stage has one owner. Toolchain: Node.js (built-in `node:test`, no npm dependencies).
There is no build step, typecheck or linter yet; `qmllint` exits 255 with no output on these
files and is not used until that is understood.

## While working

Owner: the worker, job or reviewer. Run targeted checks only: typecheck, lint, and the unit
tests affected by the change (name the test files or IDs; find them by searching the tests for
the changed names, messages and user-typed strings, not by file name). Workers, jobs and
reviewers run no browser or e2e tests and not the full gate. Set the targeted-check budget
from observed run times; leave it unmeasured until there is evidence.
Why: each full run costs minutes and parallel workers multiply it; the full gate runs once on
the integrated tree.

```sh
node --test tests/unit/Refresh.test.mjs       # batch selection, retry delays, manual refresh floor and wake grace
node --test tests/unit/Usage.test.mjs         # made-up Omarchy records, pace grids, burst history and freshness
node --test tests/unit/Privacy.test.mjs       # planted values in a disposable Git repository
node scripts/check-privacy.mjs    # tracked working-tree files; reports locations, not values
node scripts/check-marketplace.mjs # Omarchy Plugin Marketplace submission blockers on tracked files
node --test tests/unit/Visibility.test.mjs     # Auto reveal reasons, freshness, details and nudges
node --test tests/unit/Card.test.mjs           # shared why lines and reset-credit text
node --test tests/unit/RecordsReader.test.mjs # record reloads, shared history, freshness and bar snapshots
node --test tests/unit/Lifecycle.test.mjs     # multi-tick reset/skew/failure crossovers and cross-window state matrix
node --test tests/unit/ShellState.test.mjs    # several bars: one reader, shared readings, refresh and sign-in hand-offs
node --test tests/unit/ProviderItem.test.mjs   # ProviderItem.qml: record reading and clicks
node --test tests/unit/SettingsPopup.test.mjs  # SettingsPopup.qml, HoverCard.qml, Pace.js, i18n labels
scripts/qml-test                  # SettingsPopup keyboard navigation, failed reading age, shared history and three bars sharing one reader on Omarchy
```

Node widget tests load QML and JavaScript source text and run its JavaScript in `node:vm`; they never start
Quickshell or poll providers. Never commit real usage records: they contain account data.

On Omarchy run `omarchy plugin validate .` and `omarchy agent look plugin .` to check
loading and rendering against the usage records. For a read-only preview, shadow
`omarchy-agent-usage-update` with a temporary no-op on PATH.

The `qml` stage in both gate modes skips with a message unless `qs`, Qt 6 QtTest and
`/usr/share/omarchy/shell/` are available. `scripts/qml-test` replaces only the layer-shell
surface of a temporary SettingsPopup copy with an offscreen Qt window. QtTest sends keys
through Omarchy’s PanelKeyCatcher and checks row order, provider columns, provider modes, Bar details,
the first switch to Settings and the pill's 5-hour separators. It uses default fixture props, a temporary home and runtime directory,
and no desktop session. Update `tests/qml/shell.qml` when Settings rows change. The same run then starts
three real bars on made-up records (`tests/qml/ThreeBars.qml`) and checks that one of them reads for all: at the
start, on a poll, a record change, a new setting and a refresh, and when a bar is added or the reading one leaves.

Run `scripts/hover-look` for the [hover visual check](../../docs/design/README.md#checks).
It uses Quickshell and Omarchy shell with made-up snapshots and no desktop session.
A load failure or missing PNG fails the command. Inspect the printed folder by eye;
this does not test pointer activation or placement on the live bar.

Run `scripts/perf-look` before and after a performance change. It runs the real bar widget offscreen on
made-up records at two sizes (1 monitor with small records, 3 monitors with large ones) and prints two tables:
work counts, which do not depend on load, and timings against the agreed targets. `scripts/perf-look <commit>
<commit>` compares two commits by taking turns between them. Timings count only when the CPU is under 25% busy
(waiting for the disk counts as busy) before and after a run; `--wait <seconds>` limits the wait for that (default 300, `--wait 0` for counts only).
Exit 0 means measured, including `missed`; 3 means the counts are valid but the timings are `not measured`; 1 is
an error. It does not cover the live bar, the GPU or the layer-shell surface. Run it by hand, never from
`scripts/gate`. It counts calls by matching `function <name>(` lines and stops if one is renamed: then update
`count_calls` in the script.

Live check for QML changes: the offscreen test does not cover the layer-shell surface, so before
pushing run `scripts/bar-look`. It fast-forwards the installed plugin to this checkout's committed
`HEAD` (no push needed), checks the installed commit equals `HEAD`, restarts the Omarchy shell, waits until the focused
monitor's bar strip has changed once and four captures a second apart then match within 10%
(the bar draws its widgets over several seconds; a clock tick can still end the wait early), fails on QML errors from this plugin in the shell
journal, and prints the path of the last capture; inspect it by eye. `--installed` skips the
update and checks what is already installed. It proves the installed commit, no QML errors and
the bar as drawn; it does not open the hover card on the live bar or check pointer placement.
It restarts the owner's shell, so run it by hand or as an agent the owner has allowed to refresh
the bar, never from `scripts/gate`. A plugin reload has kept stale QML before, and `qmlformat`
alone missed a runtime error.

## Quick gate

Owner: the session that integrates changes. `scripts/gate quick` runs the fast stages only
(privacy, marketplace blockers, `omarchy plugin validate` on the committed tree when `omarchy` is installed, JSON parsing, every unit test, offscreen Settings keys when available). Run it on the integrated tree and start the full gate only
when it passes. Why: a minute here saves a full gate run that a fast suite would have failed.

A `pre-push` hook (`scripts/hooks/pre-push`, enable once per clone with `scripts/enable-hooks`) runs the quick
gate and blocks the push when it fails. Read a check's exit code before committing; never pipe it through
`tail` or chain it with `;` in front of `git commit` or `git push`. Why: on 2026-12-15 both patterns pushed
or committed a failing tree.

The privacy stage rejects email addresses (except domains ending in `.invalid`), JWTs,
secret keys and populated token fields. This pattern check does not replace reviewing fixtures.

The marketplace stage repeats the blocking checks of the Omarchy Plugin Marketplace submission CI
on tracked files: manifest fields and limits, entry points, root README, LICENSE and preview, no
symlinks, and its security patterns. The validate stage runs `omarchy plugin validate` on a
`git archive` export of `HEAD`, and skips with a message where `omarchy` is absent (CI). Neither
covers the maintainer review, the submission form or the non-blocking compatibility check; re-read
the marketplace's `SUBMISSION.md` before submitting.

## Full gate

Owner: the session that integrates changes. `scripts/gate` holds every step (install,
typecheck, lint, all tests including every browser/e2e test, build) and runs them directly,
so local runs and any CI use the same file. Check required inputs before expensive stages,
even inputs only used on a failure path. Stop if a required input for the selected mode is
missing. Once ready, the gate runs independent stages even after one fails and lists each
failed stage with an actionable reason in the summary. A stage name plus “check failed” or an exit
status is not a reason; tell the reader what input or condition failed. Skip checks whose prerequisite failed.
Why: missing inputs can waste a full run, and a list of names alone can hide why it failed.
Start it in the background with a wake, through the machine's offload wrapper if its agent
instructions name one and the gate does not already offload its stages; otherwise run the script directly.
Set the project's full-gate budget from observed run times on the host that runs it. If set,
pass it to the wrapper's budget option if available; otherwise time the run.
Never wrap the gate in `timeout`: an over-budget run must finish so you can see which stages were slow.

```sh
scripts/gate
```

- Run it once per integrated tree and record the tree SHA (`git rev-parse HEAD^{tree}`) and
  the result in the work item's evidence. A parallel reviewer reports the gate as pending
  instead of rerunning it; the parent combines the gate result with the review verdict before landing.
  Why: the same tree gives the same result; a second run only adds minutes.
- Run one full gate at a time on a host; queue the others (an offload wrapper may do this).
  Why: two gates on one host slow each other and the owner's machine.
- For a flaky failure, rerun only the failing tests, never the whole gate in a loop. A test
  that fails on the rerun too is a failure, even when it is on a known-flaky list.
- Investigate repeated overruns: compare stage timings and file a follow-up when the slowdown
  is worth fixing. An overrun alone does not block feature work. Why: the budget reveals rising
  validation cost without replacing the gate's pass/fail result.

## First Python test dependency

Declare the dependency in the project's test extra, dependency group or test requirements file.
If the project already declares an environment command, use it to provision that set and run
its normal test command in both gate modes that need it (for example `uv run --group test pytest`
for a uv project with a `test` group). Do not add a competing environment or rely on shell activation.

Otherwise, add `/.venv/` to the root `.gitignore`. In `scripts/gate`, run from the project root and
replace the `stage todo` line with this block, before the quick/full split. This example uses a
declared `requirements-test.txt` and unittest; substitute the project's test command and, for a
`pyproject.toml` test extra, use `-m pip install '.[test]'` instead of `-m pip install -r requirements-test.txt`.

```sh
python_test_environment() {
  if [[ ! -x .venv/bin/python ]] || ! .venv/bin/python -m pip --version >/dev/null 2>&1; then
    python3 -m venv .venv
  fi
}
require test-requirements 'requirements-test.txt is not readable' test -r requirements-test.txt
if stage test-environment 'could not provision .venv; check venv/ensurepip support' python_test_environment &&
   stage test-dependencies 'could not install declared test dependencies' .venv/bin/python -m pip install -r requirements-test.txt; then
  stage unit 'unit tests failed; failing test names are in the unit output above' .venv/bin/python -m unittest discover
fi
```

Run any other checks that use these dependencies through the same interpreter, only after successful
provisioning. Do not fall back to system pip; an install failure fails the dependent stage. Leave
no-dependency Python and non-Python gates on their existing commands.

## Release

Owner: the session cutting a release. **TODO:** none yet. There is no deploy step of its own: the
installed plugin is a git checkout at `~/.config/omarchy/plugins/bc.agent-quota`, and
`omarchy plugin update bc.agent-quota --yes` moves it to the remote tip.

## Baseline checks

```sh
git status --short
```

- Do not claim build/test/runtime validation was run unless it actually ran.
- Add newly discovered canonical commands here and to `../references/commands.md`.

## Test levels

The `bc-tdd` skill defines these levels.

- Level 1: unit (example-based) tests — on.
- Level 2: evidence is required for logic with a statable rule; property-based tests are the default
  for wide input domains. An exhaustive table or the runner's own generator also satisfies the level when it gives equally
  discriminating evidence; name the invariant and any remaining gap. Run these checks inside
  the project's test command, with no separate gate. **TODO:** if a library is needed and
  approved, name it here (Hypothesis, fast-check or proptest) and add it as a dev dependency.
  For Python, follow [First Python test dependency](#first-python-test-dependency).
  Keep the local failure cache out of version control (Hypothesis already writes its own
  `.gitignore` inside `.hypothesis/`; add any other library's cache to `.gitignore`). It is
  machine-local state: add it to a sync tool's ignore list only when the project sits in a folder a sync tool
  replicates.
- Level 3: off

<!-- Only the owner turns Level 3 (formal verification) on, one line per component: -->
<!-- Level 3: on — <component path> — <tool> <pinned version> — spec: <spec file> — command: <proof command> -->
<!-- A refused Level 3 suggestion is recorded so agents stop re-suggesting it: -->
<!-- Level 3 declined: <component>, <YYYY-MM-DD>, <reason> -->
