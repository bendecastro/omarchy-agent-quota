import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const { defaults, schema } = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url))).barWidget
Object.assign(defaults, { fontSize: 11, horizontalMargin: 7.5 })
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

const modes = ["auto", "off", "on"]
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

test('file keys ignore case, last wins, bad lines fall back locally and report the first', () => {
  const text = '# hi\r\n GROK = ON # yes\r\nunknown = ok\r\nCodex=off\r\ngrok=quite\r\n5-hour-window = Gauge\r\nmargin=0'
  const { preferences, issue } = Settings.parse(text)
  assert.deepEqual([...preferences.providers], ['grok', 'claude', 'gemini', 'muse'])
  assert.deepEqual([...preferences.autoProviders], [...preferences.providers])
  assert.equal(preferences.sessionMode, 'bar')
  assert.equal(preferences.horizontalMargin, 0)
  assert.deepEqual(structuredClone(issue), { line: 3, text: 'unknown = ok' })
  for (const bad of ['__proto__', 'constructor=on', 'grok = quite', 'margin = Infinity', 'font-size=12px', 'banked-resets=true']) {
    assert.equal(Settings.parse(bad).issue.text, bad)
  }
})

test('migration preserves every provider combination, ordering, gauge, sizes and independent details', () => {
  for (let mask = 0; mask < 3 ** ids.length; mask++) {
    const mode = id => Math.floor(mask / 3 ** ids.indexOf(id)) % 3
    const providers = ids.filter(id => mode(id)).reverse()
    const autoProviders = providers.filter(id => mode(id) === 2)
    const legacy = { id: 'bc.agent-quota', providers, autoProviders, showPace: false, sessionMode: 'bar',
      numberMode: 'on', countdownMode: 'off', fontSize: 13, horizontalMargin: 3.5, showResetCredits: false }
    const text = Settings.format(Settings.read(legacy))
    assert.match(text, /5-hour-window = gauge/)
    assert.doesNotMatch(text, /showPace/)
    const { issue, preferences } = Settings.parse(text)
    assert.equal(issue, null)
    assert.deepEqual(structuredClone(preferences), { providers, autoProviders, sessionMode: 'bar',
      numberMode: 'on', countdownMode: 'off', fontSize: 13, horizontalMargin: 3.5, showResetCredits: false })
  }
  const legacy = { id: 'bc.agent-quota', providers: ['grok', 'codex'], showPace: false }
  assert.deepEqual([...Settings.parse(Settings.format(Settings.read(legacy))).preferences.autoProviders], legacy.providers)
})

test('changing any provider edits only its last value, preserving every other byte', () => {
  for (const id of ids) for (const from of ['auto', 'on', 'off']) for (const mode of ['auto', 'on', 'off']) {
    for (const end of ['\n', '\r\n', '']) {
      const before = `# 🌙\r\n${id}=off\n\n unknown!\r\n ${id.toUpperCase()} \t= `
      const after = `  # spare${end}`
      const text = before + from.toUpperCase() + after
      const result = Settings.change(text, 'providerMode', { id, mode })
      assert.equal(result, mode === from ? text : before + mode + after)
      const prefs = Settings.parse(result).preferences
      assert.equal(prefs.providers.includes(id), mode !== 'off')
      assert.equal(prefs.autoProviders.includes(id), mode === 'auto')
    }
  }
})

test('moving swaps enabled lines including comments, even across disabled and omitted rows', () => {
  for (let count = 0; count <= ids.length; count++) {
    const listed = ids.slice(0, count).reverse()
    const order = [...listed, ...ids.slice(count)].filter(id => id !== 'codex' || count < 2)
    const text = listed.map(id => `${id}=${id === 'codex' ? 'off' : 'on'} # ${id}\r\n`).join('# keep\r\n') + 'margin=5'
    for (const [i, id] of order.entries()) for (const delta of [-1, 1]) {
      const target = order[i + delta]
      const result = Settings.change(text, 'moveProvider', { id, delta })
      const expected = order.slice()
      if (target) [expected[i], expected[i + delta]] = [target, id]
      else assert.equal(result, text)
      assert.deepEqual([...Settings.parse(result).preferences.providers], expected)
      if (listed.includes(id) && listed.includes(target)) {
        const row = name => `${name}=on # ${name}`
        assert.equal(result, text.replace(row(id), '@').replace(row(target), row(id)).replace('@', row(target)))
      }
    }
  }
  assert.equal(Settings.change('grok=on\n# note\nmargin=3', 'providerMode', { id: 'claude', mode: 'off' }),
    'grok=on\nclaude = off\n# note\nmargin=3')
})

test('detail choices patch both values, insert missing neighbours and leave unrelated text alone', () => {
  for (const num of [...modes, null]) for (const cd of [...modes, null]) for (const value of [...modes, 'bad', null, false]) {
    const text = (num ? `percentages=${num}\r\n` : '') + (cd ? `countdowns=${cd}\r\n` : '') + '# keep\r\n'
    const result = Settings.change(text, 'detailMode', value)
    if (!modes.includes(value)) assert.equal(result, text)
    else {
      const prefs = Settings.parse(result).preferences
      assert.equal(prefs.numberMode, value)
      assert.equal(prefs.countdownMode, value)
      if (num || cd) assert.ok(result.endsWith('# keep\r\n'))
    }
  }
  assert.equal(Settings.change('5-hour-window = full # ok', 'sessionMode', 'bar'), '5-hour-window = gauge # ok')
})
