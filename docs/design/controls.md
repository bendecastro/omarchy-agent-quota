# Which control should I reuse?

## Shell controls

Use `qs.Ui` controls rather than importing `QtQuick.Controls` in plugin QML.
The shell implementations live in `/usr/share/omarchy/shell/Ui/` under the component names below.

- `BarWidget` hosts the strip; `PopupCard` hosts the hover card and `KeyboardPanel` hosts Overview and Settings with a `PanelKeyCatcher` focus target.
- `PanelSectionHeader` labels settings groups; `PanelSeparator` divides groups, providers and hover sections. In Overview the provider divider is set 10 px below the last row and 15 px above the next provider, against 4 px between rows (owner, 2026-12-22).
- `Button` supplies hover and selected states for actions, tabs and choices; `ToggleSwitch` displays binary state.

## Keyboard

`PanelKeyCatcher` keeps focus; `CursorButton` uses `Button.hasCursor` independently of the selected value.
Keep the keyboard target distinct from hover and selection with `CursorButton`’s outer ring.
Use `Style.focusStateColor` at full strength because the shell’s focus border alpha defaults to the same faint value as hover.
Tab and Shift+Tab switch Overview and Settings; Esc closes.
Left/Right or h/l wrap within a row; Up/Down or k/j wrap between rows, remembering the starting action and horizontal centre across rows. Each row selects the same action if present, otherwise the nearest centre, or the clamped column if positions are unavailable.
Moving the pointer over a button or clicking it moves the cursor there. A layout shift under a resting pointer does not. Enter and Space only activate a visible cursor.
[PanelCursor.js](../../PanelCursor.js) builds rows from panel data, not delegate creation order.
On Overview, `layout` returns the header (`refresh`, `settings`) plus one `refresh` button per enabled provider (followed by `<provider>:setup` `setup` when `Card.setupAction` is non-empty), or `emptySettings` (`settings`) when no providers are enabled. During an in-panel sign-in (`activeTab === 'signin'`), `layout` returns `header/cancel` plus each active action (`paste`, `reopen`, `retry`).
On Settings, `layout` returns the header (`refresh`, `overview`), providers in display order, `5-hour window`, `Bar details`, Keyboard shortcut when known, and Edit settings file.
Opening leaves the cursor hidden. The first arrow or h/j/k/l reveals it on `settings` (Overview), `overview` (Settings) or `cancel` (sign-in). Switching views preserves an active cursor at the new header.
Disabled controls are skipped unless marked `keepWhenDisabled`, as the reorder arrows are.
`next` tracks the row, action and preferred column. QML looks up the current button by row and action to measure its centre, draw the ring and activate it.
At either end of the provider list, the cursor stays on the newly disabled arrow. Enter and Space do nothing there.
The row and action identify the target across delegate rebuilds; a missing row or action hides the cursor.
Set `PanelKeyCatcher.blocked` while a future text field has focus.

## Pointer actions

Use `qs.Ui` Button or ToggleSwitch rather than adding a `MouseArea` for another action.
The two existing hit areas belong to the pill and the empty strip.

## Bar and pills

[BarWidget.qml](../../BarWidget.qml) repeats the plugin's [ProviderItem.qml](../../ProviderItem.qml) for enabled providers, including Auto and Quiet pills that may be hidden.
Left-click opens Overview, right-click opens Settings and middle-click requests a refresh for that provider.
When no pill is visible, the one-off `fallbackBox` draws a shape and uses the bar tooltip to explain the left-click destination: Overview for hidden Auto or Quiet providers, Settings if none are enabled.
Right-click on the fallback always opens Settings, and middle-click refreshes all enabled providers.

