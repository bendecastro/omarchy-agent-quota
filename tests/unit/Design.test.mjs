import { test } from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'

const rules = [
  {
    name: 'shell-controls',
    pattern: /^\s*import\s+QtQuick\.Controls\b/g,
    reuse: 'qs.Ui controls (docs/design/controls.md#shell-controls)',
    baseline: {},
  },
  {
    name: 'pointer-actions',
    pattern: /\bMouseArea\s*\{/g,
    reuse: 'qs.Ui Button or ToggleSwitch (docs/design/controls.md#pointer-actions)',
    baseline: { 'BarWidget.qml': 1, 'ProviderItem.qml': 1 },
  },
  {
    name: 'pace-gauges',
    pattern: /\bcomponent\s+\w*PaceGauge\w*\s*:/g,
    reuse: 'PaceGauge.qml (docs/design/controls.md#pace-gauges)',
    baseline: {},
  },
  {
    name: 'text-literals',
    pattern: /(?:\btext:\s*(?:.*[+?:]\s*)?|^\s*[?+:].*?\+\s*)["'][^"'\\]*\p{L}[^"']*["']/gu,
    reuse: 'translated text (docs/design/controls.md#hover-card-and-overview)',
    baseline: {},
  },
  {
    name: 'quota-colours',
    pattern: /["']#[\da-f]{3,8}["']/gi,
    reuse: 'Commons.Color or Usage.js data colours (docs/design/theme.md#quota-colours)',
    baseline: {},
  },
]

const files = globSync('**/*.qml', { cwd: new URL('../../', import.meta.url) })
for (const { name, pattern, reuse, baseline } of rules) {
  test(`QML design: ${name}`, () => {
    const hits = {}
    const exception = new RegExp(`//\\s*design-allow ${name}:\\s*\\S`)
    for (const file of files) {
      const lines = readFileSync(new URL('../../' + file, import.meta.url), 'utf8').split('\n')
      for (const line of lines) {
        if (exception.test(line)) continue
        const matches = line.split('//', 1)[0].match(pattern)
        if (matches) hits[file] = (hits[file] ?? 0) + matches.length
      }
    }
    assert.deepEqual(hits, baseline, `Reuse ${reuse}. Lower the baseline when hits disappear; never raise it.`)
  })
}
