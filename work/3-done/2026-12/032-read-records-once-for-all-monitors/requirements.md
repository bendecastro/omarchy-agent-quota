# Requirements: read the records once for all monitors

## Problem Statement

With several monitors, each bar watches, reads and parses the same five records. The copies all run in the same moment, so each extra monitor lengthens the pause.

## Solution

One bar reads the records and shares the readings with the others.

## User Stories

1. As a user with several monitors, I want polling to cost about the same as with one, so that the bars stay responsive.
2. As a user, I want every bar to show the same reading, so that monitors never disagree.
3. As a user, I want pills to stay put when I plug in or unplug a monitor, so that they do not go blank.
4. As a user, I want a manual refresh to work from any monitor.
5. As the owner, I want this built only if measurement still shows a miss.

## Implementation Decisions

- The **host** is the first registered bar, which already runs the poll and saves settings. Only the host has an active records reader and file watches. Other bars are **peers**.
- The shell-wide coordinator keeps the latest readings and pushes them to every bar when they change, the way it already pushes refresh and sign-in state.
- Any bar that needs a fresh read asks the coordinator, which has the host read and returns the records. No bar reads through its own reader.
- Each bar still publishes its own pills from the shared readings, with its own grace time and preferences.
- On the poll, bars note the tick before the host reads, as today, and the host reads once.
- The shared readings cover all supported providers, enabled or not, as each bar's reader does today. This also holds after a host change.
- A request to read names its providers. Only those are read and returned, so a refresh of one provider can fetch only that one.
- A new host reads all supported records at once when it takes over. Until that finishes, bars keep the last shared readings.

### State model

Rows are the state before the event. "Read once" means each requested record is parsed once, whatever the number of bars, and the result reaches every bar in one publication per bar. The poll, a full refresh and the end of a refresh request the enabled providers.

| Event | One bar (host) | Host and peers, no refresh running | Host and peers, a peer owns the running refresh | Host and peers, the host owns the running refresh |
| --- | --- | --- | --- | --- |
| 30 s poll | Read once; start a fetch if due and none is running | Read once; the host starts a fetch if due | Read once; no second fetch | Read once; no second fetch |
| A record changes on disk | That record is parsed once and published | Parsed once; every bar updates | Same; the refresh stays running | Same; the refresh stays running |
| Quota-reset wake (a timer on the host only) | Same as the 30 s poll | Same as the 30 s poll; a new host reschedules it from the shared readings | Not possible: the timer is stopped while a refresh runs, and set again when it ends | Same as left |
| Refresh of one provider, from any bar | Only that record is read and returned; only that provider can be fetched | Same, read through the host; the asking bar owns the fetch; feedback on every bar | Only that record is read; reported busy or already running, no second fetch | Same as left |
| Manual refresh from the host | Read once; fetch if allowed; feedback shown | Read once; the host owns the fetch; feedback on every bar | Read once; reported busy or already running, no second fetch | Same as left |
| Manual refresh from a peer | Not possible: there are no peers | Read once through the host; the peer owns the fetch; feedback on every bar | Read once; reported busy or already running | Same as left |
| The refresh process ends | Read once, then released | Not possible: none is running | Read once through the current host, then the peer releases it; every bar gets the result | Read once, then the host releases it |
| The record change arrives before the process ends | Published on change; the read at the end gives the same reading | Not possible: none is running | Same as one bar, on every bar | Same as one bar, on every bar |
| The process ends before the record change arrives | The read at the end publishes the new reading; the late change gives the same reading | Not possible: none is running | Same as one bar, on every bar | Same as one bar, on every bar |
| A bar is added | It becomes a peer and shows the shared readings at once, without reading | Same | Same, with the running feedback | Same, with the running feedback |
| A peer is removed | Not possible: there are no peers | No read; the others are unchanged | If it owned the refresh, the refresh is released as today; otherwise unchanged | No read; the refresh stays running |
| The host is removed | No bars remain: reading stops; the next bar to register becomes host and reads all records | The next bar becomes host, keeps the shared readings on screen and reads once | Same; the owning peer finishes through the new host, or keeps ownership if it is the new host | The refresh is released as today, then the next bar becomes host and reads once |
| A provider is enabled or disabled | Its current shared reading shows at once, or its pill goes; nothing waits for the next poll | Same on every bar | Same; the refresh stays running | Same; the refresh stays running |
| The session-window setting changes | All supported records are read again under the new setting | The host reads them again; every bar updates | Same; the refresh stays running | Same; the refresh stays running |
| Sign-in finishes for a provider | That record is read once; the follow-up refresh runs from the host | Same, and every bar updates | Same; the follow-up refresh respects the running one | Same as left |

A missing or invalid record is a reading like any other: it is parsed once and every bar shows the same diagnostic.

## Testing Decisions

- Seams: the existing coordinator tests, which drive stand-in bars through registering, leaving, polling and refreshing; and an offscreen QML run of the real `BarWidget.qml` and reader with three bars.
- Every "not possible" cell needs no check. Every other cell gets one, in the coordinator tests where the real reader adds nothing.
- The guardrail counts parses per poll with three bars. It counts work, not time.

## Out of Scope

Sharing published pills, a different poll interval, refresh rules, and different settings per monitor.

## Further Notes

Settings come from one Omarchy entry, but bars receive a change one after another, so two bars can briefly enable different providers. Sharing readings for all supported providers keeps that harmless.
