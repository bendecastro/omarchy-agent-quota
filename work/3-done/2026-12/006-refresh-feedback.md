# Show that a refresh happened

Why: middle-click and the panel's refresh button give no visible response, so the owner could not tell whether a refresh ran; a refresh inside the 180-second floor is skipped silently.
Done when: every refresh request gets a visible answer (running, done, or "Updated just now" when skipped by the floor), and the hover card and Overview show how old each provider's numbers are.
Stage: next
Blocked by: nothing
Kind: feature
Source: owner request 2026-12-15 (chose spinner plus an "Updated" line)
Planned: parent session 2026-12-15
Dependencies: none new

## Steps

- [x] Expose refresh state from the shared updater (`Refresh.js`/`RefreshState.js`): which agents are in flight, and for a request refused by the 180-second floor, a "skipped, fresh" result. Pure JS with node:test tests, watched failing first. Done when the tests cover running, finished, skipped-by-floor and failed runs across monitors (shared state).
- [x] While a run is in flight, the panel's refresh button spins and the affected pills dim slightly; a skipped request shows "Updated just now" briefly in the hover card/Overview instead of nothing. Reuse existing controls and shell tokens per `docs/design/controls.md`; English strings in `i18n/en.json`. Done when checked live: middle-click on a stale provider dims then restores it, the refresh button spins, and a second middle-click within 3 minutes shows "Updated just now".
- [x] Show "Updated <age>" per provider in the hover card and Overview, from `limitsFetchedAt` (words consistent with existing countdown formatting; never shows the account or raw payload). Done when visible live and covered by a formatting test.

Review: parent live check (Refreshing… then Updated just now, Updated <age> lines, new icon); j-after-toggle bug fixed with offscreen QML test
Gate: scripts/gate passed on merged tree 166a76f (2026-12-15)
Rounds: 0 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. Middle-click and the panel refresh show Refreshing…, then Updated <age>; skipped refreshes say Updated just now; pills dim while running; the header uses a Nerd Font refresh icon that turns while a refresh runs. Also fixed: j skipping Banked reset credits after a toggle.
