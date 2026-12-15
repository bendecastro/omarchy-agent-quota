import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8'))
const rows = readFileSync(new URL('../../docs/settings.md', import.meta.url), 'utf8').split('\n')

for (const { key, label, options } of manifest.barWidget.schema) {
  test(`docs/settings.md lists ${key} and its Settings labels`, () => {
    const row = rows.find(line => line.startsWith(`| ${label} (\`${key}\`) |`))
    assert.ok(row, `Missing ${label} (${key})`)
    for (const option of options ?? []) {
      const pair = `${option.label} (\`${option.value}\`)`
      assert.ok(row.includes(pair), `Missing ${pair} for ${key}`)
    }
  })
}
