import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const Settings = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Settings.js', import.meta.url), 'utf8'), Settings)
const reference = readFileSync(new URL('../../docs/settings.md', import.meta.url), 'utf8')

test('documentation lint: the reference lists every generated settings key', () => {
  for (const [, key] of Settings.format(Settings.read()).matchAll(/^([\w-]+) +=/gm)) {
    assert.ok(reference.includes('`' + key + '`'), `Missing ${key} in docs/settings.md`)
  }
})
