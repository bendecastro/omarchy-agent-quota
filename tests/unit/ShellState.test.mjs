import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function load(name, imports = {}) {
  const context = vm.createContext(imports)
  const source = readFileSync(new URL(`../../${name}.js`, import.meta.url), 'utf8')
  vm.runInContext(source.replace(/^\.(pragma|import).*$/gm, ''), context)
  return context
}

const now = Date.UTC(2026, 0, 1)
const errors = { interruptedError: 'interrupted', fallbackError: 'unfinished' }

function shell() {
  const Refresh = load('Refresh')
  const s = load('ShellState', { SignIn: load('SignIn'), Refresh })
  const calls = []
  function attach(id, lastTick = now) {
    const log = event => calls.push(`${id}:${event}`)
    const w = {
      id, lastTick, graceUntil: 0, ownsRefresh: false,
      preferences: {}, popupTab: 'overview',
      showSignIn(state) { this.state = state; log(state.stage || 'idle') },
      showRefresh(feedback, running) { this.feedback = feedback; log(`refresh ${running}`) },
      becomeHost() { log('host') },
      signInProcessRunning() { return !!this.running },
      startSignInProcess(cmd) { this.running = true; log(`start ${cmd.at(-1)}`) },
      stopSignInProcess() { log('stop'); this.onStop?.() },
      writeSignIn(text) { log(`write ${text}`) },
      runCommand(cmd) { log(cmd.length === 3 ? 'focus' : `open ${cmd.at(-1)}`) },
      signInFinished(provider) { log(`finished ${provider}`) },
      noteTick(time) {
        this.graceUntil = Refresh.wakeUntil(this.lastTick, time, this.graceUntil, s.shared.completed)
        this.lastTick = time
        log('tick')
      },
      readRecords() { log('read'); this.reload?.() },
      schedulePostSignInRefresh(pending) { this.postSignInRefresh = pending; log('restart') },
    }
    s.register(w)
    return w
  }
  return { s, Refresh, calls, attach }
}

test('T1–T2 first attach elects one host; idle peers never inherit last-batch feedback', () => {
  const { s, attach, calls } = shell()
  s.shared.feedback.codex = 'failed'
  const a = attach(0), b = attach(1)
  assert.deepEqual(calls, ['0:idle', '0:host', '1:idle'])
  s.widgets().reverse()
  assert.equal(s.host(), a)
  assert.ok(s.isHost(a) && !s.isHost(b))
  assert.equal(b.state, s.signInState())
})

test('T1–T6 only a departing host hands pending work to its first survivor before promotion', () => {
  for (const count of [0, 1, 2]) for (const deferred of [false, true]) {
    const { s, attach, calls } = shell()
    const a = attach(0)
    const peers = Array.from({ length: count }, (_, i) => attach(i + 1))
    const pending = deferred ? { provider: 'gemini', agent: 'agy', at: now } : null
    a.postSignInRefresh = pending
    calls.length = 0
    s.detach(a, now, errors)
    assert.deepEqual([...s.widgets()], peers)
    assert.equal(s.host(), peers[0] ?? null)
    assert.ok(!s.isHost(a))
    if (!count) {
      assert.deepEqual(calls, [])
      continue
    }
    assert.deepEqual(calls, [...(deferred ? ['1:restart'] : []), '1:host'])
    assert.equal(a.postSignInRefresh, null)
    if (pending) assert.deepEqual(peers[0].postSignInRefresh, pending)
    if (count === 2) {
      calls.length = 0
      s.detach(peers[1], now, errors)
      assert.deepEqual(calls, [])
      assert.equal(s.host(), peers[0])
    }
  }
})

test('T3–T4 batch survives non-owner removal; owner releases once before promotion and retries back off', () => {
  for (const ownerFirst of [true, false]) for (const removeOther of [true, false]) {
    const { s, attach, calls, Refresh } = shell()
    const a = attach(0), b = attach(1)
    const [owner, other] = ownerFirst ? [a, b] : [b, a]
    const missing = owner.beforeRefresh = { codex: {} }
    const shared = s.shared
    const claim = (ms, force = false) => Refresh.claim(shared, missing, now + ms, force)
    const started = claim(0)
    owner.ownsRefresh = true
    calls.length = 0
    const c = attach(2)
    assert.deepEqual(calls, ['2:idle', '2:refresh true'])
    assert.equal(c.feedback.codex, undefined)
    if (removeOther) {
      calls.length = 0
      s.detach(other, now, errors)
      assert.deepEqual(calls, ownerFirst ? [] : ['1:host'])
    }
    assert.equal(shared.running, true)
    assert.equal(claim(1).length, 0)
    calls.length = 0
    s.detach(owner, now, { started })
    const survivors = removeOther ? [c] : [other, c]
    const expected = survivors.map(w => `${w.id}:refresh false`)
    if (ownerFirst || removeOther) expected.push(`${survivors[0].id}:host`)
    assert.deepEqual(calls, expected)
    assert.equal(owner.ownsRefresh, false)
    assert.equal(s.shared, shared)
    assert.equal(c.feedback.codex, 'failed')
    assert.equal(shared.history.codex.failures, 1)
    assert.equal(claim(179999, true).length, 0)
    assert.equal(claim(299999).length, 0)
    const retry = claim(300000)
    assert.ok(retry.includes('codex'))
    Refresh.release(shared, retry, missing, missing, now + 300000)
    assert.equal(shared.history.codex.failures, 2)
    assert.equal(claim(899999).length, 0)
    assert.ok(claim(900000).includes('codex'))
  }
})

