import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const ids = ['claude', 'codex', 'gemini', 'grok', 'muse']
const modes = ['auto', 'off', 'on']
const defaults = { providers: ids, providerOrder: ids, autoProviders: ids, quietProviders: [], numberMode: 'auto', countdownMode: 'auto',
  unusedQuota: true, daysOff: [], sessionMode: 'full', renewClaude: true, renewGrok: true, showResetCredits: true, fontSize: 11, horizontalMargin: 7.5 }
const Settings = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Settings.js', import.meta.url), 'utf8'), Settings)

test('new files use the defaults and ignore retired switches', () => {
  const legacy = { showCountdowns: false, showSession: false, showPace: false, iconPosition: 'left' }
  assert.deepEqual(structuredClone(Settings.read(legacy)), defaults)
  assert.deepEqual(structuredClone(Settings.parse(Settings.format(Settings.read())).preferences), defaults)
})

test('all choices round-trip; invalid values default on migration and never save', () => {
  const text = Settings.format(defaults)
  for (const [key, values] of Object.entries({ numberMode: modes, countdownMode: modes,
    sessionMode: ['full', 'bar', 'off'], showResetCredits: [true, false], renewClaude: [true, false], renewGrok: [true, false] })) {
    for (const value of [...values, 'bad', null, 0, typeof values[0] === 'string' ? false : 'false']) {
      const valid = values.includes(value)
      const legacy = typeof value === 'string' ? value.toUpperCase() : value
      assert.equal(Settings.read({ [key]: legacy })[key], valid ? value : defaults[key])
      const result = Settings.change(text, key, value)
      if (!valid) assert.equal(result, text)
      assert.deepEqual(structuredClone(Settings.parse(result).preferences), valid ? { ...defaults, [key]: value } : defaults)
    }
  }
})

test('provider lists keep first supported occurrence and default Auto to enabled', () => {
  assert.deepEqual(structuredClone(Settings.supportedProviders), ids)
  const providers = ['Grok', 'unknown', 'codex', 'grok']
  assert.deepEqual(structuredClone(Settings.read({ providers })), {
    ...defaults, providerOrder: ['grok', 'codex', 'claude', 'gemini', 'muse'], providers: ['grok', 'codex'], autoProviders: ['grok', 'codex']
  })
  assert.deepEqual(structuredClone(Settings.read({ providers, autoProviders: ids }).autoProviders), ['codex', 'grok'])
  assert.deepEqual(structuredClone(Settings.read({ providers: [] }).autoProviders), [])
})

test('editSettingsCommand opens the same settings file under XDG or the default config home', () => {
  for (const [xdg, dir] of [['', '/example user/.config'], ['/my config', '/my config']]) {
    assert.deepEqual(structuredClone(Settings.editSettingsCommand(xdg, '/example user')),
      ['omarchy-launch-editor', dir + '/agent-quota/settings.conf'])
  }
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
    assert.deepEqual(structuredClone(preferences), { providers, providerOrder: [...providers, ...ids.filter(id => !mode(id))], autoProviders, quietProviders: [], sessionMode: 'bar',
      numberMode: 'on', countdownMode: 'off', fontSize: 13, horizontalMargin: 3.5, unusedQuota: true, daysOff: [], showResetCredits: false, renewClaude: true, renewGrok: true })
  }
  const legacy = { id: 'bc.agent-quota', providers: ['grok', 'codex'], showPace: false }
  assert.deepEqual([...Settings.parse(Settings.format(Settings.read(legacy))).preferences.autoProviders], legacy.providers)
})

