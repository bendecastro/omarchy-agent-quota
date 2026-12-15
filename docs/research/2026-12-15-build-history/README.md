# Build history: vision and decisions

Date: 2026-12-15. Collected while setting up this repository, from:

- the earlier Antigravity (Gemini) conversations that built the first widget (Quickshell port, settings popup, pace colours, Muse, overview, hover card);
- the later Pi session in the owner's Scripts repository that set the Auto rules, the 5-hour controls, the pace words and the plugin name, which also answered questions directly;
- the git history of the private plugin copy and of the data script `bc-agent-quota`, and two finished work items there on weekly pace and stale Claude data.

Quotes were spot-checked against the logs. The decisions are recorded in [docs/decisions/](../../decisions/), the product picture in [docs/PRD.md](../../PRD.md), terms in [glossary.md](../../../glossary.md).

## Design facts for the design inventory

Recorded here until `docs/design/` has pages (work item 001-design-inventory):

- Catppuccin colours by meaning: red `#f38ba8` severe deficit, peach `#fab387` mild deficit, green `#a6e3a1` on pace, mauve `#cba6f7` surplus. Lavender was rejected as too close to blue. A 5-hour surplus is green unless it is an actionable nudge, then purple.
- Pace gauge: grey bars 4 px; active bars grow outward 7, 9, 11 px so the active step draws the eye.
- Provider logo at the start of the pill by default (`/` separates 5-hour from weekly); centred is a setting. The centred layout came first for symmetry and was moved for readability.
- Gemini logo drawn larger for optical balance; Meta Muse logo in Meta blue.
- All-hidden fallback: a wide side-profile brain. Rounder or top-down brains read as a coffee bean.
- Settings button rows run On, Auto, Off from left to right; labels say exactly what they do ("Bar only", "Provider logo", "Percentages").
- Left click opens the Overview, right click Settings; there is no middle-click action.

## Unconfirmed

- The ±7 and -20 point thresholds were inherited from existing code; only the +20 visibility threshold was the owner's explicit choice.
- No owner reasoning was found for banked reset credits.