test('T1–T9 all clocks advance before the host reads for every bar, even during refresh, suspend and 900s backoff', () => {
  const Usage = load('Usage')
  const text = JSON.stringify({ schemaVersion: 1, ready: true, limitsFetchedAt: now,
    limits: [{ label: 'Weekly (7-day)', percent: .3, resetsAt: new Date(now + 86400000).toISOString() }] })
  for (const mode of ['steady', 'running', 'backoff', 'resume']) {
    const { s, attach, calls, Refresh } = shell()
    const start = now + 3000000
    const a = attach(0, start), b = attach(1, start)
    const records = { codex: { limitsFetchedAt: now } }
    if (mode === 'running') Refresh.claim(s.shared, records, start, false)
    if (mode === 'backoff') s.shared.history.codex = { at: start, failed: true, failures: 3, delay: 900000 }
    a.reload = () => s.shareReadings(a, { codex: Usage.snapshotFromText('codex', text, a.lastTick, {}) })
    const gap = mode === 'resume' ? 150000 : 30000
    const c = attach(2, start)
    for (let elapsed = gap; elapsed < 900000; elapsed += 30000) {
      calls.length = 0
      s.tick(start + elapsed)
      s.readRecords(['codex'], '')
      assert.deepEqual(calls, ['0:tick', '1:tick', '2:tick', '0:read'])
      for (const w of [a, b, c]) {
        assert.equal(w.readings.codex.stale, elapsed >= 600000)
        assert.equal(w.lastTick, start + elapsed)
        assert.equal(w.graceUntil, mode === 'resume' && elapsed < gap + 180000 ? start + gap + 180000 : 0)
      }
      if (mode === 'running' || mode === 'backoff') {
        assert.equal(Refresh.claim(s.shared, records, start + elapsed, false).length, 0)
      }
    }
    s.detach(a, start + 870000, errors)
    s.detach(c, start + 870000, errors)
    calls.length = 0
    s.tick(start + 900000)
    assert.deepEqual(calls, ['1:tick'])
    assert.equal(b.graceUntil, 0)
    if (mode === 'backoff') assert.equal(s.shared.history.codex.failures, 3)
  }
})

const url = 'https://example.invalid/login'
const done = { text: '@@omarchy done ok' }
const failure = { text: '@@omarchy error denied' }
const start = { provider: 'muse', reauth: true }
const retry = { provider: 'claude' }

test('S1–S4 browser follows caller, stdin follows origin, completion follows host', () => {
  const { s, attach, calls } = shell()
  const a = attach(0), b = attach(1), c = attach(2)
  const send = s.dispatchSignIn
  calls.length = 0
  send(c, 'start', { provider: 'codex' })
  assert.deepEqual(calls, ['0:running', '1:running', '2:running', '2:start codex'])
  calls.length = 0
  send(c, 'line', { text: url })
  send(b, 'reopenUrl')
  send(b, 'openPaste')
  assert.ok(a.state.needsPaste)
  send(b, 'submitCode', { code: ' abc ' })
  assert.ok(c.state.checkingCode)
  send(c, 'line', done)
  const all = ['0:running', '1:running', '2:running']
  assert.deepEqual(calls, [...all, '2:focus', `1:open ${url}`, ...all, ...all, '2:write abc\n',
    '0:idle', '1:idle', '2:idle', '0:finished codex'])
})

test('S2 code submission is ignored when the owner process stopped before its exit callback', () => {
  const { a, b, send, calls } = phase(2)
  a.running = false
  send(b, 'submitCode', { code: 'abc' })
  assert.deepEqual(calls, [])
})

test('S2–S7 latest valid launcher wins after exit; replaced callbacks cannot finish or stop its session', () => {
  const { s, attach, calls } = shell()
  const a = attach(0), b = attach(1), c = attach(2)
  const send = s.dispatchSignIn
  send(a, 'start', start)
  calls.length = 0
  send(a, 'start', start)
  send(b, 'start', retry)
  send(c, 'start', { provider: 'gemini' })
  send(b, 'start', { provider: 'unknown' })
  send(b, 'exited', errors)
  send(a, 'line', done)
  const all = ['0:running', '1:running', '2:running']
  assert.deepEqual(calls, [...all, '0:stop', ...all, ...all])
  calls.length = 0
  send(a, 'exited', errors)
  send(a, 'line', done)
  send(a, 'exited', errors)
  send(b, 'cancel')
  assert.deepEqual(calls, ['2:start agy', '0:idle', '1:idle', '2:idle', '2:stop'])
  send(c, 'exited', errors)
  calls.length = 0
  send(b, 'start', retry)
  assert.deepEqual(calls, [...all, '1:start claude'])
})

test('S2/S9 last unplug revokes before TERM; first reattach sees interruption until dismissal or retry', () => {
  for (const dismiss of ['start', 'cancel']) {
    const { s, attach, calls } = shell()
    const a = attach(0)
    const send = s.dispatchSignIn
    send(a, 'start', start)
    send(a, 'line', { text: url })
    a.onStop = () => { send(a, 'line', done); send(a, 'exited', errors) }
    calls.length = 0
    s.detach(a, now, errors)
    assert.deepEqual(calls, ['0:stop'])
    const b = attach(1)
    assert.deepEqual(calls, ['0:stop', '1:error', '1:host'])
    assert.equal(b.state.provider, 'muse')
    assert.equal(b.state.reauth, true)
    calls.length = 0
    send(a, 'reopenUrl')
    send(a, 'start', retry)
    send(b, 'start', { provider: 'unknown' })
    send(b, 'clearError')
    send(b, 'clearError')
    assert.equal(b.state.error, 'interrupted')
    send(b, dismiss, retry)
    if (dismiss === 'cancel') send(b, 'start', retry)
    assert.deepEqual(calls, [...(dismiss === 'cancel' ? ['1:idle'] : []), '1:running', '1:start claude'])
    send(b, 'exited', errors)
    assert.equal(b.state.error, 'unfinished')
    send(b, 'clearError')
    assert.equal(b.state.stage, '')
  }
})

