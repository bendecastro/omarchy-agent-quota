# ADR 0005: Read quota from Omarchy's agent usage records

Date: 2026-12-15

## Status
Accepted

## Context
The plugin is to be published for any Omarchy user, and the owner wants to run the published version like everyone else. Until now it ran the owner's private `~/bin/bc-agent-quota` script, which only exists on the owner's machines and which calls five undocumented provider APIs with the user's credentials (one fetcher rewrites Claude Code's credentials file). Omarchy itself already collects the same windows for its built-in `omarchy.agents` widget: `omarchy-agent-usage-update` writes one JSON record per agent to `~/.local/state/omarchy/agents/usage/<id>.json`, using each provider's own sign-in. On 2026-12-15 the records matched the private script for Codex (weekly only), Gemini (5-hour and weekly) and Muse (no windows).

## Decision
The plugin reads those records and never reads credentials or calls provider APIs itself. A pure JavaScript adapter turns a record into the payload the widget already renders; pace and colours are computed in the plugin (ported from the private script's pace module, ADR 0001). When a record is older than the poll interval allows, the plugin asks Omarchy to refresh it with `omarchy-agent-usage-update --limits-only <agent>`. Gemini is Omarchy's `agy` record.

## Alternatives considered
- Bundle the private fetchers (about 1,550 lines). Rejected: the plugin would own fragile private APIs and handle users' tokens, which is a privacy and maintenance burden for every user.
- Keep calling `~/bin/bc-agent-quota`. Rejected: works only for the owner.

## Consequences
The record format (`schemaVersion: 1`) is internal to Omarchy, so the adapter must check the version and fail visibly, and Omarchy updates need a quick check. Banked reset credits come only from what Omarchy reports: Codex today; Claude's are in open upstream pull request omacom/omarchy#18567 (same `resetCredits` shape, so the plugin reads them without change once it ships); Grok's are not reported. Records hold an account email (`accountName`, per-account `email`); the plugin must not display or log it, and tests use made-up records only.
