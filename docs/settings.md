# Agent Quota settings

In `~/.config/omarchy/shell.json`, find the entry with `"id": "bc.agent-quota"`
under `bar.layout`. Put settings alongside `id`. Omarchy reloads the file when
you save it. If the JSON fails to parse, the shell uses defaults and won't
save bar changes over the broken file. Fix the JSON and save again.
See `/usr/share/omarchy/shell/shell.qml` (lines 94–105, 135 and 164–172).

## Settings panel and `shell.json`

The plugin's Settings popup shows the everyday controls: **Providers** (order plus On / Auto / Off),
**5-hour window**, **Bar details** (sets Percentages and Reset countdowns together),
**Keyboard shortcut**, and **Edit settings file**.

All six keys below are supported in `manifest.json`, Omarchy's widget settings, and
`~/.config/omarchy/shell.json`. Fine-tuning keys (`showResetCredits` and independent
`numberMode` / `countdownMode`) live in `shell.json` or Omarchy's widget settings.

Use the stored values in parentheses. In JSON, quote enum strings and provider
IDs, but not booleans. Defaults below come from [manifest.json](../manifest.json).

| Setting (key) | Type | Choices (stored values) | Default |
| --- | --- | --- | --- |
| Providers (`providers`) | multiselect (array) | Claude (`claude`), Codex (`codex`), Gemini (`gemini`), Grok (`grok`), Muse (`muse`) | Claude, Codex, Gemini, Grok, Muse |
| Auto-show providers (`autoProviders`) | multiselect (array) | Claude (`claude`), Codex (`codex`), Gemini (`gemini`), Grok (`grok`), Muse (`muse`) | Claude, Codex, Gemini, Grok, Muse |
| Percentages (`numberMode`) | enum (string) | Auto (`auto`), Off (`off`), On (`on`) | Auto |
| Reset countdowns (`countdownMode`) | enum (string) | Auto (`auto`), Off (`off`), On (`on`) | Auto |
| 5-hour window (`sessionMode`) | enum (string) | Off (`off`), Gauge (`bar`), Full (`full`) | Full |
| Banked reset credits (`showResetCredits`) | boolean | On (`true`), Off (`false`) | On |

Providers sets the bar order. A provider in both lists is **Auto**, one in
Providers alone is **On**, and one absent from Providers is **Off**.

Pills always show pace gauges for the windows they display, and the provider logo
sits between the 5-hour and weekly sides.

Keys left over from removed settings (the old `showCountdowns` and `showSession`, Pace bars
and Provider logo) are ignored. Use Reset countdowns (`countdownMode`) and 5-hour window
(`sessionMode`) instead of the first two.

## Outside the panel

[BarWidget.qml](../BarWidget.qml) also reads two numbers:

- `fontSize`: base font size, default 11, minimum 8.
- `horizontalMargin`: space on each side, default 7.5. Negative values clamp to 0.

For either key, setting 0 restores the default.

## Command line

`omarchy bar get bc.agent-quota <key>` reads a stored setting, not its default.
It exits with status 1 if the key is unset. To change one setting, use
`omarchy bar set bc.agent-quota <key> <value> [--json]`. Omit `--json` for
strings and include it for arrays, booleans and numbers.

```sh
omarchy bar get bc.agent-quota sessionMode
# Set the 5-hour window to Gauge
omarchy bar set bc.agent-quota sessionMode bar
# Turn Banked reset credits Off
omarchy bar set bc.agent-quota showResetCredits false --json
# Show Claude before Codex and turn the other providers Off
omarchy bar set bc.agent-quota providers '["claude","codex"]' --json
omarchy bar set bc.agent-quota fontSize 12 --json
```

## Quota drain

An external tool can write `${XDG_STATE_HOME:-~/.local/state}/agent-quota/drains.json`, keyed by provider ID:

```json
{"codex":{"state":"running","until":"2026-12-28T09:00:00.000Z","reset":"2026-12-28T00:00:00.000Z"}}
```

`running` shows an orange flame, `offered` a dim outline. Both reveal Auto, never Off.
Use ISO timestamps with a time zone. `reset` is the expected reset or `null` if unknown.
The entry disappears at `until`. Remove it sooner to clear the flame.
