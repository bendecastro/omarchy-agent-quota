# ADR 0002: Auto shows a provider or its details only when action is due

Date: 2026-12-15 (recorded; decided during the build, December 2026)

## Status
Accepted

## Context
With every provider fully shown the bar ran out of room (about 650 px needed, about 470 px free), and most of the time nothing needs doing. The owner wants Auto to be "smart in terms of when it shows up" and the bar quiet otherwise. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Provider visibility and detail visibility are separate. Each provider is On, Auto or Off; Percentages and Reset countdowns are each On, Auto or Off.

- **Provider on Auto** appears for exhausted quota or any deficit in either window, a weekly reset within 24 hours, a weekly surplus of 20 points or more, or an idle active subscription. A 5-hour window set to Off, or to Bar only with Pace bars off, never reveals an Auto provider (owner, 2026-12-15). Idle Muse is the exception and stays hidden, because a Muse subscription can sit idle indefinitely. Vibecoding alone shows the logo and affected gauge, not Auto details. A surplus alone shows the logo and gauges, not numbers or countdowns.
- **Freshness:** stale, expired and failed readings surface as a logo and warning-colour question mark instead of old numbers. A reading goes stale at 30 minutes with a monitored sub-day window, one hour otherwise, or immediately on a provider stale flag or expired monitored window. Off and Bar only with Pace bars off exclude session windows from both age and expiry checks. After a clock gap over two minutes defer stale reveals until a refresh completes or three minutes pass. This gives the first poll after wake a chance to replace old data.
- **Details on Auto** appear for exhausted quota or a severe deficit in either window, and for the weekly window always in its final 24 hours, so paid quota is not wasted.
- **Five-hour nudge:** in the last hour of a 5-hour window, a session surplus shows details and the purple colour only when the weekly window is known, on pace or better and not exhausted. Why: urging a session spend at the expense of the week would be wrong.
- On keeps a provider visible, including its setup indicator, and retains its gauges after a failed refresh while the reading is fresh; Auto hides providers with no data yet; Off removes the provider.
- When everything is hidden, a single brain icon remains, with a click for the overview.

## Alternatives considered
- Show on any surplus. Rejected as noise; 20 points matches the existing large-surplus step.
- Always show details in the last hour of a 5-hour window. Rejected: it pushes session spending even when the week is behind.
- A global "Auto-hide unconfigured" switch. Removed: it duplicated provider On/Off and also hid providers still waiting for their first fetch.
- A fourth Auto mode for the 5-hour window (it is On, Bar only, Off). Rejected to keep one meaning per word.
- Two-row or auto-adaptive bar layouts for overflow. Rejected in favour of the compact bar plus click overview.

## Consequences
Auto providers are still polled and still listed in the Overview. "Setup" means no cached data, not necessarily a missing login; stale and error states are distinct and must surface. For stale or failed Auto readings, hover shows dimmed last-known balances below the blocker diagnosis, and Overview shows the blocker diagnosis directly. Invalid or unsupported records show their own diagnostic instead of a retry prompt.

**Amendment (2026-12-20):** After applying `bc-design` and `bc-design-powerful-simplicity`, the Settings popup combines **Percentages** and **Reset countdowns** into one **Bar details** row (`On` / `Auto` / `Off`, writing only changed keys) and leaves **Pace bars**, **Banked reset credits**, **Provider logo**, and independent `numberMode` / `countdownMode` overrides in `manifest.json` and `shell.json`.

**Amendment (2026-12-20):** Auto showed pills when nothing needed doing: a 5-hour window expiring unused while the week was on pace, a mild deficit on day one, and every weekly window in its final 24 hours. The owner accepted these rules; they replace the provider, details and nudge bullets above.

- **Provider on Auto** appears, in priority order, for exhausted quota in any monitored window (Cooked); a severe deficit in any monitored window, whatever the weekly pace; a mild deficit (Vibecoding) in a monitored 5-hour window; a five-hour nudge; weekly Hoarding (+2) when the worst weekly step is also +2. Idle subscriptions, the setup rules and the stale, failed and error question mark are unchanged. Weekly Vibecoding does not reveal a provider: at most a third of the time left is projected without quota, and severe, the sprint rule and Cooked cover the stop itself. Neither does a weekly reset within 24 hours: it still shows in the gauge, hover and Overview when the pill is visible. A 5-hour Vibecoding reveal uses the normal pill (logo and gauges); there is no gauge-only layout.
- **Details on Auto** appear for exhausted quota, a severe deficit in any monitored window, a nudge, and weekly Hoarding with its reset under 24 hours away; a 5-hour Vibecoding reveal shows none. This reverses "the weekly window always in its final 24 hours".
- **Five-hour nudge** needs the week behind: the worst weekly step at +1 or more, not merely on pace.

**Restored (2026-12-20, after item 019):** Item 019 hid a 5-hour severe deficit while the week was behind, on the view that hitting the 5-hour cap is then the goal, and dropped the 5-hour Vibecoding reveal. The owner restored both, as stated above: agents stop abruptly when a 5-hour window runs out, and hiding that risk is wrong. Waste at the weekly reset and an abrupt stop are separate harms. For the same reason a weekly lockout gate, tried the same day, was removed: it hid a stop hours away in a week's final day (see [ADR 0001](0001-pace-as-balance.md)).

