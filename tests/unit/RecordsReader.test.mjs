import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function load(file, context = {}) {
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  vm.runInNewContext(file.endsWith('.qml') ? source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm).join('\n') : source, context)
  return context
}

test('watch all records but reload only enabled agents for refresh, including Gemini as agy', () => {
  const Usage = load('Usage.js')
  const providers = [...load('Settings.js').supportedProviders]
  const reader = load('RecordsReader.qml', {
    Usage, paceHistory: {}, Settings: { supportedProviders: providers }, snapshots: {}, model: providers,
    objectAt(i) {
      const provider = providers[i]
      let pending
      return {
        reload() { pending = text },
        // FileView blocks on text(), not on starting the reload.
        text() { reader.readUsage(provider, pending); return pending },
      }
    },
  })
  for (const provider of providers) reader.readUsage(provider, '')
  assert.deepEqual(Object.keys(reader.snapshots), providers)
  let text = '{"limitsFetchedAt":1234,"limitsStale":true,"updatedAt":"bad"}'
  const enabled = ['gemini', 'codex']
  const records = reader.reloadUsage(enabled, '')
  assert.deepEqual(Object.keys(records).sort(), ['agy', 'codex'])
  assert.equal(records.agy.limitsFetchedAt, 1234)
  assert.equal(records.agy.limitsStale, true)
  for (let mask = 0; mask < 2 ** providers.length; mask++) {
    const subset = providers.filter((_, i) => mask & (1 << i))
    const agents = subset.map(Usage.agentId)
    for (const only of ['', ...providers.map(Usage.agentId)]) {
      assert.deepEqual(Object.keys(reader.reloadUsage(subset, only)),
        only ? agents.filter(agent => agent === only) : agents)
    }
  }
  for (text of ['', '{', '{"updatedAt":"bad"}']) {
    reader.readUsage('gemini', '{"limitsFetchedAt":1234}')
    const single = reader.reloadUsage(enabled, 'agy')
    assert.deepEqual(Object.keys(single), ['agy'])
    assert.equal(single.agy.limitsFetchedAt, undefined)
    if (text === '{') assert.equal(single.agy.tooltip, 'Invalid usage record')
  }
})

test('every mode combination keeps Off out of Overview and hidden Auto out of the bar count', () => {
  const Settings = load('Settings.js')
  const Usage = load('Usage.js')
  const widget = load('BarWidget.qml', { Settings, Usage, graceUntil: 0, refreshHistory: {}, Visibility: load('Visibility.js') })
  const ids = Settings.supportedProviders
  for (let mask = 0; mask < 3 ** ids.length; mask++) {
    const mode = id => Math.floor(mask / 3 ** ids.indexOf(id)) % 3
    const providers = ids.filter(id => mode(id) !== 0)
    const autoProviders = ids.filter(id => mode(id) === 1)
    const preferences = Settings.read({ providers, autoProviders })
    const snapshots = widget.overviewSnapshots(preferences, {})
    assert.deepEqual(Object.keys(snapshots), [...providers])
    assert.equal(widget.countShown(snapshots), ids.filter(id => mode(id) === 2).length)
    for (const id of providers) assert.equal(snapshots[id].shownOnBar, mode(id) === 2)
  }
})

test('an unchanged failed refresh keeps Auto visible until a newer reading arrives', () => {
  const Usage = load('Usage.js')
  const now = Date.now()
  const refreshHistory = { codex: { failed: true, fetchedAt: now - 1000 } }
  const widget = load('BarWidget.qml', { Usage, graceUntil: 0, refreshHistory, Visibility: load('Visibility.js') })
  const settings = load('Settings.js').read({ providers: ['codex'], autoProviders: ['codex'] })
  for (const limitsFetchedAt of [now - 1000, now]) {
    const limits = [{ label: 'Weekly', percent: .5, resetsAt: new Date(now + 84 * 3600000).toISOString() }]
    const codex = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits, limitsFetchedAt }, now)
    const snap = widget.pillSnapshot('codex', settings, { codex })
    assert.equal(snap.pillLayout.question, limitsFetchedAt !== now)
    assert.equal(snap.shownOnBar, limitsFetchedAt !== now)
  }
})
