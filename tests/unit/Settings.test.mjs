import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const { defaults, schema } = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url))).barWidget
const Settings = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Settings.js', import.meta.url), 'utf8'), Settings)

test('defaults match every manifest setting and ignore retired switches', () => {
  const expected = ['claude', 'codex', 'gemini', 'grok', 'muse']
  assert.deepEqual(structuredClone(Settings.supportedProviders), expected)
  assert.deepEqual(defaults.providers, expected)
  assert.deepEqual(defaults.autoProviders, expected)
  assert.deepEqual(structuredClone(Settings.read()), defaults)
  assert.deepEqual(structuredClone(Settings.read({ showCountdowns: false, showSession: false, showPace: false, iconPosition: 'left' })), defaults)
  for (const { key, defaultValue } of schema) assert.deepEqual(defaults[key], defaultValue)
})

test('all manifest choices round-trip; invalid values default on read and never save', () => {
  for (const { key, type, options } of schema) {
    if (type === 'multiselect') continue
    const values = options?.map(option => option.value) ?? [true, false]
    for (const value of [...values, 'bad', null, 0, type === 'enum' ? false : 'false']) {
      const valid = values.includes(value)
      assert.equal(Settings.read({ [key]: type === 'enum' && valid ? value.toUpperCase() : value })[key],
        valid ? value : defaults[key])
      const result = Settings.apply(defaults, { key, value })
      assert.deepEqual(structuredClone(result.next), valid ? { ...defaults, [key]: value } : defaults)
      assert.deepEqual(structuredClone(result.writes), valid ? [{ key, value }] : [])
    }
  }
})

const ids = schema.find(field => field.key === 'providers').options.map(option => option.value)

test('provider lists keep first supported occurrence and default Auto to enabled', () => {
  assert.deepEqual(structuredClone(Settings.supportedProviders), ids)
  const providers = ['Grok', 'unknown', 'codex', 'grok']
  assert.deepEqual(structuredClone(Settings.read({ providers })), {
    ...defaults, providers: ['grok', 'codex'], autoProviders: ['grok', 'codex']
  })
  assert.deepEqual(structuredClone(Settings.read({ providers, autoProviders: ids }).autoProviders), ['codex', 'grok'])
  assert.deepEqual(structuredClone(Settings.read({ providers: [] }).autoProviders), [])
})

test('every provider mode transition writes only changed lists in order', () => {
  const modes = ['on', 'auto', 'off']
  for (const id of ids) for (const from of modes) for (const mode of modes) {
    const others = ids.filter(other => other !== id)
    const state = m => ({ ...defaults,
      providers: m === 'off' ? others : [...others, id],
      autoProviders: m === 'auto' ? [...others, id] : others
    })
    const current = state(from)
    const next = state(mode)
    const writes = ['providers', 'autoProviders'].filter(key => current[key].length !== next[key].length)
      .map(key => ({ key, value: next[key] }))
    const result = Settings.apply(current, { key: 'providerMode', value: { id, mode } })
    assert.deepEqual(structuredClone(result), { next, writes })
    assert.deepEqual(current, state(from))
  }
})

test('moving one row respects both edges and never changes Auto membership', () => {
  for (let count = 1; count <= ids.length; count++) {
    const providers = ids.slice(0, count)
    const current = Settings.read({ providers })
    for (const [index, id] of providers.entries()) for (const delta of [-1, 1]) {
      const result = Settings.apply(current, { key: 'moveProvider', value: { id, delta } })
      const expected = providers.slice()
      const valid = !!expected[index + delta]
      if (valid) {
        expected.splice(index, 1)
        expected.splice(index + delta, 0, id)
      }
      assert.deepEqual(structuredClone(result.next.providers), expected)
      assert.deepEqual(structuredClone(result.next.autoProviders), providers)
      assert.deepEqual(structuredClone(result.writes), valid ? [{ key: 'providers', value: expected }] : [])
    }
  }
})

test('detailMode writes only changed numberMode and countdownMode keys and ignores invalid values', () => {
  const modes = ['auto', 'off', 'on']
  for (const num of modes) for (const cd of modes) for (const nextMode of [...modes, 'bad', null, false]) {
    const current = Settings.read({ numberMode: num, countdownMode: cd })
    const result = Settings.apply(current, { key: 'detailMode', value: nextMode })
    if (!modes.includes(nextMode)) {
      assert.deepEqual(structuredClone(result), { next: structuredClone(current), writes: [] })
      continue
    }
    const writes = []
    if (num !== nextMode) writes.push({ key: 'numberMode', value: nextMode })
    if (cd !== nextMode) writes.push({ key: 'countdownMode', value: nextMode })
    assert.deepEqual(structuredClone(result), {
      next: { ...structuredClone(current), numberMode: nextMode, countdownMode: nextMode },
      writes,
    })
  }
})

test('editSettingsCommand opens shell.json under the given home path, preserving spaces', () => {
  assert.deepEqual(
    structuredClone(Settings.editSettingsCommand('/home/example user')),
    ['omarchy-launch-editor', '/home/example user/.config/omarchy/shell.json'],
  )
  assert.deepEqual(
    structuredClone(Settings.editSettingsCommand('/home/dev')),
    ['omarchy-launch-editor', '/home/dev/.config/omarchy/shell.json'],
  )
})
