# Which theme and tokens apply?

The plugin follows the active Omarchy theme; it has no separate light or dark variant.
Shell paths below are relative to `/usr/share/omarchy/shell/`.
`Commons/Color.qml` resolves the palette from `theme/colors.toml` and surface roles from `theme/shell.toml`.

## Shell roles

- Bar text: [ProviderItem.qml](../../ProviderItem.qml) uses `bar.barForeground`, which follows the wallpaper on a clear bar, and `bar.urgent`, falling back to `Commons.Color.foreground` and `.urgent`.
- Status: On and Auto use `Commons.Color.warning` for the stale or failed question mark. Otherwise `labelColor` selects urgent for non-idle setup, stale, error or missing windows; a window's own colour takes precedence for its value.
- Popup text: `Commons.Color.popups.text` for labels, reduced opacity for secondary details, `Commons.Color.urgent` for Stale.
- Popup frame and action states: leave background, border, hover and selection to `Ui/PopupCard.qml` and `Ui/Button.qml`.
- Bar type: `bar.fontFamily` or `Style.font.family`; [BarWidget.qml](../../BarWidget.qml) sets `baseFontSize` from `fontSize` (default 11, minimum 8), with one extra pixel for percentages.
- Popup type: `Commons/Style.qml` supplies `Style.font.family`, `subtitle` for titles, `body` for main values and `caption` for details and buttons.
- Popup sizing: `Style.space` scales gaps, padding and preferred widths; `fittedContentWidth` takes `Style.space(300)` for hover and `Style.space(350)` for overview/settings.
- Local geometry: the bar strip uses a 6 px gap, pills have 6 px horizontal padding, and logos and gauges use surface-specific dimensions rather than shell spacing tokens.

## Quota colours

On light surfaces (relative luminance at least 0.5, as for provider marks), `Pace.color` scales the sRGB channels of `warning`, `onPace` and `surplus` together until contrast reaches 4.5:1. The surface is the popup background or the pill fill over the bar background, including hover. Light bar text counts as a dark surface, also for the logos, because a clear bar shows the wallpaper instead. Passing colours, dark surfaces, urgent red and drain orange are unchanged.

[Usage.js](../../Usage.js) supplies semantic roles (`warning`, `urgent`, `onPace`, `surplus`); [Card.js](../../Card.js) adds `drain`. [ThemeColors.qml](../../ThemeColors.qml) reads `green` (`color2`), `magenta` (`color5`) and `orange` from the active theme’s `colors.toml` and reloads when `Commons.Color` swaps themes. QML passes `Commons.Color` and `ThemeColors.palette` to [Pace.color](../../Pace.js) to resolve them.

- Quota left and reset-credit lifetime left use plain text at 20% or more, `warning` below 20% and `urgent` below 10%.
- Reset countdowns and clock times always use plain text.
- Plain text uses the pill's `labelColor` on the bar and `Commons.Color.popups.text` in hover and overview.
- Pace gauges and labels use `warning` for a deficit (-1) and `urgent` for a severe deficit or exhausted quota (-2).
- Weekly `Slacking` (+1) uses plain text.
- `onPace` (on pace, and non-nudge 5-hour surplus displayed as `On pace`) uses the active theme’s `green` (`color2`), falling back to plain text if missing.
- `surplus` (weekly `Hoarding` and the 5-hour last-hour nudge) uses the active theme’s `magenta` (`color5`), falling back to `Commons.Color.accent` if absent or identical to `Commons.Color.urgent`.
- `drain` (the flame of a running drain) uses the active theme’s `orange`, falling back to plain text if missing. An offer stays plain and dim.
- Unfilled segments use the pill label or popup text colour at 0.22 opacity.
- Session windows blocked by a Cooked weekly window clear their alert colour and use plain text dimmed to 0.6 opacity (see [ADR 0001](../decisions/0001-pace-as-balance.md)).
- In Overview, calm plain percentages (`>=20%` left, non-driver `On pace`, `Slacking`, and `Grounded` rows) use regular weight at 0.72 opacity, and calm plain pace gauges/labels (such as `Slacking`) also dim to 0.72 opacity; alert-coloured (`<20%`), driver, and actionable-pace elements stay bold at full opacity.
- Cross-window muting drops 5-hour `On pace` green to plain text when Weekly is in red danger, and drops Weekly `Hoarding` magenta to plain text when every tracked 5-hour window is Cooked (see [ADR 0001](../decisions/0001-pace-as-balance.md)).
- Scoped `extraLines` emit structured `{ text, exhausted }` entries from `Usage.js`; `Card.present` maps `exhausted: true` to `colorRole: "urgent"` (`Commons.Color.urgent`) in both Hover and Overview (dimmed to 0.6 opacity on degraded cards).
