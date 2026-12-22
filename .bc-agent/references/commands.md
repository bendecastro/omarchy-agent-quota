# Commands

- `node --test Usage.test.mjs` — record adapter and pace checks.
- `node --test Privacy.test.mjs` — privacy check against disposable tracked files.
- `node scripts/check-privacy.mjs` — scan this checkout without printing matched values.
- `scripts/qml-test` — offscreen SettingsPopup keyboard tests on Omarchy.
- `scripts/perf-look [--wait <seconds>] [<commit> [<commit>]]` — work counts and timings of the bar and its
  popups, for the working tree or up to two commits. Exits 3 with counts only when the machine is too busy to time.
- `omarchy plugin validate .` and `omarchy agent look plugin .` — validate and preview on Omarchy.
  See [validation](../conventions/validation.md) for read-only preview precautions.
