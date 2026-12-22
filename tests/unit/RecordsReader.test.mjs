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
    Usage, monitorSession: true, paceHistory: {}, Settings: { supportedProviders: providers }, snapshots: {}, model: providers,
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
  const Visibility = load('Visibility.js')
  const now = Date.now()
  const countShown = snapshots => Object.values(snapshots).filter(snapshot => snapshot.shownOnBar).length
  const ids = Settings.supportedProviders
  for (let mask = 0; mask < 3 ** ids.length; mask++) {
    const mode = id => Math.floor(mask / 3 ** ids.indexOf(id)) % 3
    const providers = ids.filter(id => mode(id) !== 0)
    const autoProviders = ids.filter(id => mode(id) === 1)
    const preferences = Settings.read({ providers, autoProviders })
    const records = Object.fromEntries(providers.map(provider => [provider, Usage.snapshot(provider, null, now)]))
    const snapshots = Visibility.publishAll(preferences, records, { refreshHistory: {}, graceUntil: 0, memory: {}, agentId: Usage.agentId }, now)
    assert.deepEqual(Object.keys(snapshots), [...providers])
    assert.equal(countShown(snapshots), ids.filter(id => mode(id) === 2).length)
    for (const id of providers) assert.equal(snapshots[id].shownOnBar, mode(id) === 2)
  }
})

test('an unchanged failed refresh shows ? on Auto after two failures (or at 0% left) until a newer reading arrives', () => {
  const Usage = load('Usage.js')
  const Visibility = load('Visibility.js')
  const now = Date.now()
  const settings = load('Settings.js').read({ providers: ['codex'], autoProviders: ['codex'] })
  const limits = percent => [{ label: 'Weekly', percent, resetsAt: new Date(now + 84 * 3600000).toISOString() }]
  for (const [failures, percent, expectQuestion] of [[1, .5, false], [2, .5, true], [1, 1, true]]) {
    const refreshHistory = { codex: { failed: true, failures, fetchedAt: now - 1000 } }
    const memory = {}
    for (const limitsFetchedAt of [now - 1000, now]) {
      const codex = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits: limits(percent), limitsFetchedAt }, now)
      const snap = Visibility.publish('codex', codex, settings, { refreshHistory, graceUntil: 0, memory, agentId: Usage.agentId }, now)
      const expected = expectQuestion && limitsFetchedAt !== now
      assert.equal(snap.pillLayout.question, expected, JSON.stringify({ failures, percent, sameFetch: limitsFetchedAt !== now }))
      assert.equal(snap.shownOnBar, expected || (percent === 1))
      if (limitsFetchedAt !== now) {
        assert.equal(snap.failed, true)
        assert.equal(snap.sessionPace, expectQuestion ? null : codex.sessionPace)
        assert.equal(snap.weeklyPace, expectQuestion ? null : codex.weeklyPace)
      }
    }
  }
})

test('a calm fresh reading lets its stale successor stay off the bar until a second failure', () => {
  const Usage = load('Usage.js')
  const Visibility = load('Visibility.js')
  const now = Date.now()
  const refreshHistory = {}
  const memory = {}
  const settings = load('Settings.js').read({ providers: ['codex'], autoProviders: ['codex'] })
  const limits = fiveHourMinutes => [
    { label: '5-hour', percent: 0, resetsAt: new Date(now + fiveHourMinutes * 60000).toISOString() },
    { label: 'Weekly', percent: .5, resetsAt: new Date(now + 84 * 3600000).toISOString() },
  ]
  const read = (fiveHourMinutes, limitsFetchedAt) => Visibility.publish(
    'codex',
    Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits: limits(fiveHourMinutes), limitsFetchedAt }, now),
    settings,
    { refreshHistory, graceUntil: 0, memory, agentId: Usage.agentId },
    now,
  )
  const expired = read(-1, now - 600000)
  assert.equal(expired.stale, true)
  assert.equal(expired.shownOnBar, true)
  refreshHistory.codex = { failed: true, failures: 2, fetchedAt: now - 300000 }
  const failed = read(120, now - 300000)
  assert.equal(failed.failed, true)
  // Failed refresh must not remember the calm reading as fresh.
  delete refreshHistory.codex
  assert.equal(read(-1, now - 600000).shownOnBar, true)
  const calm = read(120, now - 300000)
  assert.equal(calm.shownOnBar, false)
  assert.equal(read(-1, now - 600000).shownOnBar, false)
  refreshHistory.codex = { failed: true, failures: 1, fetchedAt: now - 600000 }
  assert.equal(read(-1, now - 600000).shownOnBar, false)
  refreshHistory.codex = { failed: true, failures: 2, fetchedAt: now - 600000 }
  assert.equal(read(-1, now - 600000).shownOnBar, true)
})

