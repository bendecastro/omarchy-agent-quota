# Read quota from Omarchy's usage records instead of the private script

Why: The plugin only works on the owner's machine because it runs a private quota script; published users need it to work from Omarchy's own data (ADR 0005).
Done when: The plugin shows quota, pace, colours, countdowns and reset credits from `~/.local/state/omarchy/agents/usage/<id>.json` with no reference to the private script, personal executable paths or provider credentials, and the gate checks tracked files for personal data.
Stage: now
Blocked by: nothing
Kind: feature
Source: owner request 2026-12-15
Dependencies: none new

## Steps

- [x] Add a pure JavaScript adapter (for example `Usage.js`, loaded like `Pace.js`) that turns one Omarchy usage record plus the current time into the payload `ProviderItem.qml`'s `parsePayload` already consumes (`provider`, `status`, `stale`, `windows[{label,left,color,resetText,resetColor,resetAtText}]`, `plan`, `resetCredits{count,expiryText,expiryColor}`, `sessionPace`, `weeklyPace`, `extraLines`, `tooltip`), matching the field rules in the private script's doc. Port pace from `lib/quota-pace.mjs` (balance steps at ±7 and ±20 points, 5-hour window without surplus colour, weekly with mauve surplus) and window colours from `lib/percent-colors.mjs`. Map plugin provider `gemini` to record id `agy`. Done when node:test cases with made-up records cover: used fraction to % left, window order and labels (5-hour, Weekly, extra limits such as Fable Weekly as extra lines), reset text under and over 24 hours, pace steps and colours, exhausted, stale (`limitsStale` or old `limitsFetchedAt`), idle (ready, plan, no limits, e.g. Muse), setup (no record, not ready or auth help text), paused (`usageStatusText` without limits, e.g. Grok), Codex reset credits, unknown `schemaVersion`, and that no email or account field appears anywhere in the payload.
- [x] Wire `ProviderItem.qml` to read the record file (no Node at runtime; Quickshell `FileView` or an equivalent read) and pass the adapter's payload to `parsePayload`; replace `quotaBin` polling. Read every poll and file change. Batch due agents in `BarWidget.qml` with the age, backoff and manual refresh rules in ADR 0005. Done when no tracked file references the private script or personal executable paths, `omarchy plugin validate .` passes, and `omarchy agent look plugin .` renders the widget without QML errors.
- [x] Add a gate stage that fails when a tracked file contains an email address (except `*.invalid` placeholders), a JWT, an `sk-` key or token field names with values. Done when it passes on the tree and fails on a planted test string in a temporary copy.
- [x] Update `docs/PRD.md` Boundaries, `.bc-agent/conventions/file-layout.md` and `validation.md` for the new data source and checks.

Review: reviewer (2 must-fix: Codex model limits, refresh rate) → fixed; re-reviewer (1 must-fix: multi-monitor sharing) → fixed by integrator with a failing test first
Gate: scripts/gate passed on tree d6fd97d4af938d28e1eb0d38286bb7a823a77acf (2026-12-15)
Rounds: 2 blocking reviews, 0 replans

## Outcome

Done 2026-12-15. The plugin reads Omarchy's usage records through `Usage.js`, requests new limits through one shared, backed-off updater (`Refresh.js`, `RefreshState.js`), and the gate has a privacy stage. Claude banked resets wait on omacom/omarchy#18567.
