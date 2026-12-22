# Requirements: build the Settings tab on first use

## Problem Statement

The first click on the bar after login is the slowest one, partly because it builds a Settings tab that is not on screen.

## Solution

Build the Settings tab the first time it is shown, then keep it. Overview opens with less to do.

## User Stories

1. As a user, I want the first Overview opening to feel immediate, so that checking a quota takes no wait.
2. As a keyboard user, I want Tab, arrow keys and Enter to work the same in both tabs, so that nothing changes for me.
3. As a user with no providers enabled, I want the popup to open straight on Settings as it does now.
4. As the owner, I want the first opening measured against 100 ms, so that I know whether the fallback is needed.
5. As a maintainer, I want a check that fails if Overview builds Settings again.

## Implementation Decisions

- The Settings tab sits behind a loader that activates when that tab is first shown and stays active afterwards. It loads synchronously, so the first switch shows complete content.
- The choices offered by the 5-hour window and Bar details rows move to the popup itself. The rows and the keyboard layout both read them from there.
- Keyboard layout for Overview and sign-in must not depend on Settings being built.
- The cost moves to the first switch to Settings. That is accepted (owner, 2026-12-22) and is measured.
- No visual change: same size, spacing, order and labels.

## Testing Decisions

- Seam: the existing offscreen harness, which drives the real popup with keys and compares keyboard rows with drawn controls. It starts on Settings today, so the new check needs a popup that starts on Overview.
- Check that no Settings control exists after opening on Overview; that keyboard rows match drawn controls right after the first switch; and that a second switch creates nothing new.
- The check counts controls, not time.

## Out of Scope

Building anything in the background after login, delaying Overview's own content, and the hover card.

## Further Notes

If the first opening still misses 100 ms, the item is replanned around the background build. That needs its own check of memory use and of the pause after login; neither has been measured.