test('S5–S7 detach order: release, restart, revoke, resolve live or missing launcher, promote', () => {
  for (const target of ['other', 'same', 'gone', 'cancel']) for (const unplug of [true, false]) {
    const { s, attach, calls, Refresh } = shell()
    const a = attach(0), b = attach(1), c = attach(2)
    const send = s.dispatchSignIn
    send(a, 'start', start)
    send(target === 'same' ? a : c, 'start', retry)
    if (target === 'cancel') send(b, 'cancel')
    if (target === 'gone') s.detach(c, now, errors)
    const pending = { provider: 'muse', agent: 'muse', at: now }
    a.postSignInRefresh = pending
    a.beforeRefresh = { codex: {} }
    const started = Refresh.claim(s.shared, a.beforeRefresh, now, false)
    a.ownsRefresh = true
    a.onStop = () => send(a, 'exited', errors)
    const expected = []
    calls.length = 0
    if (unplug) {
      s.detach(a, now, { ...errors, started })
      expected.push('1:refresh false')
      if (target !== 'gone') expected.push('2:refresh false')
      expected.push('1:restart', '0:stop')
      assert.equal(b.postSignInRefresh, pending)
    } else send(a, 'exited', errors)
    const lost = target === 'gone' || (target === 'same' && unplug)
    if (lost || target === 'cancel') {
      for (const w of s.widgets()) expected.push(`${w.id}:${lost ? 'error' : 'idle'}`)
    } else expected.push(`${target === 'same' ? 0 : 2}:start claude`)
    if (unplug) expected.push('1:host')
    send(b, 'clearError')
    assert.deepEqual(calls, expected, `${target} unplug=${unplug}`)
    assert.equal(b.state.error, lost ? 'interrupted' : '')
    assert.equal(b.state.provider, target === 'cancel' ? '' : 'claude')
    if (unplug && target === 'other') {
      calls.length = 0
      send(a, 'line', done)
      send(a, 'exited', errors)
      send(c, 'line', done)
      assert.deepEqual(calls, ['1:idle', '2:idle', '1:finished claude'])
    }
  }
})
// Each column starts afresh. Probe the resulting ownership through the next
// exit and launch, including idle/error states whose old process is still up.
const rows = [
  // stage, owner unplug, exit, cancel, clear, peer start
  ['',        null, null, 1, 1, 2], // S1
  ['running', 9,    8,    5, 2, 6], // S2
  ['error',   8,    8,    5, 4, 6], // S3
  ['',        1,    1,    5, 4, 6], // S4
  ['',        1,    1,    5, 5, 6], // S5
  ['running', 2,    2,    5, 6, 6], // S6
  ['running', 9,    2,    5, 7, 6], // S7
  ['error',   null, null, 1, 1, 2], // S8
  ['error',   null, null, 1, 9, 2], // S9
]

function phase(row) {
  const { s, attach, calls } = shell()
  const a = attach(0), b = attach(1)
  const send = s.dispatchSignIn
  if (row !== 1) {
    send(a, 'start', start)
    send(a, 'line', { text: url })
    if (row === 3) send(a, 'line', failure)
    if (row === 4) send(a, 'line', done)
    if (row === 5) send(b, 'cancel')
    if (row === 6 || row === 7) send(row === 6 ? b : a, 'start', retry)
    if (row === 8) send(a, 'exited', errors)
    if (row === 9) s.detach(a, now, errors)
  }
  calls.length = 0
  const c = attach(2)
  assert.deepEqual(calls, [`2:${rows[row - 1][0] || 'idle'}`])
  assert.equal(c.state, b.state)
  calls.length = 0
  return { s, a, b, c, send, calls }
}

for (const [index, [, unplug, exit, cancel, clear, replace]] of rows.entries()) {
  const row = index + 1
  test(`S${row} ownership and visible state across every action`, () => {
    const actions = { cancel, clearError: clear, start: replace, exited: exit, detach: unplug,
      line: row === 2 ? 3 : row, bystander: row, input: row }
    for (const [kind, next] of Object.entries(actions)) {
      if (!next) continue
      const { s, a, b, c, send, calls } = phase(row)
      for (const nonOwner of exit ? [b, c] : [a, b, c]) {
        send(nonOwner, 'line', done)
        send(nonOwner, 'exited', errors)
      }
      assert.deepEqual(calls, [])
      const expected = []
      if (kind === 'detach') {
        s.detach(a, now, errors)
        expected.push('0:stop')
        if (row === 6) expected.push('1:start claude')
        expected.push('1:host')
      } else if (kind === 'bystander') {
        s.detach(c, now, errors)
      } else if (kind === 'input') {
        send(b, 'reopenUrl')
        send(b, 'openPaste')
        send(b, 'submitCode', { code: 'x' })
        if ([2, 3, 8, 9].includes(row)) expected.push(`1:open ${url}`)
        if (row === 2) expected.push('0:write x\n')
      } else if (kind === 'line') {
        send(a, kind, failure)
      } else if (kind === 'exited') {
        send(a, kind, errors)
        if (row === 6 || row === 7) expected.push(`${row === 6 ? 1 : 0}:start claude`)
      } else {
        send(b, kind, retry)
        if (kind === 'start' && !exit) expected.push('1:start claude')
        if (kind !== 'clearError' && row >= 2 && row <= 4) expected.push('0:stop')
      }
      const effects = () => calls.filter(call => !/:(idle|running|error)$/.test(call))
      assert.deepEqual(effects(), expected, kind)
      assert.equal(b.state.stage, rows[next - 1][0], kind)
      for (const w of s.widgets()) assert.equal(w.state, s.signInState())
      if (next === 9) assert.equal(b.state.error, 'interrupted')
      if (next === 8) assert.equal(b.state.error, row === 3 ? 'denied' : 'unfinished')
      calls.length = 0
      if (next >= 2 && next <= 7) {
        const owner = next === 2 && (kind === 'start' || row === 6) ? b : a
        send(owner, 'exited', errors)
        assert.deepEqual(effects(), next === 6 ? ['1:start claude'] : next === 7 ? ['0:start claude'] : [])
        assert.equal(b.state.stage, next === 2 || next === 3 ? 'error' : next >= 6 ? 'running' : '')
      } else {
        if (next === 8 || next === 9) {
          send(b, 'clearError')
          assert.equal(b.state.stage, next === 8 ? '' : 'error', kind)
          if (next === 9) assert.equal(b.state.error, 'interrupted', kind)
        }
        send(b, 'start', retry)
        assert.deepEqual(effects(), ['1:start claude'])
      }
    }
  })
}

