# ADR 0004: Name the plugin BC Agent Quota with id bc.agent-quota

Date: 2026-12-15

## Status
Accepted

## Context
The widget started as a private plugin under the owner's personal id prefix in their config, and the owner is considering publishing it in the Omarchy plugin library, where plugin ids are permanent once published. Sources: build history in [docs/research/2026-12-15-build-history](../research/2026-12-15-build-history/README.md).

## Decision
Display name BC Agent Quota, id `bc.agent-quota`, repository `omarchy-agent-quota`. `bc.` is the namespace for the owner's future plugins. This repository starts clean; the private copy stays untouched until a deliberate migration.

Amended 2026-12-18: display name simplified to Agent Quota to match the panel title while keeping id `bc.agent-quota` and repository `omarchy-agent-quota`.

## Alternatives considered
- Keep the personal id prefix: personal, and not a namespace for more plugins.
- An unprefixed name: risks collisions with similar plugins such as "Agent Quota Bar". The library had no `bc.` ids at the time.

## Consequences
Settings are saved under `bc.agent-quota`. Before publishing, the dependency on the external data script, asset licences and the library's requirements need work (see `work/0-ideas.md`).