test('failed refresh keeps the hover windows on Auto and leaves On gauges unchanged', () => {
  const Usage = load('Usage.js')
  const Visibility = load('Visibility.js')
  const Card = load('Card.js')
  const Pace = load('Pace.js')
  const now = Date.now()
  const refreshHistory = { codex: { failed: true, fetchedAt: now } }
  const limits = ['5h window', 'Weekly'].map(label => ({ label, percent: .5, resetsAt: new Date(now + 3600000).toISOString() }))
  const codex = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits, limitsFetchedAt: now }, now)
  const settings = load('Settings.js').read({ providers: ['codex'] })
  const snapshot = Visibility.publish('codex', codex, settings, { refreshHistory, graceUntil: 0, memory: {}, agentId: Usage.agentId }, now)
  const view = Card.present(snapshot, { isAuto: true, overview: false, age: '', t: (_, fallback) => fallback, paceLabel: Pace.label })
  assert.equal(view.windows.length, 2)
  assert.equal(snapshot.failed, true)
  assert.equal(snapshot.error, false)
  assert.equal(snapshot.limitsFetchedAt, now)
  const on = Visibility.publish('codex', codex, { ...settings, autoProviders: [] }, { refreshHistory, graceUntil: 0, memory: {}, agentId: Usage.agentId }, now)
  assert.ok(on.failed && !on.error && on.pillLayout.showSessionPace && on.pillLayout.showWeeklyPace)
  assert.equal(on.sessionPace, codex.sessionPace)
  assert.equal(on.weeklyPace, codex.weeklyPace)
})

test('only monitored sessions affect freshness, and expired unmonitored sessions are not displayed', () => {
  const Usage = load('Usage.js')
  const Visibility = load('Visibility.js')
  const now = Date.now()
  const minute = 60000
  const week = { label: 'Weekly', percent: .5, resetsAt: new Date(now + 5040 * minute).toISOString() }
  for (const sessionMode of ['off', 'bar', 'full']) {
    const settings = { sessionMode, autoMode: true }
    const monitored = sessionMode !== 'off'
    const reader = load('RecordsReader.qml', { Usage, snapshots: {}, paceHistory: {}, Date: { now: () => now },
      monitorSession: Visibility.monitorsSession(settings) })
    for (const untilReset of [150, 0, -1]) for (const limitsStale of [true, false]) for (let age = 0; age <= 60; age++) {
      const expired = untilReset <= 0
      const session = { label: '5h window', percent: 1, resetsAt: new Date(now + untilReset * minute).toISOString() }
      reader.readUsage('codex', JSON.stringify({ schemaVersion: 1, ready: true, limits: [session, week],
        limitsFetchedAt: now - age * minute, limitsStale }))
      const snap = reader.snapshots.codex
      const expected = limitsStale || age >= 60 || (monitored && (expired || age >= 30))
      assert.equal(snap.stale, expected, JSON.stringify({ settings, expired, limitsStale, age }))
      assert.equal(Visibility.layout(snap, settings, now).question, expected)
      assert.deepEqual(Array.from(snap.windows, win => win.kind),
        expired && !monitored ? ['weekly'] : ['session', 'weekly'], JSON.stringify({ settings, untilReset }))
    }
  }
})

test('successive reads append to the injected pace history', () => {
  const now = Date.now()
  const paceHistory = {}
  const reader = load('RecordsReader.qml', { Usage: load('Usage.js'), snapshots: {}, paceHistory, monitorSession: true })
  const limits = [{ label: 'Weekly', percent: .5, resetsAt: new Date(now + 3600000).toISOString() }]
  for (const [index, limitsFetchedAt] of [now - 60000, now].entries()) {
    reader.readUsage('codex', JSON.stringify({ schemaVersion: 1, ready: true, limits, limitsFetchedAt }))
    const [series] = Object.values(paceHistory)
    assert.equal(series?.entries.length, index + 1)
    assert.equal(series.entries[index].fetchedAt, limitsFetchedAt)
  }
})

test('Codex primary and secondary sub-day windows keep independent histories and one summary line', () => {
  const Usage = load('Usage.js')
  const Card = load('Card.js')
  const Visibility = load('Visibility.js')
  const Pace = load('Pace.js')
  const now = Date.now()
  const history = {}
  const limits = [2, 5].map(hours => ({ label: `${hours}h window`, percent: .5,
    resetsAt: new Date(now + hours * 1800000).toISOString() }))
  for (const limitsFetchedAt of [now - 60000, now]) {
    const snap = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits, limitsFetchedAt }, now, history)
    snap.failed = true
    snap.pillLayout = Visibility.layout(snap, { autoMode: true }, now)
    const view = Card.present(snap, { isAuto: true, overview: false, age: '1m', t: () => 'Retry', paceLabel: Pace.label })
    assert.equal(view.summaryText, '5-hour: Retry')
  }
  assert.deepEqual(Object.values(history).map(series => series.entries.length), [2, 2])
})