test('T7–T8 grace survives promotion; a new peer gets unchanged session and reset thresholds from the new host', () => {
  const { s, attach } = shell()
  const Usage = load('Usage'), Visibility = load('Visibility')
  const a = attach(0), b = attach(1)
  const resume = now + 1740000
  s.tick(resume)
  const c = attach(2, resume)
  s.detach(a, resume, errors)
  assert.equal(b.graceUntil, resume + 180000)
  assert.equal(c.graceUntil, 0)
  function record(label, at) {
    return JSON.stringify({ schemaVersion: 1, ready: true, limitsFetchedAt: now,
      limits: [{ label, percent: .3, resetsAt: new Date(at).toISOString() }] })
  }
  const session = record('Session (5-hour)', now + 7200000)
  const weekly = record('Weekly (7-day)', now + 1800000)
  b.reload = () => s.shareReadings(b, {
    codex: Usage.snapshotFromText('codex', session, b.lastTick, {}),
    claude: Usage.snapshotFromText('claude', weekly, b.lastTick, {}),
  })
  s.tick(resume + 30000)
  s.readRecords(['codex', 'claude'], '')
  assert.equal(c.readings.codex.stale, false)
  const fresh = c.readings.claude
  assert.equal(fresh.windows[0].resetsInMs, 30000)
  s.tick(resume + 60000)
  s.readRecords(['codex', 'claude'], '')
  assert.equal(c.readings.codex.stale, true)
  assert.equal(c.readings.claude.expiredAt, now + 1800000)
  assert.ok(Visibility.holdResetGrace(c.readings.claude, fresh, {}, c.lastTick))
})

test('S2 unplugging the host leaves a peer sign-in running on its origin', () => {
  const { s, attach, calls } = shell()
  const a = attach(0), b = attach(1), c = attach(2)
  s.dispatchSignIn(c, 'start', start)
  calls.length = 0
  s.detach(a, now, errors)
  s.dispatchSignIn(c, 'line', { text: url })
  s.dispatchSignIn(b, 'submitCode', { code: 'abc' })
  s.dispatchSignIn(c, 'line', done)
  assert.deepEqual(calls, ['1:host', '1:running', '2:running', `2:open ${url}`,
    '1:running', '2:running', '2:write abc\n', '1:idle', '2:idle', '1:finished muse'])
})

// One set of readings for all bars. The functions and handlers of BarWidget.qml and RecordsReader.qml
// run here as they are; only files, processes, timers and the clock are stand-ins.
const qml = file => readFileSync(new URL(`../../${file}.qml`, import.meta.url), 'utf8')
const barSource = qml('BarWidget'), readerSource = qml('RecordsReader')
const everyProvider = ['claude', 'codex', 'gemini', 'grok', 'muse']
const [, publishBody] = barSource.match(/^  readonly property var providerSnapshots: (\{[^]*?^  \})/m)
const [, publishedHandler] = barSource.match(/^  onProviderSnapshotsChanged: (.*)/m)
const [, sessionHandler] = readerSource.match(/^  onPaceKeyChanged: (.*)/m)

function handler(id, name) {
  const [, body] = barSource.match(new RegExp(`\\n    id: ${id}\\n[^]*?\\n    ${name}: (\\{\\n[^]*?\\n    \\}|.*)`))
  return body
}

// QML looks names up in the object first, which is what `with` does.
function compile(source, bodies) {
  const functions = source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm)
  const names = functions.map(text => text.match(/function (\w+)/)[1])
  const handlers = Object.entries(bodies).map(([name, { on = '{}', body }]) => `${name}() { with (${on}) { ${body} } }`)
  return new Function('scope', `with (scope) { ${functions.join('\n')}\nreturn { ${[...names, ...handlers].join(',\n')} } }`)
}
const barCode = compile(barSource, {
  poll: { body: handler('pollTimer', 'onTriggered') },
  resetWake: { body: handler('resetWakeTimer', 'onTriggered') },
  signInFollowUp: { body: handler('postSignInRefreshTimer', 'onTriggered') },
  refreshStopped: { on: 'refreshProcess', body: handler('refreshProcess', 'onRunningChanged') },
  saveFailed: { on: 'settingsFile', body: handler('settingsFile', 'onSaveFailed') },
  snapshotsChanged: { on: 'reader', body: handler('reader', 'onSnapshotsChanged') },
  published: { body: publishBody },
  publishedChanged: { body: publishedHandler },
})
const readerCode = compile(readerSource, { sessionChanged: { body: sessionHandler } })

// Like load(), but quick enough for over a thousand runs: a vm context makes every name lookup slow.
function library(name, ...imports) {
  const source = readFileSync(new URL(`../../${name}.js`, import.meta.url), 'utf8').replace(/^\.(pragma|import).*$/gm, '')
  const names = [...source.matchAll(/^(?:var|function) (\w+)/gm)].map(match => match[1])
  return new Function(...imports, `${source}\nreturn { ${names.map(id => `get ${id}() { return ${id} }`)} }`)
}
// These keep no state and take the time as an argument, so every run can share them.
const [Usage, Visibility, Settings, Refresh, SignIn] = ['Usage', 'Visibility', 'Settings', 'Refresh', 'SignIn'].map(name => library(name)())
const createShellState = library('ShellState', 'SignIn', 'Refresh')

