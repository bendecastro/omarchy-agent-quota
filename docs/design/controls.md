# Which control should I reuse?

## Shell controls

Use `qs.Ui` controls rather than importing `QtQuick.Controls` in plugin QML.
The shell implementations live in `/usr/share/omarchy/shell/Ui/` under the component names below.

- `BarWidget` hosts the strip; `PopupCard` hosts the hover card and `KeyboardPanel` hosts Overview and Settings with a `PanelKeyCatcher` focus target.
- `PanelSectionHeader` labels settings groups; `PanelSeparator` divides groups, providers and hover sections.
- `Button` supplies hover and selected states for actions, tabs and choices; `ToggleSwitch` displays binary state.

## Keyboard

`PanelKeyCatcher` keeps focus; `CursorButton` uses `Button.hasCursor` independently of the selected value.
Keep the keyboard target distinct from hover and selection with `CursorButton`’s outer ring.
Use `Style.focusStateColor` at full strength because the shell’s focus border alpha defaults to the same faint value as hover.
Opening or switching tabs puts the cursor on the active tab.
Tab and Shift+Tab switch Overview and Settings; Esc closes.
Left/Right or h/l wrap within a row; Up/Down or k/j wrap between rows, remembering the starting action and horizontal centre across rows. Each row selects the same action if present, otherwise the nearest centre, or the clamped column if positions are unavailable.
Hovering or clicking moves the cursor to that button. Enter or Space invokes the same click action as the pointer.
[PanelCursor.js](../../PanelCursor.js) builds rows from panel data, not delegate creation order.
`layout` returns just the header on Overview. Settings adds providers in display order, the display toggles, the fixed choice rows, Keyboard shortcut when known, and Edit settings file.
Disabled controls are skipped unless marked `keepWhenDisabled`, as the reorder arrows are.
`next` tracks the row, action and preferred column. QML looks up the current button by row and action to measure its centre, draw the ring and activate it.
At either end of the provider list, the cursor stays on the newly disabled arrow. Enter and Space do nothing there.
The row and action identify the target across delegate rebuilds; a missing action falls back to the row's first control, a missing row to the header.
Set `PanelKeyCatcher.blocked` while a future text field has focus.

## Pointer actions

Use `qs.Ui` Button or ToggleSwitch rather than adding a `MouseArea` for another action.
The two existing hit areas belong to the pill and the empty strip.

## Bar and pills

[BarWidget.qml](../../BarWidget.qml) repeats the plugin's [ProviderItem.qml](../../ProviderItem.qml) for enabled providers, including Auto pills that may be hidden.
Left-click opens Overview, right-click opens Settings and middle-click requests a refresh for that provider.
When no pill is visible, the one-off `fallbackBox` draws a shape and uses the bar tooltip to explain the left-click destination: Overview for Auto-hidden providers, Settings if none are enabled.
Right-click on the fallback always opens Settings, and middle-click refreshes all enabled providers.

- Reuse the pill's inline `ProviderIcon` for left or centre placement and `WindowLabel` for percentages and parenthesised countdowns on either side.
- With no displayed windows the pill shows a dim dash for Idle and a question mark otherwise.
- Provider logos come from `assets/<provider>.svg`; popup rows use their own `Image` instances, not the pill's inline component.

## Hover card and overview

[HoverCard.qml](../../HoverCard.qml) follows the hovered pill; the bar timers delay opening by 260 ms and closing by 180 ms, with a 350 ms warm period for quick return.
The card shows one snapshot with plan, Auto and Stale indicators, windows, reset details, banked reset credits, extra lines and a click hint as applicable; middle-clicking it refreshes that provider.
[SettingsPopup.qml](../../SettingsPopup.qml) anchors to the widget and switches between Overview and Settings with selected buttons beside Refresh.
Overview repeats enabled providers, including hidden Auto providers, with compact window rows rather than embedding HoverCard; middle-clicking a provider card refreshes that provider.
Hover explains stale or failed readings under the first window in wrapped caption text. Settings places the Auto promise below the provider choices.
Both views use [ProviderHeader.qml](../../ProviderHeader.qml) for the logo, provider name, Auto and Stale indicators, with the plan on hover and reset credits in Overview.
[Card.js](../../Card.js) supplies the status when windows are absent, logo size, window pace and shared reset credit wording; [Pace.js](../../Pace.js) supplies pace labels.
Use “⟳2 available · expires in 3d4h” on both cards, omitting the expiry when absent (agent choice).
Both show a secondary `UpdateLabel` per provider using `limitsFetchedAt` and countdown units, omitted for missing or invalid timestamps (agent choice).
`Commons.Translations` in BarWidget supplies [English strings](../../i18n/en.json); translate words in QML `text:` bindings rather than embedding them directly (`text-literals` in Design.test.mjs).

## Pace gauges

Reuse [PaceGauge.qml](../../PaceGauge.qml) with the default `PaceGauge.Pill` size on the bar and `PaceGauge.Card` in both popups.
Each draws five segments from the centre toward the top for surplus and bottom for deficit; the popup variant is smaller.

## Settings choices

- Reuse `ChoiceButtons` in SettingsPopup for a row of mutually exclusive buttons, as in provider On / Auto / Off.
- Reuse `ChoiceRow` for a label plus `ChoiceButtons`: 5-hour window, percentages, reset countdowns, and provider logo.
- The provider row dims disabled providers and shows reorder buttons only for enabled providers with peers; unavailable directions are disabled and dimmed.
- The `optionRow` delegate pairs a non-interactive `ToggleSwitch` with a full-row `CursorButton` for pace bars and banked reset credits.

## Keyboard shortcut

Use one `CursorButton` for the chord (edit) or Set up… (copy and edit), with the same row key for both.
Read `omarchy-menu-keybindings --records` once per panel open. Hide the row and omit its cursor target when `Shortcut.parse` returns `null`.
The hover hint reuses the last panel result; it never runs the command itself.
This is a Hyprland binding, not a stored plugin setting. Open the editor and never write the binding directly.

## Setting names

- A setting and each of its values has one user-facing name: the English string in `i18n/en.json` that the Settings panel shows. `manifest.json` uses the same `label`, and enum options are `{ value, label }` pairs so Omarchy never shows a stored value such as `full` or `left`. `SettingsLabels.test.mjs` enforces this.
- Docs and replies name values by that label; a stored value appears only next to it, as in "On (`full`)", where someone needs it for `shell.json` or `omarchy bar set`.

## Refresh feedback (agent choice)

- Keep the header `CursorButton` and use the Agents panel's Nerd Font sync arrows at body size, centred at the height of Settings. Disable it when no providers are enabled.
- While refreshing, dim only the affected pills to idle opacity. Rotate the arrows once per 900 ms and finish the current turn upright; with reduced motion, dim the arrows instead.
- Highlight the update line during refresh and for three seconds after a result, using the accent for activity or success and urgent for failure. Tint the header arrows for the result on either tab.
- A manual request inside the floor shows “Updated just now” for fresh results, never for a failed run. Normal age wording resumes after the highlight.
