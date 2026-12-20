# One command for the live bar check

Why: the validation convention asks for a live check after a full Omarchy shell restart, and nothing does it. In the 2026-12-20 pill audit it was hand-built four times as a ten-line shell block; one capture caught a half-drawn bar after a fixed sleep and had to be retaken.
Done when: `scripts/bar-look` installs the checkout's current commit, restarts the shell, waits for the bar to draw, fails when the journal shows a QML error from this plugin's start, and prints the path of a capture of the bar strip; `.bc-agent/conventions/validation.md` names it as the live check.
Stage: next
Blocked by: nothing
Kind: tests
Source: self-improve (`~/Sync/Automation-reports/agent-reflect/2026-12-20-omarchy-agent-quota-pill-audit-session.md`, proposal 2; owner picked it 2026-12-20)
Planned: bc-draft-to-ready 2026-12-20
Planned by: pi · anthropic/claude-fable-5-2
Dependencies: none new (`omarchy`, `omarchy-restart-shell`, `journalctl`, `grim`, `hyprctl`, `jq`, ImageMagick's `magick` are already on the machine the live check needs)
Weight: one bash script in the style of `scripts/hover-look`. Considered and not built: an offscreen capture of `BarWidget.qml` (it needs the shell's bar model and would not prove the installed plugin), pointer simulation for the hover card, a gate stage (the gate must not restart the owner's shell).
State model: none, the script keeps no state; each run leaves one capture folder
Plan review: reviewer subagent (Claude Opus 5.5), approved on the second round
Rounds: 1 blocking review, 0 replans
Built by: pi · anthropic/claude-opus-5-5:medium
Reviewed by: pi · anthropic/claude-opus-5-5:medium
Gate: pass 2026-12-20 at eaf7369 (quick gate locally, full gate on the offload host)
Review: changes requested 2026-12-20 at fe323ee (the restart cover's fade could count as the change; convention text and work index stale); fixed in eaf7369, not re-read, checked by a fifth real run

## Requirements

- **What it runs**, in order, from the repository root:
  1. Refuse to run, with a one-line reason and exit 1, when a needed command is missing, when the working tree has uncommitted changes, or when `HEAD` does not equal `origin/main` (the installed plugin updates to the remote tip, so an unpushed or older commit would not be the one checked). `--installed` skips the two git checks, the update and step 2's comparison, and prints the installed commit, for checking what is already installed.
  2. `omarchy plugin update bc.agent-quota --yes`, then confirm the installed checkout (`~/.config/omarchy/plugins/bc.agent-quota`) is at the repository's `HEAD`; otherwise exit 1 naming both commits.
  3. Note the time as an epoch, then run `omarchy-restart-shell` in the foreground with its output saved to `restart.log` in the capture folder; when it exits non-zero, print the log and exit 1. Why foreground: the restart holds a still of the old screen over everything until it exits, so captures taken while it runs show the old bar.
  4. Wait for the bar to draw: wait one second (the restart's cover of the old screen fades for 420 ms, and a capture of it would count as the change), then capture the bar strip of the focused monitor once a second; stop once the strip has changed at least once since the first capture and four captures in a row then show no pixel differing by more than 10% (`magick compare -metric AE -fuzz 10%` gives 0 three times running); give up 40 seconds after the restart returned, with exit 1 and the captures kept. Amended 2026-12-20 after three real runs on the owner's desktop. Byte-identical captures never happen: the bar is translucent and about 40 of 96,000 pixels flicker by a few levels between any two captures. When the restart returns, the bar shows only its first widget and stays like that for several seconds, so neither a short fixed wait nor stability alone works; the journal logs nothing when the rest arrive. If a bar ever comes up complete before the first capture, the script fails at 40 seconds with its captures as evidence, which is the safe direction. A clock minute or a music title changing while the bar is half-drawn can still end the wait early, so the capture is read, not trusted.
  5. Read `journalctl --user -t omarchy-shell --since @<epoch> -o cat` (the shell logs under that tag) and exit 1, printing the lines, when a line contains `bc.agent-quota` and matches `TypeError|ReferenceError|Error|is not a type|Cannot`, except the expected warning "is outside of the config folder". Errors from other plugins are not this script's business.
  6. Print one line: the path of the final capture. Captures go in a new `mktemp -d` folder under `${XDG_CACHE_HOME:-~/.cache}` named `quota-bar.XXXXXXXX`; the folder is kept on success and after a failure in steps 3 to 5, where its log and captures are the evidence (print its path); it is removed when the script refuses in step 1 or 2.
- The capture is the top 40 logical pixels of the focused monitor, using `hyprctl monitors -j`: `grim -g "<x>,<y> <width/scale, rounded down>x40"` (grim takes logical pixels; hyprctl reports width in physical pixels).
- The script opens no window and moves no pointer. It does restart the owner's shell, so it is run by hand or by an agent the owner has allowed to refresh the bar, never from `scripts/gate`.
- `.bc-agent/conventions/validation.md`: the live-check paragraph names `scripts/bar-look`, says what it proves (installed commit, no QML errors, the bar as drawn) and what it does not (the hover card on the live bar, pointer placement). In the same file, correct the Release paragraph's statement that Omarchy loads a separate copy from an older private plugin folder: the installed plugin is a git checkout at `~/.config/omarchy/plugins/bc.agent-quota`.
- `work/0-ideas.md`: the line "Add an offscreen capture for the bar pill itself" is replaced by one that keeps what remains open: no check opens the hover card on the live bar.

### Test seams

- `bash -n scripts/bar-look`, and `shellcheck` when it is installed.
- Refusals are checked without restarting anything, in a way that stays safe when the refusal code is wrong. Each refusal run (dirty tree; `grim` missing) uses a temporary `PATH` folder holding stub `omarchy`, `omarchy-restart-shell` and `omarchy-shell` that write a marker file and exit 0, plus links to the real `bash`, `git`, `hyprctl`, `jq`, `journalctl` and the coreutils the script uses (and `grim` except in the missing-`grim` run). Each run must exit 1 with its reason and leave no marker file. The dirty-tree run happens in a temporary clone, not this checkout.
- One real run on omarchy by the builder's parent, who reads the printed capture. The builder does not restart the shell.

## Steps

- [x] Write `scripts/bar-look` to the requirements, executable, with the refusal checks first. Done when `bash -n` passes, the two stubbed refusal runs exit 1 with their reasons and no marker file exists, and `scripts/gate quick` still passes. Out of scope: running the restart, gate wiring, offscreen bar capture, hover or pointer checks.
- [x] Update `.bc-agent/conventions/validation.md` and `work/0-ideas.md` as required. Blocked by: the script step. Done when both state the above and `python3 .bc-agent/scripts/work_index.py --check` passes. Out of scope: other conventions and other paragraphs of that file.
- [x] Parent: one real run on omarchy; read the capture. Done when the path printed shows the drawn bar and the run is recorded in Outcome. Out of scope: fixing bar findings.

## Schedule: no slow steps

## Outcome

`scripts/bar-look` installs the pushed commit, restarts the shell in the foreground, waits for the bar to draw, fails on this plugin's QML errors and prints a capture path. The last real run on omarchy (eaf7369) exited 0 and its seventh capture showed the complete bar with the Claude pill.

The planned settle rule did not survive the real desktop and step 4 was amended three times, over five real runs: captures are never byte-identical on a translucent bar, the bar sits half-drawn for several seconds after the restart returns, and the restart cover's fade had to be skipped. The worker's stubbed runs cover the refusals, the journal filter and the commit checks; the final wait loop is checked only by the real runs and the review's trace. Known gap: a clock minute or music title changing while the bar is half-drawn can end the wait early, so the capture is still read by eye. Nothing opens the hover card on the live bar (ideas file).
