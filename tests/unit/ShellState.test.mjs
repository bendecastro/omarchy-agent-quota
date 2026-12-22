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
      id, lastTick, graceUntil: 0, saveQueue: [], ownsRefresh: false,
      preferences: {}, popupTab: 'overview',
      syncFromSettings() {
        const writer = s.host()
        this.preferences = writer?.saveQueue.length ? writer.preferences : {}
      },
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
      rereadUsage() { log('read'); this.reload?.() },
      flushSaveQueue() { log('flush') },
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
  for (const count of [0, 1, 2]) for (const queued of [false, true]) for (const deferred of [false, true]) {
    const { s, attach, calls } = shell()
    const a = attach(0)
    const peers = Array.from({ length: count }, (_, i) => attach(i + 1))
    const queue = queued ? [{ key: 'providers' }, { key: 'theme' }] : []
    a.saveQueue = queue
    const pending = deferred ? { provider: 'gemini', agent: 'agy', at: now } : null
    a.postSignInRefresh = pending
    calls.length = 0
    s.detach(a, now, errors)
    assert.deepEqual([...s.widgets()], peers)
    assert.equal(s.host(), peers[0] ?? null)
    assert.ok(!s.isHost(a)) // late save stop must return before slicing or syncing
    if (!count) {
      assert.deepEqual(calls, [])
      continue
    }
    assert.deepEqual(calls, [...(queued ? ['1:flush'] : []), ...(deferred ? ['1:restart'] : []), '1:host'])
    assert.deepEqual([...peers[0].saveQueue], queue)
    assert.equal(a.saveQueue.length, 0)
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
    assert.equal(c.feedback.codex, 'running')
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

test('T1–T9 all clocks advance before peer reads, even during refresh, suspend and 900s backoff', () => {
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
    b.reload = () => { b.snapshot = Usage.snapshotFromText('codex', text, b.lastTick, {}) }
    const gap = mode === 'resume' ? 150000 : 30000
    const c = attach(2, start)
    for (let elapsed = gap; elapsed < 900000; elapsed += 30000) {
      calls.length = 0
      s.tick(start + elapsed)
      assert.deepEqual(calls, ['0:tick', '1:tick', '2:tick', '1:read', '2:read'])
      assert.equal(b.snapshot.stale, elapsed >= 600000)
      for (const w of [a, b, c]) {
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

test('S5–S7 detach order: release, flush, restart, revoke, resolve live or missing launcher, promote', () => {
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
    a.saveQueue = [{ key: 'providers' }]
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
      expected.push('1:flush', '1:restart', '0:stop')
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

test('T2/T5 new peers sync pending preferences; late save stop cannot drop the transferred head', () => {
  const { s, attach, calls } = shell()
  const a = attach(0), b = attach(1)
  const writer = s.host()
  const head = { key: 'providers', value: ['muse'] }
  writer.saveQueue.push(head)
  for (const w of s.widgets()) w.preferences = { providers: head.value }
  const c = attach(2)
  assert.deepEqual(c.preferences, a.preferences)
  c.syncFromSettings = () => calls.push('unexpected sync')
  b.flushSaveQueue = () => {
    assert.equal(a.saveQueue.length, 0)
    assert.equal(b.saveQueue[0], head)
  }
  s.detach(a, now, errors)
  calls.length = 0
  if (s.isHost(a)) {
    a.saveQueue = a.saveQueue.slice(1)
    if (!a.saveQueue.length) for (const w of s.widgets()) w.syncFromSettings()
  }
  assert.equal(s.host(), b)
  assert.equal(b.saveQueue[0], head)
  assert.deepEqual(c.preferences, a.preferences)
  assert.deepEqual(calls, [])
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

test('T7–T8 grace survives promotion; new peer reads unchanged session and reset thresholds', () => {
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
  c.reload = () => {
    c.short = Usage.snapshotFromText('codex', session, c.lastTick, {}, true)
    c.week = Usage.snapshotFromText('codex', weekly, c.lastTick, {}, true)
  }
  s.tick(resume + 30000)
  assert.equal(c.short.stale, false)
  const fresh = c.week
  assert.equal(fresh.windows[0].resetsInMs, 30000)
  s.tick(resume + 60000)
  assert.equal(c.short.stale, true)
  assert.equal(c.week.expiredAt, now + 1800000)
  assert.ok(Visibility.holdResetGrace(c.week, fresh, {}, c.lastTick))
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