function monitors(count, enabled = ['claude', 'codex', 'gemini'], readOnly = false, config) {
  const clock = { now }
  const s = createShellState(SignIn, Refresh)
  const parsed = [], started = [], bars = [], disk = { config }, later = []
  const CountedUsage = { ...Usage, snapshotFromText(provider, ...rest) {
    parsed.push(provider)
    return Usage.snapshotFromText(provider, ...rest)
  } }
  class FixedDate extends Date { static now() { return clock.now } }

  function write(fetchedAt, providers = everyProvider, session = now + 7200000) {
    for (const provider of providers) {
      disk[provider] = JSON.stringify({ schemaVersion: 1, ready: true, limitsFetchedAt: fetchedAt, limits: [
        { label: 'Session (5-hour)', percent: .3, resetsAt: new Date(session).toISOString() },
        { label: 'Weekly (7-day)', percent: .3, resetsAt: new Date(now + 86400000).toISOString() }] })
    }
  }

  function createReader(bar) {
    let snapshots = {}, preferences = Settings.read()
    const files = everyProvider.map(provider => ({ reload() {}, text() { if (provider in disk) reader.readUsage(provider, disk[provider]) } }))
    const reader = {
      Settings, Usage: CountedUsage, Date: FixedDate, paceHistory: s.paceHistory, collectedSnapshots: null, active: false,
      get count() { return this.active ? files.length : 0 },
      objectAt(index) { return this.active ? files[index] : null },
      get snapshots() { return snapshots },
      set snapshots(next) { snapshots = next; bar.snapshotsChanged() },
      get preferences() { return preferences },
      set preferences(next) {
        const changed = Visibility.monitorsSession(preferences) !== Visibility.monitorsSession(next)
          || preferences.unusedQuota !== next.unusedQuota || String(preferences.daysOff) !== String(next.daysOff)
        preferences = next
        if (changed) this.sessionChanged()
      },
    }
    return Object.assign(reader, readerCode(reader))
  }

  function add(beforeRegister = () => {}) {
    const timer = () => ({ running: false, start() { this.running = true }, restart() { this.running = true }, stop() { this.running = false } })
    let preferences = s.preferences || Settings.read({ providers: [] }), readings = s.readings, running = false
    const bar = {
      Refresh, Settings, Visibility, Usage: CountedUsage, ShellState: s, Date: FixedDate,
      settings: { providers: enabled, autoProviders: [] }, publications: 0, wentBlank: false,
      lastTick: clock.now, graceUntil: 0, refreshHistory: s.shared.history, beforeRefresh: {}, startedUpdate: [], ownsRefresh: false,
      refreshFeedback: {}, refreshing: false, postSignInRefresh: null, popupTab: 'overview',
      FileViewError: { FileNotFound: 'missing', Success: 'ok' },
      settingsPath: 'settings.conf', Qt: { callLater: fn => later.push(fn) },
      settingsFile: {
        unsaved: false,
        get readError() { return disk.config === undefined ? 'missing' : disk.config === null ? 'denied' : 'ok' },
        reload() {}, text() { return disk.config === null ? 'font-size=12' : disk.config || '' },
        setText(text) { if (readOnly) bar.saveFailed(); else disk.config = text },
      },
      pollTimer: timer(), resetWakeTimer: timer(), feedbackTimer: timer(), postSignInRefreshTimer: timer(),
      refreshProcess: {
        command: [],
        get running() { return running },
        set running(next) {
          running = next
          if (next) started.push([bar, this.command.slice(2).join()])
          else bar.refreshStopped()
        },
      },
      get preferences() { return preferences },
      set preferences(next) { preferences = next; this.reader.preferences = next; this.publishedChanged() },
      get readings() { return readings },
      set readings(next) {
        readings = next
        this.publications++
        if (this.shown().includes('setup')) this.wentBlank = true
        this.publishedChanged()
      },
      shown() { return Object.values(this.published()).map(reading => reading.setup ? 'setup' : `${reading.provider} ${reading.limitsFetchedAt}`) },
    }
    bar.root = bar
    Object.assign(bar, barCode(bar))
    bar.reader = createReader(bar)
    const atOnce = bar.shown()
    beforeRegister()
    s.register(bar)
    bars.push(bar)
    endTurn()
    return { bar, atOnce }
  }

  function remove(bar) {
    bars.splice(bars.indexOf(bar), 1)
    s.detach(bar, clock.now, { started: bar.startedUpdate, interruptedError: 'interrupted' })
    endTurn()
  }

  function endTurn() {
    while (later.length) later.shift()()
  }

  // The reader's file watch delivers a changed record.
  function changeRecord(provider) {
    for (const bar of bars) if (bar.reader.active) bar.reader.readUsage(provider, disk[provider])
  }

  write(now - 360000)
  while (bars.length < count) add()
  bars[0].wentBlank = false // the first bar has nothing to show before its first read
  return { s, clock, parsed, started, bars, disk, write, add, remove, changeRecord,
    get enabled() { return [...bars[0].preferences.providers] },
    get owner() { return bars.find(bar => bar.ownsRefresh) } }
}

// Runs one event after every record got a newer time, so a bar shows which records were parsed for it.
function during(m, act) {
  const before = { ...m.s.readings }
  m.clock.now += 1000
  const fetchedAt = JSON.parse(m.disk.claude).limitsFetchedAt + 1000
  m.write(fetchedAt)
  m.parsed.length = m.started.length = 0
  for (const bar of m.bars) bar.publications = 0
  act()
  const read = new Set(m.parsed)
  assert.equal(m.parsed.length, read.size, `parsed twice: ${m.parsed}`)
  for (const bar of m.bars) {
    assert.equal(bar.readings, m.s.readings)
    assert.ok(!bar.wentBlank, 'a bar went blank')
    assert.equal(bar.reader.active, bar === m.s.host(), 'only the host may read')
    assert.equal(bar.pollTimer.running, bar === m.s.host())
    assert.equal(bar.refreshing, m.s.shared.running && Object.keys(m.s.shared.feedback).length > 0)
    assert.deepEqual(bar.shown(), m.enabled.map(provider => `${provider} ${bar.readings[provider].limitsFetchedAt}`))
  }
  if (m.bars.length) for (const provider of everyProvider) {
    if (read.has(provider)) assert.equal(m.s.readings[provider].limitsFetchedAt, fetchedAt, `${provider} is not the parsed reading`)
    else assert.equal(m.s.readings[provider], before[provider], `${provider} changed without a read`)
  }
  assert.equal(m.bars.filter(bar => bar.ownsRefresh).length, m.s.shared.running ? 1 : 0)
  return [...read].sort()
}