**Amendment (2026-12-20, item 020): calm stale readings.** On Auto a stale reading no longer shows the question mark when the provider's last fresh layout in this shell run needed no pill, the reading is under an hour old, no window is at 0% left and the last refresh did not fail. The usual cause is a 5-hour window that reset after the last fetch, which the next poll repairs within minutes. A failing refresh, an exhausted window or a reading an hour old still shows the question mark; failed and error readings always do. Nothing is remembered across a shell restart, so the question mark is the fallback. The brain icon gets no mark: it only appears when no pill is shown, and Overview and the hover card already say Stale. Freshness rules are otherwise unchanged.

**Amendment (2026-12-20, item 020): removed settings.** **Pace bars** (`showPace`) and **Provider logo** (`iconPosition`) are gone: pace gauges always show on a visible pill and the logo is always centred. The 5-hour window therefore reveals and goes stale whenever it is not Off, including for users who had Bar only with Pace bars off. The 5-hour window options now read Full / Gauge / Off (stored `full` / `bar` / `off`, formerly On / Bar only / Off). Leftover keys in `shell.json` are ignored.

**Amendment (2026-12-21): failure delay and weekly 10% floor.** On Auto, a single failed refresh no longer shows the question-mark pill immediately: `Refresh.js` retries once after 5 minutes before backing off to 10 and 15 minutes, and `?` appears only on the second consecutive failure (~10 minutes since the last fresh reading). Record errors (`error`), readings with a window at 0% left (Cooked), and readings past the staleness limit (30 minutes with a monitored sub-day window, 60 minutes otherwise) still show `?` immediately. Hover and Overview still show `Failed` right away. Separately, a weekly window under 10% left (`1%–9%`, matching the red colour threshold) now counts as urgent for Auto details and reveals the provider with reason `low` (priority above `mild` and below `severe`) when Bar details are not both Off.

**Amendment (2026-12-21): immediate post-reset refresh and grace.** When a monitored window passes its `resetsAt` after the reading's `limitsFetchedAt`, `Refresh.resetDue` waits a 10-second settle buffer (`resetSettleMs`) and respects Omarchy's 15-second collector reuse guard, then bypasses the normal 5-minute `maxAge` and `delay` once for that reset so the provider refreshes immediately instead of waiting up to 5 minutes. If that attempt succeeds with a newer `limitsFetchedAt` but a still-expired `resetsAt` (provider clock skew), it allows one retry 30 seconds later inside the 90-second grace window. While awaiting the post-reset refresh (or single skew retry), `Visibility.holdResetGrace` keeps the last fresh snapshot on the bar for up to 90 seconds before flipping to `?`, ending immediately once fresh data lands or a refresh fails.

**Amendment (2026-12-21): pinned refresh failures.** `BarWidget.qml` now sets `failed: true` for pinned (`On`) providers too when their refresh fails on the same fetch, so Hover and Overview surface the `Failed` indicator instead of staying silent until the 30m/60m staleness cliff; pinned bar pills keep their existing gauges unchanged.

**Amendment (2026-12-22): banked resets and Fable.** A provider on Auto also appears, at the lowest priority (reason `credits`), when its banked resets (full and free kinds, not Fable ones) have their next expiry under 3 days, on a 30-day lifetime: urgent. The revealed pill shows logo and gauges only, plus the reset badge; numbers and countdowns stay hidden because nothing about the quota is due. The badge (“󱙹 2”) shows on any visible pill from a warning expiry (under 6 days), with the time left, or when a weekly window is at `0%`, without the expiry; `Banked reset credits` Off hides the badge and disables the reveal. Why: a reset lapsing unused is lost quota, and a weekly stop is the moment one saves days of waiting, while a 5-hour stop ends by itself within hours. Claude's Fable week and Fable resets never affect the bar or Auto: never using Fable is a fair choice, so its surplus is not Hoarding and it has no pace (owner, 2026-12-22).

**Amendment (2026-12-27): quota drains.** A running drain or pending offer reveals an Auto pill, even a question mark, so the owner can see what is running or awaiting an answer. It adds no Auto details and leaves Off alone. At expiry the usual rules apply again.

**Amendment (2027-01-01): Quiet providers.** An idle subscription alone never reveals Auto, regardless of provider. People use different subscriptions, so each can choose Quiet instead of a provider-specific exception. Quiet keeps polling and Overview, but shows only red gauges after recent use, weekly Hoarding in the final day, and live drains. A drop in any window's percent left between two readings counts for an hour from the later fetch, in this shell run only; reset times are not compared. Quiet skips reset grace and never adds details, reset badges or status marks.

**Amendment (2027-01-01): pinned marks.** On uses the same question mark and suppresses the same untrusted details as Auto. A logo alone keeps the pinned position during calm stale periods. A paused login without a usable fresh look also gets `?` on On, even when Auto hides. See [login renewal](../settings.md#login-renewal).

**Amendment (2027-01-01): last working day.** Auto details, Quiet's purple gauge and Quiet login renewal use less than 24 hours of working time before a future weekly reset. With weekends off and a Monday midnight reset, Friday is the last working day. Renewal can still run over the weekend; surplus alone cannot reveal a pill then (see [ADR 0001](0001-pace-as-balance.md)).
