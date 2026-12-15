# Ideas

Undecided ideas and observations, one line each, newest at the bottom. An idea that
someone decides to do becomes a numbered work item in `1-drafts/`; delete its line here.

Last reviewed: 2026-12-15 (7 ideas)

- Deploy this repo to the Omarchy plugins dir and retire the owner's older private copy there (ids and files differ; nothing deploys from here yet).
- When the GitHub remote exists, add a repo-specific allow rule to `~/.config/agent-concepts/publish.yaml` (owner pushes that change).
- Before publishing: make the data source portable (the plugin needs the owner's `bc-agent-quota` script and its provider helpers), check asset licences for provider logos, and meet the Omarchy plugin library's requirements.
- Check edge case: with the 5-hour window Off, a severe 5-hour deficit may still show an Auto provider.
- Check edge case: 5-hour window "Bar only" with Pace bars off leaves the window with no content.
- Check edge cases: labels and reset matching depend on the data script's text; missing data versus zero quota; legacy %/h fallback in the Overview.
- When omacom/omarchy#18567 (Claude banked resets in usage records) ships in an Omarchy release, check Claude's reset credits appear on the bar; the PR also lists reset kinds (full, Fable) that the hover card could show.