test('changing any provider edits only its last value, preserving every other byte', () => {
  for (const id of ids) for (const from of ['auto', 'on', 'quiet', 'off']) for (const mode of ['auto', 'on', 'quiet', 'off']) {
    for (const end of ['\n', '\r\n', '']) {
      const before = `# 🌙\r\n${id}=off\n\n unknown!\r\n ${id.toUpperCase()} \t= `
      const after = `  # spare${end}`
      const text = before + from.toUpperCase() + after
      const result = Settings.change(text, 'providerMode', { id, mode })
      assert.equal(result, mode === from ? text : before + mode + after)
      const prefs = Settings.parse(result).preferences
      assert.equal(prefs.providers.includes(id), mode !== 'off')
      assert.equal(prefs.autoProviders.includes(id), mode === 'auto')
      assert.equal(Settings.providerMode(prefs, id), mode)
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
      // An older line for any listed provider, at every place above the one that counts.
      const lines = text.split('\r\n')
      for (const old of listed) for (let at = 0; at <= lines.findIndex(line => line.startsWith(old)); at++) {
        const before = lines.toSpliced(at, 0, `${old}=${old === 'codex' ? 'on' : 'off'} # old`)
        const after = Settings.change(before.join('\r\n'), 'moveProvider', { id, delta })
        assert.deepEqual([...Settings.parse(after).preferences.providers], expected)
        if (!target) assert.equal(after, before.join('\r\n'))
        if (!listed.includes(id) || !listed.includes(target)) continue
        const moved = after.split('\r\n')
        assert.deepEqual(moved.toSorted(), before.toSorted())
        for (const [line, kept] of before.entries()) if (!ids.some(name => kept.startsWith(name))) assert.equal(moved[line], kept)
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

test('choosing a default repairs a bad value and adding a missing provider keeps its neighbours in order', () => {
  assert.equal(Settings.change('grok = quite # fix', 'providerMode', { id: 'grok', mode: 'auto' }), 'grok = auto # fix')
  assert.equal(Settings.change('5-hour-window = ???', 'sessionMode', 'full'), '5-hour-window = full')
  const text = 'gemini=on\n# display\nmargin=4'
  for (const id of ids) {
    const result = Settings.change(text, 'providerMode', { id, mode: 'on' })
    assert.deepEqual([...Settings.parse(result).preferences.providers], ['gemini', 'claude', 'codex', 'grok', 'muse'])
    assert.ok(result.endsWith('# display\nmargin=4'))
  }
})

test('moving a duplicated provider keeps the winning line effective', () => {
  const text = 'claude=auto\ngrok=off # old\n# keep\ngrok=on # current'
  for (const [id, delta] of [['grok', -1], ['claude', 1]]) {
    const result = Settings.change(text, 'moveProvider', { id, delta })
    const prefs = Settings.parse(result).preferences
    assert.deepEqual([...prefs.providers], ['grok', 'claude', 'codex', 'gemini', 'muse'])
    assert.ok(!prefs.autoProviders.includes('grok'))
    assert.deepEqual(result.split('\n').sort(), text.split('\n').sort())
    assert.equal(result.split('\n')[2], '# keep')
  }
})

test('only a valid on or an absent renewal line enables renewal', () => {
  for (const app of ['Claude', 'Grok']) for (const raw of ['', 'of', 'off', 'ON', 'true', '0', '# empty', ...ids]) {
    const { preferences, issue } = Settings.parse(`renew-${app} = ${raw}`)
    assert.equal(preferences['renew' + app], raw === 'ON', raw)
    assert.equal(!!issue, !['ON', 'off'].includes(raw))
  }
})

test('Settings keeps Off slots when changing mode or moving among enabled providers', () => {
  const order = ids.slice().reverse()
  for (let mask = 0; mask < 32; mask++) {
    const text = order.map((id, i) => `${id}=${mask & (1 << i) ? 'on' : 'off'}`).join('\n')
    const shown = order.filter((_, i) => mask & (1 << i))
    for (const id of order) {
      const toggled = Settings.change(text, 'providerMode', { id, mode: shown.includes(id) ? 'off' : 'on' })
      assert.deepEqual(structuredClone(Settings.parse(toggled).preferences.providerOrder), order)
      for (const delta of [-1, 1]) {
        const expected = order.slice()
        const other = shown[shown.indexOf(id) + delta]
        if (shown.includes(id) && other) {
          expected[order.indexOf(id)] = other
          expected[order.indexOf(other)] = id
        }
        const prefs = Settings.parse(Settings.change(text, 'moveProvider', { id, delta })).preferences
        assert.deepEqual(structuredClone(prefs.providerOrder), expected)
        assert.deepEqual([...Settings.parse(Settings.format(prefs)).order], expected)
      }
    }
  }
})

test('file-only pace choices round-trip every valid week and reject entire invalid lines', () => {
  const names = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
  for (let mask = 0; mask < 127; mask++) {
    const daysOff = names.map((_, day) => day).filter(day => mask & (1 << day))
    const days = daysOff.map(day => names[day]).join(', ') || 'none'
    const parsed = Settings.parse(`days-off = ${days}\nunused-quota = OFF`)
    assert.equal(parsed.issue, null)
    const expected = { ...defaults, daysOff, unusedQuota: false }
    assert.deepEqual(structuredClone(parsed.preferences), expected)
    assert.deepEqual(structuredClone(Settings.parse(Settings.format(expected)).preferences), expected)
  }
  assert.deepEqual([...Settings.parse('days-off = SAT sun sat').preferences.daysOff], [6, 0])
  assert.deepEqual([...Settings.parse('days-off = sat, sun,').preferences.daysOff], [6, 0])
  for (const line of ['days-off = ,', 'days-off = sat nope', 'days-off = ' + names.join(' '), 'days-off =', 'unused-quota = no']) {
    const parsed = Settings.parse(line)
    assert.equal(parsed.issue?.text, line)
    assert.deepEqual(structuredClone(parsed.preferences), defaults)
  }
})
