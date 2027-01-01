# Agent Quota settings

Right-click the bar and choose **Edit settings file**. Agent Quota opens
`~/.config/agent-quota/settings.conf` (or `$XDG_CONFIG_HOME/agent-quota/settings.conf`
if set). Save to apply changes on every monitor. The panel edits the same file.

## Providers

Put one provider per line, in bar order. For example:

```conf
codex = on    # Always on the bar
claude = auto # Show when there's something to act on
muse = quiet  # Only urgent gauges and live drains
grok = off    # Hide everywhere
```

The provider keys are `claude`, `codex`, `gemini`, `grok` and `muse`.
All default to Auto (`auto`). Omitted providers follow the listed ones in that
order. The Settings panel also lets you choose On (`on`), Auto, Quiet (`quiet`) or Off (`off`)
and move enabled providers. Off rows keep their file positions; arrows skip them. See [when Auto appears](decisions/0002-auto-visibility.md).

Idle providers stay hidden on Auto. On shows a dash instead.

**Quiet** keeps refreshing and stays in Overview. The bar shows the logo and only the gauges due:

- **Red:** a severe deficit or empty window, but only if a fresh reading fetched less than an hour ago showed a drop in quota left in any window of that provider. Compare matching durations and occurrences in fetch order. Neither a reset nor the reading fetched by login renewal counts. After a shell restart, the bar waits for another drop. Turning the 5-hour window Off hides its gauge.
- **Purple:** weekly Hoarding with less than 24 working hours until reset, even without recent use.

Stale or failed readings hide both gauges. A live drain still shows the logo and flame.
Quiet never shows percentages, countdowns, reset badges, dashes or question marks on the bar.

## Pace

These two settings live only in the file. Add either line to an existing file:

```conf
unused-quota = off
days-off = sat sun
```

`unused-quota` defaults to `on`. Set it to `off` to show On pace instead of
Slacking, Hoarding or a 5-hour nudge. Low quota, deficits and banked resets still show.

`days-off` defaults to `none`. Use full English day names or their first three
letters, separated by spaces or commas. An unknown day or all seven days makes
the entire line invalid. Weekly pace skips those local days. On a day off,
unused quota reminders stop until the next working day. For a Monday midnight reset
with weekends off, Friday is the last working day. If only days off remain before the
reset, weekly pace no longer warns early: you see low quota, an empty window or quota
about to run out within two hours. Percentages, countdowns, 5-hour pace and that
two-hour warning still use actual time.

## Login renewal

When Omarchy reports **Limits paused**, Agent Quota runs the provider’s app and asks
Omarchy for fresh limits. Claude Code opens its usage page and Grok lists
models; neither uses quota. The plugin discards the output and never reads
credentials. An expired sign-in still needs you to sign in again.

`renew-claude` and `renew-grok` both default to `on`, even in older files.
To turn either off, add or change its line in the file, not the panel:

```conf
renew-claude = off
renew-grok   = off
```

On and Auto try on the next poll. Quiet only tries with less than 24 working hours left
before the last known weekly reset. Refresh tries immediately, even on Quiet.
Off providers never renew. With renewal disabled, Auto stays hidden and Overview
tells you which app to start. Agent Quota keeps asking Omarchy for limits at least
every 15 minutes, which uses no quota, so it notices when you start the app yourself.

While waiting for renewal, On and Auto keep the last fresh quota reading for up to 30 minutes from
fetch with a monitored session window, otherwise an hour. Auto then hides. On shows `?` without a recent fresh reading, even with renewal disabled.
Setup and Idle do not count as quota readings.
After two failed attempts, On and Auto show `?`. Hover or open Overview to see
which app to start. The first retry is after five minutes, then hourly. Waking
the shell skips the retry delay.

## Display

| Setting | File key | Values | Default |
| --- | --- | --- | --- |
| 5-hour window | `5-hour-window` | Full (`full`), Gauge (`gauge`), Off (`off`) | `full` |
| Percentages | `percentages` | On (`on`), Auto (`auto`), Off (`off`) | `auto` |
| Reset countdowns | `countdowns` | On (`on`), Auto (`auto`), Off (`off`) | `auto` |
| Banked reset credits | `banked-resets` | On (`on`), Off (`off`) | `on` |
| Text size | `font-size` | Pixels, minimum 8 | `11` |
| Space on each side | `margin` | Pixels, minimum 0 | `7.5` |

**Bar details** in the panel sets Percentages and Reset countdowns together.
When the settings differ, the panel shows **mixed**. Edit the file to set them separately, hide the banked reset badge or adjust sizes.
**Keyboard shortcut** opens `~/.config/hypr/bindings.lua`; the shortcut belongs to Hyprland.
The place on the bar belongs to Omarchy: drag the widget, or use [`omarchy bar move`](../README.md#install).

## Editing and recovery

Use `key = value` without quotes. Spacing and letter case don't matter. `#` starts
a comment. The last occurrence of a key wins. Missing or invalid values use the
default, except that invalid or empty renewal values mean `off`. Settings shows the first line it couldn't understand above **Edit settings file**.
The panel keeps comments and unrelated lines, including unknown settings.

On first use, Agent Quota copies your widget settings from Omarchy's `shell.json`
into a commented file. It leaves the old keys alone and ignores them while the
file exists. Neither `omarchy bar set` nor Omarchy's widget settings change this file.

If you delete the file, the next panel change recreates it from the current choices,
but a cold start without it imports the widget settings or defaults again.
If the file is empty or unreadable, the bar keeps its last settings and won't write
over it; at a cold start it uses the widget settings or defaults. When the file is empty or can't be
read or saved, a panel change is not applied and the panel says so.

## Quota drain

An external tool can write `${XDG_STATE_HOME:-~/.local/state}/agent-quota/drains.json`, keyed by provider ID:

```json
{"codex":{"state":"running","until":"2026-12-28T09:00:00.000Z","reset":"2026-12-28T00:00:00.000Z"}}
```

`running` shows an orange flame, `offered` a dim outline. Both reveal Auto and Quiet, never Off.
Use ISO timestamps with a time zone. `reset` is the expected reset or `null` if unknown.
The entry disappears at `until`. Remove it sooner to clear the flame.
