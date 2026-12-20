# Pill explains itself and fewer settings

Why: the 2026-12-20 design critique (`~/.local/state/bc-swarm/2026-12-20-quota-pill-intent/design.md`) found that nothing says why a pill is visible, that quota-left colours contradict the pace label beside them, that a stale but calm reading still takes a bar slot, and that three settings cover choices where users do not really differ.
Done when: the hover card and Overview mark the window that made the pill appear; quota-left numbers are plain; on Auto a stale reading whose last fresh reading needed no action hides its pill and one mark on the brain icon stands for all such providers, while failed and error readings keep their own question mark; `iconPosition` and `showPace` are gone from settings, manifest, docs and tests; the 5-hour window options read Full / Gauge / Off; offscreen captures and a live bar check confirm it.
Stage: now
Blocked by: 019-pill-shows-only-when-action-is-due
Kind: feature
Changes UI: reason window emphasised in hover and Overview; no yellow or red on quota-left numbers; fewer question-mark pills, one mark on the brain icon; Provider logo and Pace bars settings removed; 5-hour window options renamed
Source: owner report 2026-12-20; design critique; owner accepted every recommendation ("all as recommended", 2026-12-20)

## Notes

- Reason in hover and Overview: `Visibility.layout` already returns `reason` and `driver`; no QML reads them. Use emphasis on the driver window (order, weight or the existing pace colour), not a prose line: the owner removed pace-advice prose in commit f37fd37.
- Quota-left colours: remove `remainingColor` from window numbers (ADR 0001 rejected fixed low-quota alerts for ignoring time remaining, yet they live on). Banked reset credit expiry colours stay.
- Stale but calm: "calm" means the provider's last fresh layout had `autoNeeded` false. With no fresh reading since shell start, keep the question mark. The brain icon is the existing everything-hidden icon; decide and record on `docs/design/controls.md` how the mark looks and whether the icon must appear beside visible pills to carry it.
- Settings: stored values for the 5-hour window stay `full`, `bar`, `off`; only labels change. Pace gauges always show on a visible pill once `showPace` goes; the logo keeps the `center` behaviour. Existing `shell.json` keys for removed settings must be ignored without error.
- Removing settings changes what marketplace users see: the owner approved it on 2026-12-20.

## Steps

- [ ] Driver window emphasised in hover card and Overview, with unit test on the data and offscreen captures
- [ ] Quota-left numbers plain; ADR 0001 colour paragraph amended; `docs/design/theme.md` updated
- [ ] Stale-but-calm providers hidden on Auto with one brain-icon mark; ADR 0002 freshness paragraph amended; `docs/design/controls.md` updated
- [ ] `iconPosition` and `showPace` removed; 5-hour options renamed Full / Gauge / Off in `manifest.json`, `i18n/en.json`, `docs/settings.md`, Settings popup and tests
- [ ] Offscreen captures reviewed by a fresh reviewer; live bar check after a full Omarchy shell restart

## Outcome

