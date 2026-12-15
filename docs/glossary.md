# Glossary

Canonical names for this project's domain concepts: one line each, no implementation
detail. Use these terms in code, issues and docs.

- **Provider**: one AI subscription shown on the bar (Codex, Claude, Gemini, Grok, Muse).
- **Pill**: one provider's group on the bar: logo, 5-hour and weekly gauges, optional text.
- **5-hour window**: the provider's short rolling usage window; settings call it "5-hour window" (On, Bar only, Off).
- **Weekly window**: the provider's 7-day quota window.
- **Quota left**: the percentage of a window's quota still available.
- **Pace**: quota left minus time left in a window, in percentage points; positive means spending too slowly.
- **Balance step**: pace grouped into -2 to +2 at ±7 and ±20 points, except that after the first tenth of a window a deficit step comes from the projected run-out; drives the gauge, colour and label.
- **Pace label**: the word for a balance step: Tokenmaxxing (-2), Vibecoding (-1), On pace (0), Slacking (+1), Hoarding (+2).
- **Cooked**: no quota left in a window; overrides any balance step.
- **Deficit**: negative pace, spending faster than the window allows; severe at -20 points or by projected run-out.
- **Projected run-out**: after the first tenth of a window, when the quota runs out at the average rate so far, measured as how early in percent of the window (5% makes a deficit, 20% a severe one) and as the share of the time left spent with no quota (10% and a third); the more alarming wins.
- **Surplus**: positive pace, quota that will go to waste unless spent before reset; large at +20 points.
- **Nudge**: a 5-hour surplus shown in the window's last hour, only when the week is on pace or better.
- **On / Auto / Off**: the mode of a provider or a detail; Auto shows it only when action is due.
- **Details**: the inline percentages and reset countdowns, controlled separately from provider visibility.
- **Setup**: a provider with no cached data yet; not necessarily a missing login.
- **Stale**: a reading past its refresh time or after a failed refresh, still shown and flagged.
- **Idle**: an active subscription with no usage recorded in the window.
- **Banked reset credits**: saved quota resets a provider reports, shown as a count with the soonest expiry when under 15 days away.
- **Overview**: the click popup listing every provider, including hidden Auto providers.
- **Hover card**: the details card shown while hovering a pill.