// The columns of the state model in work item 032; "one bar" splits where a refresh changes the cell.
const columns = {
  'one bar': [1], 'one bar refreshing': [1, 0], 'no refresh': [3], 'a peer refreshes': [3, 1],
  'the last peer refreshes': [3, 2], 'the host refreshes': [3, 0],
}
function column(name) {
  const [count, owner] = columns[name]
  const m = monitors(count)
  if (owner !== undefined) m.bars[owner].refreshUsage(true, 'codex')
  return m
}
const idle = m => !m.s.shared.running

// Each row: whether its event can happen, what it does, and which records it parses once.
const events = {
  '30 s poll': { parses: m => m.enabled, act(m) { m.bars[0].poll() } },
  'a record changes on disk': { parses: () => ['claude'], act(m) { m.changeRecord('claude') } },
  'a disabled provider\'s record changes': { parses: () => ['muse'], act(m) { m.changeRecord('muse') } },
  'quota-reset wake': { possible: idle, parses: m => m.enabled, act(m) { m.bars[0].resetWake() } },
  'refresh of one provider from the host': { parses: () => ['gemini'], act(m) { m.bars[0].refreshUsage(true, 'agy') } },
  'refresh of one provider from a peer': { possible: m => m.bars.length > 1, parses: () => ['gemini'],
    act(m) { m.bars.at(-1).refreshUsage(true, 'agy') } },
  'manual refresh from the host': { parses: m => m.enabled, act(m) { m.bars[0].refreshUsage(true, '') } },
  'manual refresh from a peer': { possible: m => m.bars.length > 1, parses: m => m.enabled, act(m) { m.bars.at(-1).refreshUsage(true, '') } },
  'the refresh process ends': { possible: m => !!m.owner, parses: m => m.enabled, act(m) { m.owner.refreshProcess.running = false } },
  'a bar is added': { parses: () => [], act(m) { m.add() } },
  'a peer is removed': { possible: m => m.bars.length > 1, parses: () => [], act(m) { m.remove(m.bars.at(-1)) } },
  'the host is removed': { parses: m => m.bars.length > 1 ? everyProvider : [], act(m) { m.remove(m.bars[0]) } },
  'a provider is enabled or disabled': { parses: () => [], act(m) {
    m.s.host().syncSettings('providerMode', { id: 'grok', mode: m.enabled.includes('grok') ? 'off' : 'on' }) } },
  'the session-window setting changes': { parses: () => everyProvider, act(m) {
    m.s.host().syncSettings('sessionMode', m.bars[0].preferences.sessionMode === 'off' ? 'full' : 'off') } },
  'sign-in finishes': { parses: () => ['codex'], act(m) { m.s.host().signInFinished('codex') } },
}

for (const [name, event] of Object.entries(events)) {
  test(`shared readings: ${name}, in every column and after every other event`, () => {
    for (const start of Object.keys(columns)) for (const first of [null, ...Object.values(events)]) {
      const m = column(start)
      if (first) {
        if (first.possible && !first.possible(m)) continue
        during(m, () => first.act(m))
        if (!m.bars.length) continue
      }
      if (event.possible && !event.possible(m)) continue
      const expected = [...event.parses(m)].sort()
      const running = m.s.shared.running
      const bars = [...m.bars]
      assert.deepEqual(during(m, () => event.act(m)), expected, start)
      for (const bar of m.bars) if (bars.includes(bar)) assert.equal(bar.publications, expected.length ? 1 : 0, start)
      assert.ok(m.started.length <= (running ? 0 : 1), `${start}: a second fetch started`)
    }
  })
}

test('shared readings: the asking bar owns the only fetch, and every bar shows the feedback', () => {
  const asks = {
    poll: [m => m.bars[0], bar => bar.poll()],
    wake: [m => m.bars[0], bar => bar.resetWake()],
    'one provider': [m => m.bars.at(-1), bar => bar.refreshUsage(true, 'agy'), ['agy']],
    'one provider from the host': [m => m.bars[0], bar => bar.refreshUsage(true, 'agy'), ['agy']],
    'all from the host': [m => m.bars[0], bar => bar.refreshUsage(true, ''), ['claude', 'codex', 'agy']],
    'all from a peer': [m => m.bars.at(-1), bar => bar.refreshUsage(true, ''), ['claude', 'codex', 'agy']],
  }
  for (const start of Object.keys(columns)) for (const [name, [asker, ask, forced]] of Object.entries(asks)) {
    const m = column(start)
    const running = m.s.shared.running
    if (running && name === 'wake') continue
    const bar = asker(m), owner = m.owner
    during(m, () => ask(bar))
    const agents = forced || ['claude', 'codex', 'agy']
    assert.deepEqual(m.started, running ? [] : [[bar, agents.join()]], `${start}, ${name}`)
    assert.equal(m.owner, running ? owner : bar)
    const feedback = running ? { codex: 'running' } : {}
    for (const agent of forced || []) feedback[agent] ??= running ? 'busy' : 'running'
    for (const each of m.bars) assert.deepEqual({ ...each.refreshFeedback }, feedback, `${start}, ${name}`)
  }
})

test('shared readings: the record change and the end of the refresh give one result in either order', () => {
  for (const start of Object.keys(columns).filter(name => columns[name].length > 1)) for (const changeFirst of [true, false]) {
    const m = column(start)
    m.clock.now += 1000
    m.write(m.clock.now, ['codex'])
    const steps = [() => m.changeRecord('codex'), () => { m.owner.refreshProcess.running = false }]
    for (const step of changeFirst ? steps : steps.reverse()) {
      step()
      for (const bar of m.bars) assert.ok(bar.shown().includes(`codex ${m.clock.now}`), start)
    }
    assert.equal(m.s.shared.running, false)
    assert.equal(m.owner, undefined)
    assert.equal(m.s.shared.history.codex.failed, false)
    for (const bar of m.bars) assert.equal(bar.refreshFeedback.codex, 'updated')
  }
})

