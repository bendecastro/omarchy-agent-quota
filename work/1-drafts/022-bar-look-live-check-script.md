# One command for the live bar check

Why: the validation convention asks for a live check after a full Omarchy shell restart, and nothing does it. In the 2026-12-20 pill audit it was hand-built four times as a ten-line shell block; one capture caught a half-drawn bar after a fixed sleep and had to be retaken.
Done when: `scripts/bar-look` installs the checkout's current commit, restarts the shell, waits until the bar has settled, fails when the journal shows a QML error from this plugin's start, and prints the path of a capture of the bar strip; `.bc-agent/conventions/validation.md` names it as the live check.
Stage: next
Blocked by: nothing
Kind: tests
Source: self-improve (`~/Sync/Automation-reports/agent-reflect/2026-12-20-omarchy-agent-quota-pill-audit-session.md`, proposal 2; owner picked it 2026-12-20)
Planned: bc-draft-to-ready 2026-12-20
Planned by: pi · anthropic/claude-fable-5-2
Dependencies: none new (`omarchy`, `omarchy-restart-shell`, `journalctl`, `grim`, `hyprctl`, `jq` are already on the machine the live check needs)
Weight: one bash script in the style of `scripts/hover-look`. Considered and not built: an offscreen capture of `BarWidget.qml` (it needs the shell's bar model and would not prove the installed plugin), pointer simulation for the hover card, a gate stage (the gate must not restart the owner's shell).
State model: none, the script keeps no state; each run leaves one capture folder
Plan review: pending

## Requirements

- **What it runs**, in order, from the repository root:
  1. Refuse to run, with a one-line reason and exit 1, when a needed command is missing, when the working tree has uncommitted changes, or when `HEAD` is not on `origin/main` (the installed plugin updates from the remote, so an unpushed commit would be checked as the old one). `--installed` skips the update and these two git checks, for checking what is already installed.
  2. `omarchy plugin update bc.agent-quota --yes`, then confirm the installed checkout (`~/.config/omarchy/plugins/bc.agent-quota`) is at the repository's `HEAD`; otherwise exit 1 naming both commits.
  3. Note the time, run `omarchy-restart-shell` detached with its output discarded.
  4. Wait for the bar to settle: capture the bar strip of the focused monitor once a second and stop when two captures in a row are byte-identical and at least 5 seconds have passed since the restart; give up after 40 seconds with exit 1. Why not a fixed sleep: a 14-second sleep captured a half-drawn bar on 2026-12-20.
  5. Read `journalctl --user` since the noted time and exit 1, printing the lines, when any line matches `TypeError`, `ReferenceError` or a QML error that names `bc.agent-quota`. The Quickshell warning "is outside of the config folder" is expected and is not an error.
  6. Print one line: the path of the final capture. Captures go in a new `mktemp -d` folder under `${XDG_CACHE_HOME:-~/.cache}` named `quota-bar.XXXXXXXX`; the folder is kept on success and removed on failure.
- The capture is the top 40 logical pixels of the focused monitor, using its position, width and scale from `hyprctl monitors -j`.
- The script opens no window and moves no pointer. It does restart the owner's shell, so it is run by hand or by an agent the owner has allowed to refresh the bar, never from `scripts/gate`.
- `.bc-agent/conventions/validation.md`: the live-check paragraph names `scripts/bar-look`, says what it proves (installed commit, no QML errors, the bar as drawn) and what it does not (the hover card on the live bar, pointer placement).
- `work/0-ideas.md`: the line "Add an offscreen capture for the bar pill itself" is replaced by one that keeps what remains open: no check opens the hover card on the live bar.

### Test seams

- `bash -n scripts/bar-look`, and `shellcheck` when it is installed.
- Refusals are checked without restarting anything: run with a dirty tree, and with `PATH` lacking `grim`, and expect exit 1 with the reason before any `omarchy` command runs (put the refusal checks first in the script so this holds).
- One real run on omarchy by the builder's parent, who reads the printed capture. The builder does not restart the shell.

## Steps

- [ ] Write `scripts/bar-look` to the requirements, executable, with the refusal checks first. Done when `bash -n` passes, the two refusal runs exit 1 with their reasons and no `omarchy` command has run, and `scripts/gate quick` still passes. Out of scope: running the restart, gate wiring, offscreen bar capture, hover or pointer checks.
- [ ] Update `.bc-agent/conventions/validation.md` and `work/0-ideas.md` as required. Blocked by: the script step. Done when both state the above and `python3 .bc-agent/scripts/work_index.py --check` passes. Out of scope: other conventions.
- [ ] Parent: one real run on omarchy; read the capture. Done when the path printed shows the settled bar and the run is recorded in Outcome. Out of scope: fixing bar findings.

## Schedule: no slow steps

## Outcome
