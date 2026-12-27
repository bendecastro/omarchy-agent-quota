# Design

This folder says how this product looks and behaves **now**. Agents and people
read it before adding or changing anything a user sees or operates. The
generic method behind it is `design-framework.md` in the `bc-design` skill.

<!-- Optional: if the project has a page for its screenshot and review conventions, link it here. -->

## Current truth vs decision log

- These pages state current behaviour only: one fact per line, no history.
- Why something is so lives in the project's decision log. Link the decision
  number; do not copy its text.
- A page line becomes true in the same commit as the code that makes it true.
  A decision may be logged earlier, when it is made.

## Where a rule lives

| If two people could... | It belongs in |
|---|---|
| disagree about it (taste, wording, trade-off) | a page here, stating the current choice, whoever made it |
| only differ by mistake (a value, a look, a part) | shared code or a design token |
| break it without noticing, and it can be found by text search | a check in the project's test suites, with a message naming the part and the page line |
| only see it on screen (alignment, matching neighbours) | the screenshot review |

## Before adding or restyling a control

Name the existing part you are reusing for that kind of control. If the
change needs something new (a colour, size, icon, wording or control kind),
pick the closest fit to the existing look, define it once as a token or shared
part, use it only from there, and record it on a page here in the same commit,
marked as the agent's choice the owner may change. Ask the owner only to
contradict a recorded decision, to remove something users rely on,
or any case listed under **Stricter ask-cases**; never for taste calls.

## Stricter ask-cases

<!-- Optional: one line per extra case where this project wants the owner asked. -->

## Pages

- [Theme and tokens](theme.md): which roles come from Omarchy and which are local?
- [Surfaces and controls](controls.md): which shell or plugin part should I reuse?

## Checks
Run `scripts/hover-look` on Omarchy to inspect the hover card without opening the bar.
It prints a fresh `${XDG_CACHE_HOME:-~/.cache}/quota-hover.XXXXXXXX` folder.
Check the bound shortcut stays on one line without clipping (`shortcut.png`), reset credits show
their expiry (`credits.png`), stale data places the blocker above dimmed last-known windows without
a duplicate age line (`stale.png`), and the session nudge appears cleanly (`nudge.png`).
In `nudge.png`, `hoarding.png`, `mild.png`, `severe.png`, `cooked.png`, `weekly-cooked.png`, `weekly-low.png` and `session-cooked-hoarding.png` exactly one window label is emphasised
(the 5-hour row, or Weekly for Hoarding, `weekly-cooked.png` and `weekly-low.png`); in `pinned.png` none is. In `weekly-cooked.png` the 5-hour row is dimmed with `Grounded` and no gauge.

Run `scripts/panel-look [--theme-dir <dir>]` on Omarchy to capture Overview, Settings and the bar-pill contact sheet offscreen.
It prints a fresh `${XDG_CACHE_HOME:-~/.cache}/quota-panel.XXXXXXXX` folder with `overview.png`,
`overview-stale.png`, `overview-weekly-cooked.png`, `overview-setup.png`, `overview-signin.png`, `overview-empty.png`, `overview-focus.png`, `settings.png`, `settings-focus.png`, and `pills.png`.

Check the filled and dim outline drops in `pills.png`, `drain.png`, `drain-offer.png` and `overview-drain.png`; the last row aligns with Banked resets.

Changes touching pace, freshness, visibility or card hierarchy must verify cross-window pairs in `tests/unit/Lifecycle.test.mjs` and inspect the affected offscreen capture matrix (`scripts/hover-look` and `scripts/panel-look`).

Run `node --test tests/unit/Design.test.mjs` (also in the gate's unit stage).
[Design.test.mjs](../../tests/unit/Design.test.mjs) counts these patterns per QML file:

- [shell-controls](controls.md#shell-controls): `QtQuick.Controls` imports.
- [pointer-actions](controls.md#pointer-actions): `MouseArea {` declarations.
- [pace-gauges](controls.md#pace-gauges): inline component names containing `PaceGauge`.
- [quota-colours](theme.md#quota-colours): quoted hex colours.

Each count must match its recorded baseline; unlisted files start at zero.
Lower the count in the test when a hit disappears, removing zero entries; never raise it.
Mark an exception on the same line with `// design-allow <rule>: <reason>`.
These are single-line text searches, not a QML parser or a visual review.

[SettingsLabels.test.mjs](../../tests/unit/SettingsLabels.test.mjs) checks [setting names](controls.md#setting-names): each `manifest.json` setting label and enum option label equals the Settings panel string in `i18n/en.json`.
