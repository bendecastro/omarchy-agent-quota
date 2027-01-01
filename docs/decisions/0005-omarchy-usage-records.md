# ADR 0005: Read quota from Omarchy's agent usage records

Date: 2026-12-15

## Status
Accepted

## Context
The plugin is to be published for any Omarchy user, and the owner wants to run the published version like everyone else. Until now it ran the owner's private quota script, which only exists on the owner's machines and which calls five undocumented provider APIs with the user's credentials (one fetcher rewrites Claude Code's credentials file). Omarchy itself already collects the same windows for its built-in `omarchy.agents` widget: `omarchy-agent-usage-update` writes one JSON record per agent to `~/.local/state/omarchy/agents/usage/<id>.json`, using each provider's own sign-in. On 2026-12-15 the records matched the private script for Codex (weekly only), Gemini (5-hour and weekly) and Muse (no windows).

## Decision
The plugin reads those records and never reads credentials or calls provider APIs itself. A pure JavaScript adapter turns a record into the payload the widget already renders; pace and colours are computed in the plugin (ported from the private script's pace module, ADR 0001). Reading a record is cheap and happens on every poll and file change; asking Omarchy to fetch new limits is not, because each fetch calls the provider and Anthropic refuses requests more often than about every 180 seconds (Omarchy's own widget refreshes every 900 seconds, 180 near a limit). So the widget, not each provider pill, runs at most one `omarchy-agent-usage-update --limits-only <agents...>` at a time for every agent whose limits are older than 300 seconds, and after a run that leaves a record stale or unchanged retries once at 300 seconds before doubling up to 900 seconds (amended 2026-12-21; see [ADR 0002](0002-auto-visibility.md)). The refresh button may force one run but still respects the 180-second floor. There is no poll interval setting: the record files are watched, and a fixed 30-second check only decides whether limits are due, so a shorter interval would change nothing and a longer one would only make data older. A user who also runs Omarchy's `omarchy.agents` widget gets its updates for free, because the age check reads `limitsFetchedAt`. Gemini is Omarchy's `agy` record.

## Alternatives considered
- Bundle the private fetchers (about 1,550 lines). Rejected: the plugin would own fragile private APIs and handle users' tokens, which is a privacy and maintenance burden for every user.
- Keep calling a private quota script. Rejected: works only for the owner.

## Consequences
The record format (`schemaVersion: 1`) is internal to Omarchy, so the adapter must check the version and fail visibly, and Omarchy updates need a quick check. Banked reset credits come only from what Omarchy reports: Codex today; Claude's are in open upstream pull request omacom/omarchy#18567 (same `resetCredits` shape, so the plugin reads them without change once it ships); Grok's are not reported. Records hold an account email (`accountName`, per-account `email`); the plugin must not display or log it, and tests use made-up records only.

## Amendment (2027-01-01): Renew paused logins

A lapsed access token can pause collection even when the provider’s app can still
renew it. For Claude and Grok only, `Limits paused` takes precedence over ordinary
age and reset scheduling, even with cached limits. `Sign-in expired` and
`Waiting for auth` never trigger renewal. See [login renewal](../settings.md#login-renewal)
for the defaults, retry schedule and visibility rules.

Under the existing shell-wide refresh lock, run each due app in turn from `/`
with a 60-second timeout and discard both output streams. [Refresh.js](../../Refresh.js)
keeps the commands together. Claude Code runs `/usage` without tools, MCP servers,
user hooks or session persistence, which renews the login without using tokens. Grok runs `grok models`. Then run the usual
limits-only update. Fresh limits in Omarchy’s record, not an app’s exit code,
confirm success. This keeps credential handling in the provider apps.
