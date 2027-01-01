# Agent Quota: product requirements

Status: describes the plugin as built at v2.8.0 (2026-12-15). Feature-level requirements
live in work items under `work/`; change this page when the product's scope changes.

## Problem

The owner pays for several AI coding subscriptions, each with a rolling 5-hour window and a
weekly quota. Checking each provider's usage page is slow, so quota is either wasted before a
reset or exhausted mid-task without warning.

## Goals

- Help decide which subscription to use, when to slow down, and when to spend capacity before it resets.
- Waste nothing: the owner aims to use all the quota paid for each week, so spending too slowly is a failure, not a success.
- Readable at a glance, without arithmetic.
- Quiet when nothing needs action (see [ADR 0002](decisions/0002-auto-visibility.md)).

## Users

The owner, on an Omarchy desktop, glancing at the top bar while working with coding agents.

## What it does

- Shows one pill per enabled provider (Claude, Codex, Gemini, Grok, Muse) in the Omarchy bar,
  in a configurable order, with 5-hour and weekly quota left.
- Shows pace: quota left against time left, warning before quota runs out ahead of the reset, as a five-bar gauge and a label (Tokenmaxxing,
  Vibecoding, On pace, Slacking, Hoarding; Cooked when empty). See [ADR 0001](decisions/0001-pace-as-balance.md)
  and [ADR 0003](decisions/0003-words-not-numbers.md). When several windows share a gauge,
  it shows the lowest balance step. Hover and Overview show each window’s own pace.
- Shows reset countdowns and banked reset credits.
- Auto mode: a provider appears only when action is due (exhausted quota, a severe deficit in
  any window, weekly quota under 10% left, a 5-hour Vibecoding deficit, a 5-hour surplus in its
  last hour while the week is behind, weekly Hoarding, a stale reading, a second consecutive
  failed refresh or an immediate failure on a Cooked/stale/error reading). Idle alone never reveals a provider.
  Percentages and countdowns appear for the same causes except 5-hour Vibecoding, weekly Hoarding
  only with its reset under 24 hours away. Rules in [ADR 0002](decisions/0002-auto-visibility.md).
  Stale and confirmed failed readings show a warning-colour
  question mark instead of balances; hover explains the stale or failed reading.
- Quiet mode: keep refreshing and listing the provider in Overview, but only show red gauges after recent use, weekly Hoarding in the final day and live drains. See [settings](settings.md#providers).
- Hover card with details; click opens an Overview, right-click opens Settings.
- Shows a setup indicator (On mode) for a provider with no cached data yet, and marks stale or
  unavailable data instead of showing old numbers as current. A failed refresh keeps the last
  good reading for reference on hover; another source's balance is never substituted.

## Settings

The Settings panel and [settings file](settings.md) share one set of choices across monitors.
Limits are fetched through Omarchy when older than 5 minutes; there is no poll setting (decision 0005).

## Boundaries

- Read schema 1 records under `$XDG_STATE_HOME/omarchy/agents/usage/` (default
  `~/.local/state/omarchy/agents/usage/`). Gemini uses `agy.json`. Only the active
  account's top-level limits, plan and available reset credits are shown, never identities.
- Read on file change and every poll. Batch agents with unknown or over-300-second-old
  `limitsFetchedAt` into one Omarchy update at a time. Retry once at 300 seconds, then double
  retry delays up to 900 seconds for stale or unchanged results. Manual refresh respects a 180-second minimum per agent.
  [Paused logins](settings.md#login-renewal) use separate timing and visibility rules:
  the plugin may launch Claude Code or Grok under the same refresh lock, unless disabled in the file.
  The provider apps own credentials and Omarchy collects limits. Outside a pause, suppress stale pace in all modes. Measure age
  from `limitsFetchedAt` using the monitored windows in [ADR 0002](decisions/0002-auto-visibility.md).
  If a refresh fails twice in a row (or once when a window is at 0% or past the staleness limit)
  while the last reading is still fresh, Auto hides its gauges and shows the
  last values and their age on hover; Hover and Overview show the failure immediately. On keeps its gauges.
- Show only reported windows and credits. Model-specific limits are extra lines, not
  weekly pace inputs. Unsupported record versions show an error.
- English only for now (`i18n/en.json`).
- Runs inside the Omarchy shell (Quickshell/QML); no standalone app.

## Experience principles

- Words over numbers; humour is welcome if it stays readable. No exact pace figures on hover.
- Colour means pace, not amount left: red and peach for deficit, green on pace, plain Slacking, mauve for Hoarding and the 5-hour nudge.
- Labels say exactly what they do; provider rows run On, Auto, Quiet, Off from left to right.
- Design details: [build history](research/2026-12-15-build-history/README.md#design-facts-for-the-design-inventory).

## Non-goals

- Spending or rationing quota automatically.
- Historical charts or long-term usage storage.
