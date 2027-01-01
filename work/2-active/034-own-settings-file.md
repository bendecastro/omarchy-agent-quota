# Give Agent Quota its own settings file

Why: The plugin's settings sit inside Omarchy's 258-line `shell.json`, where a typing mistake resets the whole shell. The owner wants one small, commented file for this app, and the two items after this one add settings to it.
Done when: `~/.config/agent-quota/settings.conf` holds every setting, the Settings panel and a text editor both change it live on all monitors, and existing users keep their settings without doing anything.
Stage: now
Blocked by: nothing
Kind: feature
Changes UI: "Edit settings file" opens the new file; one line under it names a settings line the plugin could not read
Source: owner interview, 2027-01-01
Planned: bc-draft-to-ready 2027-01-01
Dependencies: none new
Plan driver: self
Planned by: pi · anthropic/claude-opus-5-6:high
Built by: pi · openai-codex/gpt-6.3-astra:low
Plan review: none: cheap to undo, and every diff is reviewed before the next item builds on it; the owner looks at the live bar before a push
Rounds: 2 blocking reviews, 1 replans
Reviewed by: pi · anthropic/claude-opus-5-6:medium, rechecks openai-codex/gpt-6.3-astra:medium and round-3-reviewer
Gate: `scripts/gate` passed on 4bb8a78 (2027-01-01)

## Requirements

1. **File.** `${XDG_CONFIG_HOME:-~/.config}/agent-quota/settings.conf`. Created complete and commented when missing, in this style (the two later items add their own lines):

   ```
   # Agent Quota settings. Changes apply when you save.

   # Providers, in bar order
   #   on      always on the bar
   #   auto    appears when there is something to act on
   #   off     not shown anywhere
   claude = on
   codex  = on
   gemini = auto
   grok   = auto
   muse   = auto

   # 5-hour window: full, gauge, off
   5-hour-window = full

   # Percentages and reset countdowns on the bar: on, auto, off
   percentages = auto
   countdowns  = auto

   # Badge for banked resets: on, off
   banked-resets = on

   # Text size, and space on each side, in pixels
   font-size = 11
   margin    = 7.5

   # Keyboard shortcut: set in ~/.config/hypr/bindings.lua
   # (Settings > Keyboard shortcut shows the current one and opens that file)
   ```
2. **Reading.** `key = value`, any spacing, any letter case, `#` comments on their own line or after a value, CRLF tolerated. A key given twice: the last one wins. A missing key means its default (providers: `auto`, placed after the listed ones in the built-in order). An unknown key or value never breaks the rest: that setting falls back to its default and the line is reported.
3. **Writing from the panel.** Read the file as it is now, change only the lines concerned, keep every other byte: comments, spacing, blank lines, unknown lines. Moving a provider swaps whole provider lines (trailing comment included) between the places provider lines already occupy. A missing key is added beside its group. Write atomically; a symlinked file must stay a symlink (people link dotfiles).
4. **Migration.** When the file does not exist, build it from the plugin's entry in `shell.json` (the widget's injected settings), defaults for the rest. After that `shell.json` is never read for these settings nor written by the plugin. Do not delete the old keys from `shell.json`: the docs say they are ignored. Never overwrite a settings file that exists but cannot be read.
5. **Several bars.** Only the host bar reads, watches and writes the file and shares the result, like the readings. A bar added later gets the current settings at once. If the host leaves, the next one takes over without losing a change. A new install must not flash default pills before the file or the injected settings are known if that can be avoided simply.
6. **Live edits.** Saving in an editor, including editors that replace the file, applies without a shell restart. Use the same belt and braces as `drains.json` (watch plus poll).
7. **Panel.** "Edit settings file" opens the file with `omarchy-launch-editor`. When lines were not understood, one plain line above that button names the first, e.g. `Line 9 not understood: grok = quite`.
8. **Manifest.** Remove the `defaults` and `schema` of settings that moved, so Omarchy's widget settings offer nothing dead. `omarchy plugin validate .` and `scripts/check-marketplace.mjs` pass. Replace the tests that used the schema as their source.

### State model

| State | Event | Next |
| --- | --- | --- |
| no file | host starts | file written from injected settings; those settings in use meanwhile |
| no file | writing fails (read-only home) | injected settings in use; a panel change is not applied and the panel says so; no retry loop |
| file empty or unreadable | host starts | injected settings or defaults in use; a panel change is not applied and the panel says so; nothing is written; a later good file is read and shared |
| file read | panel change, writing fails (read-only file) | not applied, and the panel says so; the next panel change tries again from the file's text |
| file read | panel change | newest text re-read, lines changed, written, shared with all bars |
| file read | edited outside | re-read, shared with all bars |
| file read | deleted outside | last settings stay in use; the next panel change writes a full file from them; a cold start without a file imports injected settings or defaults again |
| file read | unreadable or momentarily empty (editor mid-save) | last settings stay in use; nothing is written |

## Steps

- [x] Parser, writer, migration and defaults as pure functions in `Settings.js`, test first: round trip keeps every byte, moving, missing keys, duplicates, bad lines, CRLF, migration from real-shaped `shell.json` entries (including absent `autoProviders` and leftover `showPace`).
- [x] Host-owned file in `BarWidget.qml` / `ShellState.js` replacing the `omarchy-bar set` queue; panel line for unread lines; extend `tests/qml` for a live edit, a panel change and a host hand-over on real files.
  Amended 2027-01-01: A cold start after deletion imports injected settings or defaults because no second persistent copy exists.
- [x] Docs in the same change: rewrite `docs/settings.md` for the file, `README.md` where it mentions settings, `.bc-agent/conventions/file-layout.md`, and a new `docs/decisions/0006-own-settings-file.md` (why not `shell.json`, what is lost: `omarchy bar set` and Omarchy's widget settings no longer change these options).

## Replan notes

### 2027-01-01

Trigger: two blocking reviews in a row, each on a path the state model did not have.

- First review: shell starts while the file is empty or unreadable. Must use the injected settings or defaults, never write. Fixed in 7c93bc4; the recheck confirms it.
- Recheck: a panel change cannot be saved (read-only file), the file is then made writable, hand-edited to exactly the panel's text, and that edit undone. The undo must win. Today the bar keeps the panel's value and the next panel change writes it over the undo (`ShellState.unsavedOver` is never cleared when the file matches).

Owner decides: drop "a panel change that cannot be saved still applies for the session" (recommended: the change is not applied and the panel says the file could not be saved; `unsavedOver` and this whole path go away), or keep it and clear the remembered text when the file matches.

Decided by the owner, 2027-01-01: drop it.

Expected change: a few lines in `BarWidget.qml` and `ShellState.js`, two state-model rows, one sentence in `docs/settings.md`.

## Outcome

Built 2027-01-01 in `337fe1e`, `2d0bef0`, `7c93bc4` and `46fcd68`. All settings now live in `~/.config/agent-quota/settings.conf`; existing ones are copied once from `shell.json`. The owner dropped "a change that cannot be saved still applies for the session" after two reviews: it is refused and the panel says so. That message stays until the next successful change. The owner has not seen it on the live bar yet.