test('shared readings: an added bar shows them before it registers, with the running feedback', () => {
  for (const start of Object.keys(columns)) {
    const m = column(start)
    const { bar, atOnce } = m.add()
    assert.deepEqual(atOnce, m.enabled.map(provider => `${provider} ${m.s.readings[provider].limitsFetchedAt}`))
    assert.equal(bar.refreshFeedback.codex, m.s.shared.running ? 'running' : undefined)
  }
})

test('shared readings: a leaving bar releases only its own refresh, and an owning peer finishes through the next host', () => {
  for (const start of Object.keys(columns)) for (const index of [0, 1, 2]) {
    const m = column(start)
    const bar = m.bars[index], owner = m.owner
    if (!bar) continue
    m.remove(bar)
    assert.equal(m.s.shared.running, !!owner && owner !== bar, start)
    assert.equal(m.s.shared.history.codex?.failures, owner === bar && owner ? 1 : undefined)
    if (!m.s.shared.running) continue
    m.write(m.clock.now, ['codex'])
    owner.refreshProcess.running = false
    assert.equal(m.s.shared.running, false)
    for (const each of m.bars) {
      assert.equal(each.refreshFeedback.codex, 'updated')
      assert.ok(each.shown().includes(`codex ${m.clock.now}`))
    }
  }
})

test('shared readings: a bar created before a read and registered after it shows the new readings', () => {
  const m = column('no refresh')
  m.write(now - 350000)
  const { bar } = m.add(() => m.bars[0].poll())
  assert.equal(bar.readings, m.s.readings)
  assert.ok(bar.shown().includes(`claude ${now - 350000}`))
})

test('shared readings: a record the next host cannot read yet keeps its last reading', () => {
  const m = column('no refresh')
  const { claude } = m.s.readings
  delete m.disk.claude
  m.remove(m.bars[0])
  for (const bar of m.bars) {
    assert.equal(bar.readings.claude, claude)
    assert.ok(!bar.wentBlank)
  }
})

test('shared readings: a late read by a departed host reaches no bar', () => {
  const m = column('no refresh')
  const [host] = m.bars
  m.remove(host)
  const { readings } = m.s
  host.reader.readUsage('claude', '')
  assert.equal(m.s.readings, readings)
  for (const bar of m.bars) assert.equal(bar.readings, readings)
})

test('shared readings: with no bar left nothing is read; the next one reads every record', () => {
  for (const start of ['one bar', 'one bar refreshing']) {
    const m = column(start)
    during(m, () => m.remove(m.bars[0]))
    m.parsed.length = 0
    m.write(now - 350000)
    m.changeRecord('claude')
    assert.deepEqual(m.parsed, [])
    const { bar } = m.add()
    assert.deepEqual(m.parsed.sort(), everyProvider)
    assert.ok(m.s.isHost(bar) && bar.pollTimer.running && !bar.wentBlank)
    assert.deepEqual(bar.shown(), ['claude', 'codex', 'gemini'].map(provider => `${provider} ${now - 350000}`))
  }
})

test('shared readings: only the host schedules the quota-reset wake, and the next host takes it over', () => {
  for (const start of Object.keys(columns)) {
    const m = column(start)
    m.write(now - 60000, everyProvider, now - 1000) // the 5-hour window reset a second ago
    m.bars[0].poll()
    const scheduled = () => m.bars.map(bar => bar.resetWakeTimer.running)
    const onlyHost = () => m.bars.map((_, index) => index === 0)
    assert.deepEqual(scheduled(), m.s.shared.running ? m.bars.map(() => false) : onlyHost(), start)
    if (m.owner) m.owner.refreshProcess.running = false
    assert.deepEqual(scheduled(), onlyHost(), start)
    if (m.bars.length === 1) continue
    m.remove(m.bars[0])
    assert.deepEqual(scheduled(), onlyHost(), start)
  }
})

test('shared readings: a provider switched on shows its current reading, one switched off goes', () => {
  for (const start of Object.keys(columns)) {
    const m = column(start)
    m.write(now - 200000, ['muse'])
    m.changeRecord('muse')
    during(m, () => m.s.host().syncSettings('providerMode', { id: 'muse', mode: 'on' }))
    for (const bar of m.bars) assert.ok(bar.shown().includes(`muse ${now - 200000}`), start)
    during(m, () => m.s.host().syncSettings('providerMode', { id: 'muse', mode: 'off' }))
    for (const bar of m.bars) assert.ok(!bar.shown().some(text => text.startsWith('muse')), start)
  }
})

test('shared readings: a session-window setting applies to every record, and to the next host', () => {
  const kinds = m => m.bars.map(bar => everyProvider.map(provider => bar.readings[provider].windows.map(win => win.kind).join()))
  const expired = m => m.write(now - 60000, everyProvider, now - 1000)
  for (const start of Object.keys(columns)) {
    const m = column(start)
    expired(m)
    for (const [mode, expected] of [['off', 'weekly'], ['full', 'session,weekly'], ['off', 'weekly']]) {
      m.s.host().syncSettings('sessionMode', mode)
      assert.deepEqual(kinds(m), m.bars.map(() => everyProvider.map(() => expected)), `${start}, ${mode}`)
    }
    if (m.bars.length === 1) continue
    m.remove(m.bars[0])
    assert.deepEqual(kinds(m), m.bars.map(() => everyProvider.map(() => 'weekly')), start)
  }
})

test('shared readings: after sign-in the host follows up once, and only a running refresh or a fresh record stops the fetch', () => {
  for (const start of Object.keys(columns)) for (const fresh of [false, true]) {
    const m = column(start)
    const running = m.s.shared.running, host = m.bars[0]
    host.signInFinished('codex')
    assert.deepEqual(m.bars.map(bar => bar.postSignInRefreshTimer.running), m.bars.map(bar => bar === host))
    m.clock.now += 1500
    if (fresh) m.write(m.clock.now, ['codex'])
    m.parsed.length = m.started.length = 0
    host.signInFollowUp()
    assert.deepEqual([...new Set(m.parsed)], ['codex'])
    assert.deepEqual(m.started, running || fresh ? [] : [[host, 'codex']], `${start}, fresh ${fresh}`)
  }
})

