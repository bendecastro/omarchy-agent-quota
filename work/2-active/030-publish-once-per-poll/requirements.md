# Requirements: publish once per poll

## Problem Statement

Every 30 seconds the bar pauses while the plugin re-reads five records. After each one it republishes all five providers and recomputes every card that has been opened, even when nothing changed.

## Solution

Read all requested records, then publish the result once. What the bar shows does not change.

## User Stories

1. As a user, I want the bar to stay responsive while quotas are polled, so that animations and clicks do not stall.
2. As a user, I want the same pills, cards and warnings as before, so that a speed fix changes nothing I rely on.
3. As the owner, I want the poll measured against the 16 ms target, so that I know whether it is met.
4. As a maintainer, I want a check that fails if one re-read publishes several times, so that the fix cannot quietly come undone.

## Implementation Decisions

- The records reader's re-read function collects each provider's new snapshot and replaces its published map once, after the last record. Records it was not asked to read keep their current snapshot.
- Its return value keeps the same shape and holds the newly read snapshots.
- An empty request publishes nothing.
- A record that is missing or invalid is collected like any other, with the same diagnostic snapshot as today.
- If reading fails unexpectedly part way, the reader must not stay in its collecting state: the next file change still publishes.
- A single record changing on disk publishes on its own, as today.
- Accepted difference: publication no longer runs on half-updated sets, so a provider's old reading is no longer republished while others are re-read. The final result comes from the new readings only.

## Testing Decisions

- Seam: the real records reader in the offscreen QML harness, with its fixture files. It already covers valid, empty, invalid and missing records and every provider combination.
- Count changes to the published snapshots during one re-read: one for a non-empty request, none for an empty one. Also check that a file change after a re-read still publishes.
- The check counts work, not time, so machine load cannot make it fail.

## Out of Scope

Sharing reads between monitors, pausing closed cards, publication caused by the session-window setting, and the fetch itself.

## Further Notes

Decision record 0005 keeps reading a record cheap enough for every poll; this item does not change how often records are read.
