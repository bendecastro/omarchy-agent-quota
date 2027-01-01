# Renew lapsed Claude and Grok logins

Why: Their saved logins lapse after about 8 and 6 hours and only their own apps renew them. Someone who has not used the app since sees `?` although nothing is wrong.
Done when: A lapsed Claude or Grok login on an enabled provider is renewed by the plugin without the user doing anything, `?` appears only when that fails, and the settings file can turn it off.
Stage: now
Blocked by: 034-own-settings-file, 035-quiet-providers
Kind: feature
Changes UI: no `?` for a lapsed login unless renewing failed; hover and Overview say what to do
Source: owner interview, 2027-01-01
Planned: bc-draft-to-ready 2027-01-01
Dependencies: none new
Plan driver: self
Planned by: pi · anthropic/claude-opus-5-6:high
Build driver: pi · anthropic/claude-opus-5-6:high
Built by: pi · openai-codex/gpt-6.3-astra:low
Plan review: none: cheap to undo, and every diff is reviewed before it lands; the owner looks at the live bar before a push
Review: OK with notes after one fix; the later swap to `/usage` was checked by the tests in Outcome, not reviewed again
Reviewed by: pi · anthropic/claude-opus-5-6:medium
Gate: `scripts/gate` passed on e7f53dd
Rounds: 1 blocking reviews, 0 replans

## Requirements

1. **Trigger.** Omarchy's record for `claude` or `grok` says `Limits paused` (also when it still carries the last limits). `Sign-in expired` and `Waiting for auth` are real sign-outs: never renew those. The plugin never reads, stores or logs credentials.
2. **How.** Run the provider's own app, then read the limits again. One constant per provider:
   - Grok: `grok models` (seen to renew on 2027-01-01).
   - Claude: `claude -p "/usage"`, no tools, no MCP servers, no saved session, user hooks off. It uses no tokens (seen to renew on 2027-01-01).
   Time limit 60 seconds, output discarded, run from a folder without project instructions.
3. **One at a time.** A renewal is part of that provider's limits update, under the same shell-wide lock, so several monitors never renew twice. Success is judged by the record alone: fresh limits afterwards.
4. **When.** On the first poll after the record says paused. After a failure: again 5 minutes later, then hourly, until it works or the record changes. A Refresh click, or a shell waking from sleep, tries at once.
5. **For whom.** On and Auto providers. Quiet ones only in the last 24 hours before the last known weekly reset, or on a Refresh click. Off: never.
6. **Settings, in the file only** (not in the panel), default on:

   ```
   # Renew lapsed logins by running the provider's own app: on, off
   renew-claude = on
   renew-grok   = on
   ```
   Files written before this item have no such lines: default on.
7. **The bar meanwhile.** While a renewal is due or running, On and Auto pills keep the last fresh look while it is within the staleness limit; past that, an Auto pill is hidden. `?` appears on the second failed renewal in a row, as with failed refreshes, and hover says e.g. `Could not renew the login. Start Claude Code.`
8. **Turned off.** A paused provider on Auto stays hidden, no `?`; the Overview says `Start Claude Code to refresh` or `Start Grok to refresh`.
9. Codex, Gemini and Muse behave as today.

### State model

| Record | Renewal setting | Attempts failed | Bar (Auto) | Next |
| --- | --- | --- | --- | --- |
| paused | on | 0 | last fresh look, or hidden when too old | renew on the next poll |
| paused | on | 1 | same | renew after 5 minutes |
| paused | on | 2 or more | `?` with the reason | renew hourly |
| paused | off | any | hidden | never renew; reread the limits as below |
| paused | on, Quiet, over 24 hours before the weekly reset | any | hidden | no renewal until Refresh or the last day; reread as below |
| signed out | any | any | as today | sign in again |
| fresh | any | reset to 0 | as today | nothing |

While a login is paused the limits are still reread on the ordinary schedule (at least every 15 minutes), because the user's own app may have renewed it. A reread never starts the app, and never resets or postpones the next renewal.

## Steps

- [x] Paused flag in `Usage.js`, renewal choice, timing and command in `Refresh.js`, bar rule in `Visibility.js`, test first: every row above, the Quiet last-day edge, both providers paused at once, forced refresh, a missing app, a timeout.
- [x] Wiring in `BarWidget.qml`, settings lines, card texts; a `tests/qml` case with fake `claude` / `grok` / `omarchy-agent-usage-update` on `PATH` and two bars proving one renewal runs.
- [x] Docs in the same change: a `README.md` line that the plugin does this, what Claude's costs and how to turn it off; `docs/settings.md`, `docs/glossary.md` (Paused), `docs/PRD.md`, a dated amendment to ADR 0005.

## Outcome

Built 2027-01-01, merged in `945bed3`, fixed in `bc35020`. Claude's renewal first sent a tiny Haiku prompt; tests that evening replaced it with `claude -p "/usage"`. On the real login, 292 seconds before expiry, it renewed for 8 hours with 0 tokens and $0. With a made-up login behind a blocking proxy, Claude Code 2.1.358 contacted the login server when 4 minutes were left, 1 minute after expiry and 10 hours after expiry, and not when 6 hours were left. Left as is: on a Quiet provider's last day the card says `Start Claude Code to refresh` although the plugin renews it itself.