- Reuse the pill's inline `ProviderIcon`, centred between the 5-hour and weekly sides, and `WindowLabel` for percentages and parenthesised countdowns on either side.
- A live drain adds a flame after the logo, even beside `?`, and a final Drain or Drain offer row on both cards (`drain.png`, `drain-offer.png`, `overview-drain.png`, `pills.png`). `Card.drainBadge` uses Nerd Font `md-fire` in the theme's orange for running and `cod-flame` at 0.65 opacity for offered (owner's choice). The flame matches the logo's size on the bar; icons on the cards and the banked-resets pig are drawn `Card.ICON_GROW` above the text size (owner, 2026-12-27).
- [Quiet](../settings.md#providers) shows the logo with only due gauges and any drain flame, never a status mark, inline details or badge. Weekly Hoarding stays purple even with a Cooked session.
- Except for [paused logins](../settings.md#login-renewal), on other modes with no displayed windows the pill shows a dim dash for Idle and a question mark otherwise; on pinned (`On`) pills, `setup` and `reauth` use urgent colour.
- On and Auto replace details and gauges with `?` on the same unhealthy readings. While Auto hides a calm stale reading, On shows just the logo. Calm means: the provider's last fresh layout in this shell run needed no pill, no window is at 0% left, fewer than two consecutive refreshes have failed, and the reading is under an hour old (or under the 30m/60m staleness limit after one failure). A single failed refresh also delays the `?` pill until the 5-minute retry fails again, unless a window is at 0% or past the staleness limit. When a monitored window passes its reset time, the plugin waits 10 seconds (and past the 15-second collector guard), triggers an immediate post-reset refresh via a one-shot `resetWakeTimer` (with one 30-second clock-skew retry if the API returns a still-expired window), and holds the last fresh snapshot for up to 90 seconds before showing `?` until that refresh lands or fails. A suppressed Auto pill counts as hidden for the brain fallback and Overview says Auto · hidden; the hover card and Overview still say Stale or Failed. Outside [login renewal](../settings.md#login-renewal), record errors, confirmed failures and every other stale reading keep the question mark.
- Pills and popups share `ProviderIcon.qml`. Gemini uses `assets/gemini.svg`; other marks come from Omarchy’s installed agent assets, preferring light variants on light surfaces.

## Hover card and overview

[HoverCard.qml](../../HoverCard.qml) follows the hovered pill; the bar timers delay opening by 260 ms and closing by 180 ms, with a 350 ms warm period for quick return.
The card shows one snapshot with Auto or Quiet, Stale/Failed indicator, blocker diagnosis (above dimmed last-known windows when stale or failed), windows, Fable, reset details, banked and Fable reset rows, and extra lines as applicable; middle-clicking it refreshes that provider.
Hover aligns percentages by reserving the same pace label width as Overview and leaving an invisible gauge slot for Grounded. Hover shows no permanent click-hint tutorial or static plan label; when a keyboard shortcut chord is bound, the chord appears alone below a separator at the bottom.
[SettingsPopup.qml](../../SettingsPopup.qml) anchors to the widget and switches between Overview and Settings.
Overview titles the card Agent Quota with borderless Refresh and Settings gear icon buttons; Settings titles the card Settings with a borderless Refresh icon and an Overview button.
Overview repeats enabled providers, including hidden Auto and Quiet providers, with compact window rows and a per-provider refresh button rather than embedding HoverCard; middle-clicking a provider card also refreshes that provider.
When a reading is stale or failed, Overview renders the full `Card.present` blocker diagnosis (`summaryText`, naming the age rather than repeating a window or percentage, and using `Could not read usage.` wording for fresh failed refreshes) above dimmed (`0.6`) last-known windows and `extraLines` instead of hiding them.
When no providers are enabled, Overview shows an explanation and an `Open Settings` button.
Both views use [ProviderHeader.qml](../../ProviderHeader.qml) for the logo, provider name, Auto or Quiet tag (with ` · hidden` when off the bar) and right-aligned Stale/Failed indicators. A paused login suppresses Stale until two renewal failures.
On Auto, the window that made the pill appear (reason `hoarding`, `nudge`, `mild`, `low`, `severe` or `cooked`, resolved by `Card.present` as `driver`) is emphasised by its label only (agent choice). Overview sets that label bold at full opacity, the others stay regular at 0.72. Hover keeps it bold and sets the other labels regular at 0.65; with no such window every hover label stays bold. Pinned (On) pills, hidden providers and stale, failed or error readings have no emphasised window. Whole rows are never dimmed for this, so quota-left and pace colours keep their strength.
When every tracked weekly window is Cooked (resolved by `Card.present` as `blocked`), a non-empty 5-hour window hides its bar pace gauge, dims its bar text label to 0.6 opacity if shown (`5-hour: Full` with `Bar details: On`), and dims its Hover and Overview row to 0.6 opacity with regular label weight and the muted `Grounded` label in the pace column.
In Overview, calm plain-colour percentages (resolved by `Card.present` as `calmPercent`: fresh, non-driver, non-nudge `On pace`, `Slacking`, and `Grounded` windows at 20% or more left) render in regular weight at 0.72 opacity (without double-dimming `Grounded` or degraded rows) and calm plain pace gauges/labels (e.g. `Slacking`) also use 0.72 opacity, while alert-coloured, driver, and actionable-pace elements stay bold at full opacity; HoverCard keeps percentages bold. Overview and HoverCard also render structured `extraLines` (`{ text, exhausted }`, mapped by `Card.present` to `colorRole` and `opacity`) below window rows, highlighting exhausted (`exhausted: true`) lines in `Commons.Color.urgent`. Gemini's `Claude/GPT` limits are dropped in `Usage.js` and never become extra lines; the owner hid that quota as too small to matter (2026-12-22) and may bring it back. For fresh lapsed sign-ins (`reauth`) or unconfigured providers (`setup`), Overview omits the redundant `authHelpText` summary line and renders only a keyboard-navigable `Sign in again` or `Set up <Provider>` `CursorButton` (HoverCard and degraded cards keep their diagnosis). Activating it switches the same panel into an in-panel sign-in view running `omarchy-agent-account-add --events` via `Process` (parsed by [SignIn.js](../../SignIn.js): install progress, accent device code, `qs.Ui` `TextField` paste input for Gemini/Claude, `Open the sign-in page again`, `Cancel`/`Try again`, and auto-return + refresh on completion). While waiting for the sign-in page, device code, or code check, the view shows an accent spinner (`Style.reduceMotion`-aware) with immediate status text (`Starting sign-in…`, `Opening sign-in page…`, or `Checking code…`). Once the URL or code arrives (and no paste field or code check is active), the panel sets `KeyboardPanel.yielding` so clicking the browser keeps the device code visible, and falls back to focusing the default browser by desktop-entry stem (trying both stripped reverse-DNS and suffix combinations). [ShellState.js](../../ShellState.js) shares sign-in state across monitors. The `BarWidget` where sign-in starts runs the `setsid` process group. Its provider's pill dims on every monitor. Restarts normally wait for `SIGTERM` exit. If that monitor disconnects mid-sign-in, a pending restart on a surviving monitor starts immediately. Otherwise survivors show “Sign-in was interrupted. Try again.” (`signin.interrupted`) until Back, Escape or Try again. Sign-in trims trailing punctuation from extracted URLs. Completion clears stale refresh history and bypasses the 3-minute floor if the background updater has not written a fresh record yet.
[Card.js](../../Card.js) exports `present` (the HoverCard and Overview view-model adapter, receiving `Pace.label`), `updateLine` (the `UpdateLabel` adapter, receiving `Usage.agentId` and `Usage.updateAge`), `setupAction`, `iconSize`, `drainBadge`, `CREDITS_ICON` and `ICON_GROW`; [Pace.js](../../Pace.js) supplies pace labels. On stale/failed cards or unpaced `0%` windows, both HoverCard and Overview fall back to the window's colour via `Card.present` so `Cooked` stays urgent red alongside `0%`.
Both cards render `Card.present(...).rows`: the windows, then Fable, then reset rows, all shaped like window rows. **Fable** sits directly under `Weekly` with its percentage only, coloured by quota left (plain, `warning` under 20%, `urgent` under 10%), and no pace gauge or label, because never using Fable is a fair choice (owner, 2026-12-22). When its reset matches Weekly's, Hover sets the two rows as close together as a window and its reset line and shows one `Resets in …` line under the pair; Overview always repeats Fable's `(…)`, because the matching columns look better than avoiding the repeat (owner, 2026-12-22). Fable takes a non-driver label. **Banked resets** (full and free) and **Fable resets** each get a row with the badge (“󱙹 2”) where the percentage goes and `Expires in 20d4h` under it in Hover, or `(20d4h)` beside it in Overview, in the same format as reset countdowns (`23h40`, `12m`), always shown and coloured on a 30-day lifetime (`warning` under 6 days, `urgent` under 3). Fable rows and reset rows hold zero-opacity copies of the Weekly row's gauge and pace label, so their values line up under Weekly's percentage. Cards signal with weight and colour only, never advice text (owner, 2026-12-22): the Banked resets row turns bold when its expiry is `urgent` or a weekly window is at `0%`; Fable resets never turn bold; stale and failed cards dim the rows. On the bar an On or Auto pill adds “ 󱙹 2” for banked resets (never Fable ones) from a `warning` expiry or a weekly window at `0%`, with the expiry only from a `warning` one: days alone (`(5d)`) until it is `urgent`, then the cards' format (`(2d4h)`, `(23h40)`, `(12m)`; owner, 2026-12-23), per `Visibility.layout(...).credits`; an `urgent` expiry also reveals a hidden Auto pill (ADR 0002). The symbol is the Nerd Font piggy bank outline (`md-piggy_bank_outline`, U+F1679) followed by a space (the glyph overhangs its cell), defined once in `Card.resetCreditsBadge`; the owner chose it on 2026-12-22 over `⟳`, which they could not read and the bar font lacks.
[UpdateLabel.qml](../../UpdateLabel.qml) delegates to `Card.updateLine` and stays hidden for fresh healthy readings under 15 minutes old, appearing only during requested refresh activity, for three seconds after a requested result or failure, when a fresh reading is 15 minutes old or older, or when a stale card has no windows or a paused login (since `Card.present` already reports the age alongside the diagnosis; fresh `failed` cards still show their update age).
`Commons.Translations` in BarWidget supplies [English strings](../../i18n/en.json); translate words in QML `text:` bindings rather than embedding them directly (`text-literals` in Design.test.mjs).

## Pace gauges

Reuse [PaceGauge.qml](../../PaceGauge.qml) with the default `PaceGauge.Pill` size on the bar and `PaceGauge.Card` in both popups.
Each draws five segments from the centre toward the top for surplus and bottom for deficit; the popup variant is smaller.

## Settings choices

- Reuse `ChoiceButtons` in SettingsPopup for a row of mutually exclusive buttons, as in provider On / Auto / Quiet / Off. Auto and Quiet explain their visibility rules on mouse hover. Fixed widths per choice keep columns aligned with or without arrows (agent choice).
- Reuse `ChoiceRow` for a label plus `ChoiceButtons`: `5-hour window` (`Full` / `Gauge` / `Off`) and `Bar details` (`On` / `Auto` / `Off`, setting both `numberMode` and `countdownMode` together). When they differ, show muted `mixed` with no selection.
- Provider rows follow the file order, including Off rows. Dim Off providers and show reorder buttons only for enabled providers with peers; unavailable directions are disabled and dimmed.
- `Banked reset credits` and independent `Percentages`/`Reset countdowns` live in [settings.conf](../settings.md) (`Edit settings file`). Pace gauges always show and the logo is always centred; there is no setting for either.
- Above `Edit settings file`, show only the first unrecognised line in plain body text, elided on the right.

## Keyboard shortcut

Use one `CursorButton` for the chord (edit) or Set up… (copy and edit), with the same row key for both.
The host reads `omarchy-menu-keybindings --records` asynchronously at shell startup and once per panel open, sharing the result across bars. Hide the row and omit its cursor target when `Shortcut.parse` returns `null`.
The hover hint uses that shared result, even before the first panel open. It stays hidden without a bound chord.
This is a Hyprland binding, not a stored plugin setting. Open the editor and never write the binding directly.

## Setting names

- A setting and each of its values has one user-facing name: the English string in `i18n/en.json` that the Settings panel shows.
- In [the settings reference](../settings.md), pair labels with file values, as in "Gauge (`gauge`)".

## Refresh feedback (agent choice)

- Keep the header `CursorButton` (borderless) and use the Agents panel's Nerd Font sync arrows at body size, centred at the height of the Overview button. Disable it when no providers are enabled.
- Overview also provides a quiet borderless per-provider refresh `CursorButton` at the right edge of each provider header (dimmed at rest, full opacity on hover/focus or when stale/failed).
- Background checks stay silent except for failures and old readings. A click during a check joins matching work or reports busy. For requested refreshes, dim only the requested running pills to idle opacity. Rotate the arrows once per 900 ms and finish the current turn upright; with reduced motion, dim the arrows instead.
- Highlight the update line during requested refresh and for three seconds after a result, using the accent for activity or success and urgent for failure. Tint the header arrows for the result on either tab.
- A manual request inside the floor shows “Updated just now” for fresh results, never for a failed run. Normal age wording resumes after the highlight.
