# Show a quota drain on the pill

Why: The owner sometimes spends a provider's spare weekly quota on purpose before an early reset (a "quota drain"). Nothing on the bar shows that one is on, or that an offer waits for an answer.
Done when: With a status file naming a provider, its pill shows a drain icon beside the logo (full while running, dimmed while offered) and the hover card and Overview show one Drain row. Without the file the widget looks and behaves exactly as today.
Blocked by: nothing
Kind: feature
Changes UI: drain icon on the pill, one Drain row in the hover card and Overview
Source: owner interview, 2026-12-27; the writer is Scripts `240-tell-the-quota-widget-about-a-drain`
Planned: bc-draft-to-ready 2026-12-27
Dependencies: none new
Build driver: pi · anthropic/claude-opus-5-6:low
Built by: pi · openai-codex/gpt-6.3-astra:medium
Reviewed by: pi · anthropic/claude-opus-5-6:low
Plan driver: pi · anthropic/claude-opus-5-6:low
Planned by: pi · anthropic/claude-opus-5-6:low
Plan review: none: small, optional, easy to undo; the owner looks at the live bar before it is pushed

Owner, 2026-12-27: "make sure you follow the feel of the widget and don't start bloating it with verbose garbage, be extremely concise because we need the info but don't ruin the feel we built".

## Requirements

1. **Status file.** `${XDG_STATE_HOME:-~/.local/state}/agent-quota/drains.json`, optional, written by any outside tool:
   `{ "codex": { "state": "running", "until": "2026-12-28T09:00:00.000Z", "reset": "2026-12-28T00:00:00.000Z" } }`
   Keys are provider ids. `state` is `running` or `offered`. `until` is required: from that moment the entry is ignored, so a crashed writer cannot leave the icon on. `reset` is the expected reset, or `null` when unknown. A missing file, `{}`, unreadable JSON, an unknown provider or a malformed entry shows nothing and logs nothing.
2. **Pill.** One Nerd Font glyph directly after the logo, in the bar's font size and plain text colour. No text, no countdown, no colour of its own (colours already mean pace). Running: filled glyph, full opacity. Offered: the outline version of the same glyph at the project's usual dimming. Suggested pair: `md-water` / `md-water_outline`; check both exist in the bar font and read clearly at real size, otherwise pick a closer pair. Define it once beside `resetCreditsBadge` in `Card.js`. It also shows next to a `?` pill.
3. **Auto.** A provider on Auto with a live entry shows its pill, whatever else is due; this alone brings no numbers or countdowns. Off stays off.
4. **Card row**, last, in the shape of the Banked resets row. Label `Drain` or `Drain offer`; the same glyph on the right. Hover's second line: `Resets in 17h · 00:00` (existing string and time formats), `Reset due` once `reset` has passed, `Reset time unknown` for `null`. Overview: glyph then `(17h)`, `(due)` or nothing. No other words anywhere: no tooltip, explanation, button or setting.
5. **Upkeep.** Read once for all monitors, as usage records are. The icon appears and goes with a file change and also expires on the ordinary poll without one. The file may not exist when the shell starts, and may be replaced by rename.

## Steps

- [x] Build it, with unit cases for the parser (every malformed shape in requirement 1, expiry exactly at `until`), Auto reveal, both row states, the three reset lines, and unchanged output without an entry; add running and offered pills to the `scripts/panel-look` contact sheet and a running and an offered capture to `scripts/hover-look`.
- [x] In the same change: glossary line for **Drain**, a dated amendment to ADR 0002 for the Auto reveal, one line each in `docs/design/controls.md` and `docs/design/README.md` for the new captures, and a short "Quota drain" section in `docs/settings.md` describing the file.

## Outcome

Built 2026-12-27 in `b9c7e96`, `4cfda61`, `16e6934` and `8382256`: a flame after the logo, filled while a drain runs and a dim outline while one is offered. The owner looked at the first version (a water drop) in the live bar, picked the flame from ten drawn options and asked for it larger, At the owner's request a running flame takes the theme's orange (`9109fad`); an offer stays plain. At the owner's request the flame matches the logo's height on the bar, and the flame and the banked-resets pig are larger on the cards and bar (`37cee35`, `ca17a96`). Full gate passed on `ca17a96`; the live bar shows the running Codex drain.
