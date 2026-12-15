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

- [ ] Expose refresh state from the shared updater (`Refresh.js`/`RefreshState.js`): which agents are in flight, and for a request refused by the 180-second floor, a "skipped, fresh" result. Pure JS with node:test tests, watched failing first. Done when the tests cover running, finished, skipped-by-floor and failed runs across monitors (shared state).
- [ ] While a run is in flight, the panel's refresh button spins and the affected pills dim slightly; a skipped request shows "Updated just now" briefly in the hover card/Overview instead of nothing. Reuse existing controls and shell tokens per `docs/design/controls.md`; English strings in `i18n/en.json`. Done when checked live: middle-click on a stale provider dims then restores it, the refresh button spins, and a second middle-click within 3 minutes shows "Updated just now".
- [ ] Show "Updated <age>" per provider in the hover card and Overview, from `limitsFetchedAt` (words consistent with existing countdown formatting; never shows the account or raw payload). Done when visible live and covered by a formatting test.

## Outcome

_To be filled when finished or dropped._