test('shared readings: a missing or invalid record is parsed once and gives every bar the same diagnostic', () => {
  for (const start of Object.keys(columns)) for (const [text, tooltip] of [['', undefined], ['{', 'Invalid usage record']]) {
    const m = column(start)
    m.parsed.length = 0
    m.disk.claude = text
    m.bars[0].poll()
    assert.deepEqual(m.parsed, ['claude', 'codex', 'gemini'])
    for (const bar of m.bars) {
      const reading = bar.published().claude
      assert.ok(reading.setup || reading.error)
      assert.equal(reading.limitsFetchedAt, undefined)
      if (tooltip) assert.equal(reading.tooltip, tooltip)
      assert.equal(bar.readings.claude, m.bars[0].readings.claude)
    }
  }
})

test('all bars follow drain changes from the reading bar, including a bar added mid-offer', () => {
  const { s, bars, add } = monitors(2)
  const offer = { codex: { state: 'offered', until: now + 60000, reset: null } }
  s.shareDrains(bars[0], offer)
  add()
  const states = () => bars.map(bar => bar.published().codex.drain?.state ?? null)
  const before = states()
  s.shareDrains(bars[0], {})
  assert.deepEqual([before, states()], [['offered', 'offered', 'offered'], [null, null, null]])
})

test('empty and unreadable files block edits; deletion waits for a panel change across host hand-over', () => {
  for (const config of ['', ' \r\n', null, undefined]) {
    const m = monitors(2)
    m.disk.config = 'font-size=19\nclaude=off'
    m.s.host().syncSettings()
    m.disk.config = config
    m.remove(m.s.host())
    const host = m.s.host()
    assert.equal(host.preferences.fontSize, 19)
    assert.equal(m.disk.config, config)
    host.syncSettings('sessionMode', 'off')
    if (config === undefined) {
      assert.match(m.disk.config, /font-size = 19/)
      assert.match(m.disk.config, /claude = off/)
      assert.match(m.disk.config, /5-hour-window = off/)
    } else {
      assert.equal(m.disk.config, config)
      assert.equal(host.preferences.sessionMode, 'full')
    }
  }
})

// One rule for every file that cannot be saved: the bar keeps showing what it read, and every panel says so.
function refuses(m, key, value) {
  const before = m.bars.map(bar => structuredClone(bar.preferences))
  const config = m.disk.config
  m.s.host().syncSettings(key, value)
  m.s.host().syncSettings()
  assert.deepEqual(m.bars.map(bar => structuredClone(bar.preferences)), before)
  assert.deepEqual(m.bars.map(bar => bar.settingsIssue?.unsaved), m.bars.map(() => true))
  assert.equal(m.disk.config, config)
}

test('a read-only home keeps the injected settings, refuses panel changes and never retries on poll', () => {
  const m = monitors(2, ['claude'], true)
  assert.deepEqual(m.enabled, ['claude'])
  refuses(m, 'sessionMode', 'off')
  m.remove(m.s.host())
  m.add()
  m.s.host().settingsFile.setText = () => assert.fail('retried a failed save')
  m.s.host().syncSettings()
  for (const bar of m.bars) assert.deepEqual([...bar.preferences.providers], ['claude'])
})

test('a cold start on an empty or unreadable file uses the injected settings until a good file appears', () => {
  for (const config of ['', ' \r\n', null]) {
    const m = monitors(2, ['grok', 'claude'], false, config)
    const sees = () => {
      for (const bar of m.bars) assert.deepEqual([...bar.preferences.providers], ['grok', 'claude'])
      assert.equal(m.disk.config, config)
    }
    sees()
    refuses(m, 'providerMode', { id: 'claude', mode: 'off' })
    m.remove(m.s.host())
    m.add()
    sees()
    m.disk.config = 'font-size=19'
    m.s.host().syncSettings()
    for (const bar of m.bars) assert.deepEqual([bar.preferences.fontSize, bar.settingsIssue], [19, null])
    assert.equal(m.disk.config, 'font-size=19')
  }
})

test('a read-only file refuses panel changes; outside edits always win and a later save clears the message', () => {
  const m = monitors(2, [], true, 'font-size=19 # mine\n5-hour-window=full')
  refuses(m, 'sessionMode', 'off')
  // The same change made by hand, then undone.
  for (const mode of ['off', 'full']) {
    m.disk.config = `font-size=19 # mine\n5-hour-window=${mode}`
    m.s.host().syncSettings()
    for (const bar of m.bars) assert.equal(bar.preferences.sessionMode, mode)
    m.remove(m.s.host())
    m.add()
  }
  refuses(m, 'sessionMode', 'off')
  m.s.host().settingsFile.setText = text => { m.disk.config = text }
  m.s.host().syncSettings('showResetCredits', false)
  for (const bar of m.bars)
    assert.deepEqual([bar.preferences.sessionMode, bar.preferences.showResetCredits, bar.settingsIssue], ['full', false, null])
  assert.match(m.disk.config, /^font-size=19 # mine\n5-hour-window=full\n/)
})

test('unplugging during renewal frees the lock and wake retries from the surviving monitor', () => {
  const m = monitors(2, ['claude'])
  m.disk.claude = JSON.stringify({ schemaVersion: 1, ready: true, usageStatusText: 'Limits paused' })
  const [host, peer] = m.bars
  peer.refreshUsage(false, '')
  assert.equal(m.owner, peer)
  m.remove(peer)
  assert.equal(m.s.shared.running, false)
  assert.equal(m.s.shared.history.claude.renewalFailures, 1)
  m.clock.now += 120001
  host.poll()
  assert.equal(m.owner, host)
})