test('a session keeps its burst history when a different-duration sibling moves or disappears', async t => {
  const Usage = load('Usage.js')
  const hour = 3600000
  const now = Date.UTC(2026, 11, 15, 12)
  const [short, long] = [2, 5].map(hours => ({ label: `${hours}h window`, percent: .2,
    resetsAt: new Date(now + hours * hour / 2).toISOString() }))
  const rising = { ...long, percent: .4 }
  for (const [name, limits] of [['removal', [rising]], ['reordering', [rising, short]]]) {
    await t.test(name, () => {
      const history = {}
      const read = (limits, at) => Usage.snapshot('codex', {
        schemaVersion: 1, ready: true, limits, limitsFetchedAt: at,
      }, at, history)
      read([short, long], now)
      const snap = read(limits, now + hour / 2)
      assert.equal(snap.windows.find(win => win.durationMs === 5 * hour).pace.balanceStep, -1)
    })
  }
})

test('either Codex window can drive the gauge without changing the other row', () => {
  const Usage = load('Usage.js')
  const Card = load('Card.js')
  const Visibility = load('Visibility.js')
  const Pace = load('Pace.js')
  const now = Date.now()
  for (const worse of [0, 1]) for (const durations of [[2, 5], [5, 5]]) {
    const limits = durations.map((hours, i) => ({ label: `${hours}h window`, percent: i === worse ? .9 : .5,
      resetsAt: new Date(now + hours * 1800000).toISOString() }))
    const snap = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits, limitsFetchedAt: now }, now)
    snap.pillLayout = Visibility.layout(snap, { autoMode: true, sessionMode: 'full', numberMode: 'auto' }, now)
    assert.equal(snap.sessionPace.balanceStep, -2)
    assert.ok(snap.pillLayout.showSessionPace)
    const view = Card.present(snap, { isAuto: true, overview: false, age: '', t: (_, fallback) => fallback, paceLabel: Pace.label })
    for (const [i, { window, showNumber }] of snap.pillLayout.sessions.entries()) {
      const urgent = window.left === 10
      assert.equal(showNumber, urgent)
      assert.equal(view.windows[i].pace.balanceStep, urgent ? -2 : 0)
    }
  }
})

test('publish holds a visible Auto pill during the 90s post-reset grace until refresh lands or fails', () => {
  const Usage = load('Usage.js')
  const Visibility = load('Visibility.js')
  const baseNow = Date.UTC(2026, 11, 21, 20, 50, 0)
  const fetchedAt = baseNow - 2000
  const resetsAt = baseNow + 21000
  const weekReset = baseNow + 5 * 86400000
  let currentNow = baseNow
  const refreshHistory = {}
  const memory = {}
  const settings = load('Settings.js').read({ providers: ['gemini'], autoProviders: ['gemini'] })
  const publish = reading => Visibility.publish('gemini', reading, settings, { refreshHistory, graceUntil: 0, memory, agentId: Usage.agentId }, currentNow)
  const makeRecord = (sessionReset, fetched, sessionUsed = 0.21, weekUsed = 0.16) =>
    Usage.snapshot('gemini', {
      schemaVersion: 1, ready: true, limitsFetchedAt: fetched,
      limits: [
        { label: 'Session (5-hour)', percent: sessionUsed, resetsAt: new Date(sessionReset).toISOString() },
        { label: 'Weekly (7-day)', percent: weekUsed, resetsAt: new Date(weekReset).toISOString() },
      ],
    }, currentNow)

  // Before reset: fresh reading is shown (nudge) and cached.
  const before = publish(makeRecord(resetsAt, fetchedAt))
  assert.equal(before.pillLayout.question, false)
  assert.equal(before.shownOnBar, true)
  assert.equal(before.pillLayout.showSessionPace, true)
  assert.equal(before.limitsFetchedAt, fetchedAt)

  // 30s after reset: within 90s grace and no failed refresh -> holds the fresh pill, no ?.
  currentNow = resetsAt + 30000
  const held = publish(makeRecord(resetsAt, fetchedAt))
  assert.equal(held.pillLayout.question, false)
  assert.equal(held.shownOnBar, true)
  assert.equal(held.pillLayout.showSessionPace, true)
  assert.equal(held.limitsFetchedAt, fetchedAt)

  // If a post-reset refresh fails (at >= expiredAt), grace ends and ? shows immediately.
  refreshHistory.agy = { at: resetsAt + 35000, failed: true, failures: 1, fetchedAt, delay: 300000 }
  const failed = publish(makeRecord(resetsAt, fetchedAt))
  assert.equal(failed.pillLayout.question, true)
  assert.equal(failed.shownOnBar, true)

  // Clear history and advance past 90s grace -> ? shows.
  delete refreshHistory.agy
  currentNow = resetsAt + 90000
  const timedOut = publish(makeRecord(resetsAt, fetchedAt))
  assert.equal(timedOut.pillLayout.question, true)
  assert.equal(timedOut.shownOnBar, true)

  // Fresh post-reset reading arrives (calm, future reset) -> updates immediately.
  const freshSnap = makeRecord(resetsAt + 5 * 3600000, currentNow, 0, 0.25)
  const recovered = publish(freshSnap)
  assert.equal(recovered.pillLayout.question, false)
  assert.equal(recovered.shownOnBar, false)
})
