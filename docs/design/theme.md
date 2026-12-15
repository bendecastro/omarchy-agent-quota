# Which theme and tokens apply?

The plugin follows the active Omarchy theme; it has no separate light or dark variant.
Shell paths below are relative to `/usr/share/omarchy/shell/`.
`Commons/Color.qml` resolves the palette from `theme/colors.toml` and surface roles from `theme/shell.toml`.

## Shell roles

- Bar text: [ProviderItem.qml](../../ProviderItem.qml) uses `bar.foreground` and `bar.urgent`, falling back to `Commons.Color.foreground` and `.urgent`.
- Status: `labelColor` selects urgent for non-idle setup, stale, error or missing windows; a window's own colour takes precedence for its value.
- Popup text: `Commons.Color.popups.text` for labels, reduced opacity for secondary details, `Commons.Color.urgent` for Stale.
- Popup frame and action states: leave background, border, hover and selection to `Ui/PopupCard.qml` and `Ui/Button.qml`.
- Bar type: `bar.fontFamily` or `Style.font.family`; [BarWidget.qml](../../BarWidget.qml) sets `baseFontSize` from `fontSize` (default 11, minimum 8), with one extra pixel for percentages.
- Popup type: `Commons/Style.qml` supplies `Style.font.family`, `subtitle` for titles, `body` for main values and `caption` for details and buttons.
- Popup sizing: `Style.space` scales gaps, padding and preferred widths; `fittedContentWidth` takes `Style.space(300)` for hover and `Style.space(350)` for overview/settings.
- Local geometry: the bar strip uses a 6 px gap, pills have 6 px horizontal padding, and logos and gauges use surface-specific dimensions rather than shell spacing tokens.

## Quota colours

Reuse shell roles or [Usage.js](../../Usage.js) data colours, not hex literals in QML.
These plugin colours are fixed across themes, unlike the surrounding text.

- `remainingColor` maps quota left, elapsed window percentage for reset countdowns and remaining lifetime percentage for credit expiry to the same stepped scale.
- `pace` supplies the filled gauge colour: red for severe deficit or cooked, orange for lesser deficit, violet for weekly surplus, green otherwise.
- `ProviderItem.parsePace` also recognises a literal violet for legacy balance steps; a 5-hour nudge overrides the session colour with the same violet.
- Unfilled segments use the pill label or popup text colour at 0.22 opacity.
