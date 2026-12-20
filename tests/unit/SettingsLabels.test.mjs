import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// The plugin's own Settings panel and Omarchy's generic widget settings (built
// from manifest.json) must name every setting and value the same way, so a
// user never sees "full" in one place and "On" in the other.
const manifest = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8'))
const en = JSON.parse(readFileSync(new URL('../../i18n/en.json', import.meta.url), 'utf8'))
const valueKey = { numberMode: 'mode', countdownMode: 'mode', sessionMode: 'session' }

for (const entry of manifest.barWidget.schema) {
  test(`manifest setting "${entry.key}" uses the Settings panel wording`, () => {
    const label = en[`setting.${entry.key}`] ?? en[`section.${entry.key}`]
    if (label) assert.equal(entry.label, label)
    if (entry.type !== 'enum') return
    for (const option of entry.options) {
      assert.equal(typeof option, 'object', `option ${JSON.stringify(option)} needs { value, label }, or Omarchy shows the raw value`)
      assert.equal(option.label, en[`${valueKey[entry.key]}.${option.value}`], `${entry.key}=${option.value}`)
    }
  })
}

test('the 5-hour window options read Full, Gauge and Off', () => {
  assert.deepEqual(['full', 'bar', 'off'].map(value => en[`session.${value}`]), ['Full', 'Gauge', 'Off'])
})
