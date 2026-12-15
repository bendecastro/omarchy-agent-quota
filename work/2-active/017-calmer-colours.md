# Calmer colours: colour only when something needs attention

Why: the hover card, pills and overview colour every percentage on a seven-step scale and every reset time, so nothing stands out (owner answer a, 2026-12-15, `owner-notes/hover-colours/`). The colours are fixed Catppuccin hex values, not the Omarchy theme.
Done when: percentages and reset-credit expiry use plain text at 20% or more left, the theme's `warning` colour below 20% and `urgent` below 10%; reset times ("Resets in 3h00") are plain text everywhere; pace behind (-1) uses `warning` and far behind (-2) uses `urgent`, while on pace (green) and ahead (purple) keep their current hex because the theme has no matching colours; `Usage.js`/`Pace` return colour roles (`''`, `'warning'`, `'urgent'`, or the kept pace hex) that QML maps to `Commons.Color`; `docs/design/theme.md` and `docs/decisions/0001-pace-as-balance.md` describe the rule; unit tests cover the thresholds; `scripts/hover-look` and `scripts/qml-test` pass.
Stage: now
Blocked by: nothing
Kind: design
Source: owner question 2026-12-15-1243-how-much-colour-should-the-hover-card-use (answer a)
Planned: parent session 2026-12-15
Dependencies: none new

## Steps

- [x] Colour roles in `Usage.js` (remaining, reset, expiry, pace) with unit tests watched failing first.
- [ ] QML maps roles to `Commons.Color.warning`/`urgent`/plain text in `HoverCard.qml`, `ProviderItem.qml`, `SettingsPopup.qml`, `PaceGauge.qml`.
- [ ] Design docs and the pace decision updated; hover renders checked.

## Outcome

_To be filled when finished or dropped._
