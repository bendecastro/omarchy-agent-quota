# Glossary

Canonical names for this project's domain concepts: one line each, no implementation
detail. Use these terms in code, issues and docs.

- **Provider**: one AI subscription shown on the bar (Claude, Codex, Gemini, Grok, Muse).
- **Pill**: one provider's group on the bar: logo, 5-hour and weekly gauges, optional text.
- **5-hour window**: the provider's short rolling usage window; settings call it "5-hour window" (Full, Gauge, Off).
- **Weekly window**: the provider's 7-day quota window.
- **Working time**: elapsed time outside the local calendar days listed in `days-off`; the basis for weekly pace.
- **Quota left**: the percentage of a window's quota still available.
- **Drain**: deliberate use of spare weekly quota before an early reset. A drain offer awaits an answer.
- **Pace**: how quickly quota is being spent relative to time passing, judged at the latest reading.
- **Balance step**: pace from −2 to +2, driving the gauge, colour and label (see [ADR 0001](decisions/0001-pace-as-balance.md)).
- **Pace label**: the word for a balance step: Tokenmaxxing (-2), Vibecoding (-1), On pace (0), Slacking (+1), Hoarding (+2).
- **Slacking**: a weekly surplus of at least 7 points; behind schedule but not yet a call to act.
- **Hoarding**: a weekly surplus of at least 7 points with quota left at least 1.5 times time left; catching up needs effort now.
- **Cooked**: no quota left in a window; overrides any balance step.
- **Grounded**: a non-empty 5-hour window while every tracked weekly window is Cooked; its pace gauge is hidden and its row is dimmed with the label Grounded.
- **Deficit**: negative pace, spending faster than the window allows; severe at -20 points or by projected run-out.
- **Projected run-out**: the share of remaining time expected to pass without quota at the estimated rate.
- **Surplus**: positive pace, quota that will go to waste unless spent before reset; for weekly windows see Slacking and Hoarding, for sub-day windows large at +20 points.
- **Nudge**: a 5-hour surplus shown in the window's last hour, only when the week is behind (Slacking or Hoarding).
- **On / Auto / Quiet / Off**: provider modes. Auto shows a provider when action is due. Details offer On, Auto and Off only.
- **Quiet**: a provider mode that shows only severe deficits after recent use, last-day weekly Hoarding and live drains.
- **Details**: the inline percentages and reset countdowns, controlled separately from provider visibility.
- **Setup**: a provider with no cached data yet; not necessarily a missing login.
- **Paused**: Omarchy reports `Limits paused` for Claude or Grok. The app can [renew the login](settings.md#login-renewal) without another sign-in. Retained limits are not fresh.
- **Stale**: a reading too old to trust, flagged stale by Omarchy or past a monitored window’s reset. Outside a pause, On and Auto show a question mark, except during the 90-second post-reset grace while the immediate post-reset refresh runs, or a calm stale reading: no window at 0% left, the last fresh reading needed no pill, fewer than two consecutive failed refreshes, and age under an hour (or under the 30m/60m staleness limit after one failed refresh).
- **Failed refresh**: an unsuccessful attempt to update a reading that may still be fresh. Hover and Overview show it at once; On and Auto wait for a second consecutive failure unless the reading is Cooked (0% left) or past the staleness limit.
- **Idle**: an active subscription with no usage recorded in the window.
- **Banked reset credits**: saved quota resets a provider reports, shown as a count with the soonest expiry. *Banked resets* (full and free kinds) restore the main windows; *Fable resets* restore only the Fable week and appear only on the cards. A reset lasts about 30 days; its expiry is `warning` under 6 days and `urgent` under 3.
- **Fable**: Claude's separate weekly limit for the Fable model. Shown on the cards under Weekly as a percentage only; it never has pace and never affects the bar or Auto.
- **Overview**: the click popup listing every provider, including hidden Auto and Quiet providers.
- **Hover card**: the details card shown while hovering a pill.
