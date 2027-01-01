# Honest marks, calm refreshes and a quieter panel

Why: A council design review on 2027-01-01 found places where the plugin looks healthy when it is not, moves without being asked, or misleads. The owner chose all thirteen changes.
Done when: Every requirement below holds on the live bar, its docs say so, and the offscreen pictures show it.
Stage: now
Blocked by: 034-own-settings-file, 035-quiet-providers
Kind: feature
Changes UI: `?` on an On pill with an old reading; no dimming or moving cards on background checks; no highlighted button when the panel opens; readable colours on light themes; Off rows stay in place; tooltips on Auto and Quiet
Source: council design run, 2027-01-01; owner picked everything on the list
Planned: bc-draft-to-ready 2027-01-01
Dependencies: none new
Plan driver: self
Planned by: pi · anthropic/claude-opus-5-6:high
Build driver: pi · anthropic/claude-opus-5-6:high
Built by: pi · openai-codex/gpt-6.3-astra:low
Plan review: none: two council rounds tested the claims, every diff is reviewed before it lands, and the owner looks at the live bar before a push
Review: OK after two fixes
Reviewed by: pi · openai-codex/gpt-6.3-astra:medium
Gate: `scripts/gate` passed on b5f582f
Rounds: 2 blocking reviews, 0 replans

## Requirements

a. **Old reading on an On pill.** An On pill shows `?` exactly when an Auto pill would, and then no gauges, percentages or countdowns. While Auto stays calm about a stale reading, On shows its logo without old numbers. See the table for a paused login.
b. **Background checks are silent.** Routine polls, reset polls and wake-ups dim no pill, turn no arrows and add no "Refreshing…", "Updated just now" or "Another refresh is running" line. Those appear only for a refresh the user asked for (a button, a middle-click), also when that click lands while a background check is already running. A failure, and the age of an old reading, show whoever asked.
c. **Unreadable renewal value means off.** `renew-claude = of`, or nothing after the `=`, turns that renewal off and is named in the panel like any bad line. A missing line still means on. Other settings keep falling back to their defaults.
d. **Panel cursor.** As in Omarchy's own panels (`cursorActive` in `/usr/share/omarchy/shell/plugins/agents/Panel.qml`):
   - No button is highlighted after opening, by mouse or by shortcut, in any view. The first arrow key (or h/j/k/l) only reveals the cursor; Enter and Space do nothing until then. Tab and Escape work as today.
   - Hovering with a moving pointer still moves the cursor. When the highlighted button disappears, the highlight goes too, and Enter and Space do nothing until the next arrow key or real pointer movement. A button sliding under a resting pointer does not count.
   - A view opened with the keyboard from a highlighted button keeps the cursor visible in the new view.
e. **Quiet's red gauge only after real use.** Recent use compares the same limit with itself: match windows by duration and occurrence, never by position. A reading older than the last one compared is ignored. A drop seen in the reading fetched right after the plugin's own renewal is not use; later drops are.
f. **Paused login.** No "Stale" tag while a login is paused, whether renewal is due, running or turned off. The red tag returns once renewal has failed twice. No new tag.
g. **Shorter diagnosis.** An old reading says `No fresh reading for 1h30. Refresh to update.`: no window name in front, no "Last known". A failed reading also loses the window name in front. Same text on both cards.
h. **Hover card columns.** Percentages line up between rows, with the width Overview already uses for pace words. A Grounded row also reserves the gauge's space.
i. **Bar details.** When the file sets percentages and countdowns differently, the row shows a muted `mixed` and no button is selected. Choosing a button sets both, as today.
j. **Off rows stay in place.** The provider rows follow the settings file's order; Off only dims the row and removes its arrows. An arrow moves a provider one place among the shown ones, skipping Off rows. Overview and the bar are unaffected.
k. **Light themes.** On a light surface, yellow (`warning`), green (`onPace`) and purple (`surplus`) are darkened, keeping their hue, until they reach 4.5:1 against the surface they are drawn on: bar pill or card. Colours that already pass, red, orange and every dark theme stay byte for byte the theme's own. One shared function in `Pace.js`. The faint greys are out of scope.
l. **Shortcut line in the hover card.** Present from the first hover after the shell starts, without opening the panel. Read once per shell, not per monitor, without delaying the bar; opening the panel rereads it as today. No line when there is no shortcut.
m. **Auto and Quiet tooltips.** `Button.tooltipText` on those two buttons, on mouse hover only, nothing in the layout. Auto: when there is something to act on. Quiet: only when running out after recent use, or about to waste a lot on the week's last day; a running drain still shows. Keep them consistent with the explanation written into the settings file.

### `?` on the bar

| Reading | On | Auto | Quiet |
| --- | --- | --- | --- |
| fresh | as today | as today | as today |
| stale, still calm (`calmStale`, reset grace) | logo only, or the held fresh look | hidden, or the held fresh look | nothing |
| stale, no longer calm; error; failed per `failedQuestion` | `?`, no old numbers | `?` | nothing |
| paused, last fresh reading within the staleness limit | last fresh look, renewal on or off | renewal on: last fresh look; off: hidden | nothing |
| paused, older than that or never read, renewal not yet failed twice, or off | `?`, no old numbers | hidden | nothing |
| paused, renewal failed twice | `?`, no old numbers | `?` | nothing |

A live drain still shows its flame in every row. Setup and sign-in stay as they are.

## Steps

- [x] Logic, test first: a, c, e, f, g, and the table row by row (`Visibility.js`, `Settings.js`, `Card.js`, `Usage.js`, `Refresh.js`).
- [x] Refresh feedback only for requested refreshes (b), including a click during a background check and three bars sharing one refresh.
- [x] Panel: cursor (d), `mixed` (i), row order (j), tooltips (m), with `tests/qml` cases for the first arrow, a vanished setup button, and layout shifting under a resting pointer.
- [x] Hover card columns (h) and shortcut line (l); light-theme colours (k) checked by a test over every installed light theme, and dark themes proven unchanged.
- [x] Docs in the same commits: `docs/design/controls.md`, `docs/design/theme.md`, `docs/settings.md`, `docs/glossary.md`, a dated amendment to ADR 0002 for a; pictures from `scripts/panel-look` (dark and Catppuccin Latte) and `scripts/hover-look` looked at.

## Outcome

Built 2027-01-01 in `43ecb7e`. The review found one fault, fixed at its cause in `b5f582f`: on a clear bar the plugin read `bar.foreground` instead of the wallpaper-adjusted `bar.barForeground`, for plain text and logos too, already before this item. Accepted as is: when Claude's renewal works but the fetch right after it fails, the next drop may count as use, so Quiet could show a red gauge for up to an hour. Shown on the live bar; not pushed.
