import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function load(file, context = {}) {
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  vm.runInNewContext(file.endsWith('.qml') ? source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm).join('\n') : source, context)
  return context
}

const hour = 3600000
const day = 24 * hour

function harness(startNow) {
  let currentNow = startNow
  const Usage = load('Usage.js')
  const Refresh = load('Refresh.js')
  const Visibility = load('Visibility.js')
  const Card = load('Card.js')
  const Settings = load('Settings.js')
  const state = { history: {}, running: false, feedback: {} }
  const RefreshState = { lastFreshAutoNeeded: {}, lastFreshSnapshot: {} }
  const paceHistory = {}
  const widget = load('BarWidget.qml', {
    Usage, Visibility, Card, RefreshState,
    refreshHistory: state.history, graceUntil: 0,
    Date: { now: () => currentNow },
  })
  const setNow = t => { currentNow = t; widget.refreshHistory = state.history }
  const snapFrom = (provider, record) => Usage.snapshot(provider, record, currentNow, paceHistory, true)
  const tick = (provider, settings, record) => {
    const reading = snapFrom(provider, record)
    const pill = widget.pillSnapshot(provider, settings, { [provider]: reading })
    const agent = Usage.agentId(provider)
    const cmd = Refresh.claim(state, { [agent]: reading }, currentNow, false)
    return { reading, pill, cmd, agent }
  }
  const finish = (cmd, beforeRec, afterRec) => {
    const before = { [cmd[2]]: snapFrom(cmd[2] === 'agy' ? 'gemini' : cmd[2], beforeRec) }
    const after = { [cmd[2]]: snapFrom(cmd[2] === 'agy' ? 'gemini' : cmd[2], afterRec) }
    Refresh.release(state, cmd, before, after, currentNow)
    widget.refreshHistory = state.history
  }
  return { Usage, Refresh, Visibility, Card, Settings, state, RefreshState, widget, setNow, snapFrom, tick, finish }
}

test('multi-tick reset crossover waits 10s settle buffer then transitions without ? flash', () => {
  const base = Date.UTC(2026, 11, 21, 20, 50, 0)
  const fetchedAt = base - 20000
  const resetAt = base
  const weekReset = base + 5 * day
  const h = harness(base - 1000)
  const settings = h.Settings.read({ providers: ['gemini'], autoProviders: ['gemini'] })
  const oldRec = {
    schemaVersion: 1, ready: true, limitsFetchedAt: fetchedAt,
    limits: [
      { label: 'Session (5-hour)', percent: 0.21, resetsAt: new Date(resetAt).toISOString() },
      { label: 'Weekly (7-day)', percent: 0.16, resetsAt: new Date(weekReset).toISOString() },
    ],
  }

  // Before reset: visible nudge pill, no refresh due.
  let r = h.tick('gemini', settings, oldRec)
  assert.equal(r.pill.shownOnBar, true)
  assert.equal(r.pill.pillLayout.question, false)
  assert.equal(r.cmd.length, 0)

  // +5s after reset: inside 10s settle buffer -> holds pill, waits to refresh.
  h.setNow(resetAt + 5000)
  r = h.tick('gemini', settings, oldRec)
  assert.equal(r.pill.pillLayout.question, false)
  assert.equal(r.cmd.length, 0)

  // +10s after reset: settle buffer passed -> holds pill, fires post-reset refresh.
  h.setNow(resetAt + 10000)
  r = h.tick('gemini', settings, oldRec)
  assert.equal(r.pill.pillLayout.question, false)
  assert.deepEqual(Array.from(r.cmd), ['omarchy-agent-usage-update', '--limits-only', 'agy'])

  // Fresh post-reset record lands: hides cleanly without ever showing ?.
  h.setNow(resetAt + 12000)
  const newRec = {
    schemaVersion: 1, ready: true, limitsFetchedAt: resetAt + 12000,
    limits: [
      { label: 'Session (5-hour)', percent: 0, resetsAt: new Date(resetAt + 5 * hour).toISOString() },
      { label: 'Weekly (7-day)', percent: 0.25, resetsAt: new Date(weekReset).toISOString() },
    ],
  }
  h.finish(r.cmd, oldRec, newRec)
  r = h.tick('gemini', settings, newRec)
  assert.equal(r.pill.pillLayout.question, false)
  assert.equal(r.pill.shownOnBar, false)
})

test('multi-tick reset crossover with provider clock skew retries once at +30s while holding grace', () => {
  const base = Date.UTC(2026, 11, 21, 20, 50, 0)
  const fetchedAt = base - 25000
  const resetAt = base
  const weekReset = base + 5 * day
  const h = harness(base - 1000)
  const settings = h.Settings.read({ providers: ['gemini'], autoProviders: ['gemini'] })
  const makeRec = (fetched, sessionReset, sessionUsed = 0.21) => ({
    schemaVersion: 1, ready: true, limitsFetchedAt: fetched,
    limits: [
      { label: 'Session (5-hour)', percent: sessionUsed, resetsAt: new Date(sessionReset).toISOString() },
      { label: 'Weekly (7-day)', percent: 0.16, resetsAt: new Date(weekReset).toISOString() },
    ],
  })

  // Seed cached fresh reading before reset.
  let r = h.tick('gemini', settings, makeRec(fetchedAt, resetAt))
  assert.equal(r.pill.pillLayout.question, false)

  // Attempt 1 at +15s: API clock skew returns new limitsFetchedAt with still-expired resetsAt.
  h.setNow(resetAt + 15000)
  const oldRec = makeRec(fetchedAt, resetAt)
  r = h.tick('gemini', settings, oldRec)
  assert.deepEqual(Array.from(r.cmd), ['omarchy-agent-usage-update', '--limits-only', 'agy'])
  const skewedRec = makeRec(resetAt + 15000, resetAt)
  h.finish(r.cmd, oldRec, skewedRec)
  assert.equal(h.state.history.agy.failed, false)
  assert.equal(h.state.history.agy.resetAttempts, 1)

  // At +25s: waiting for 30s clock-skew retry; grace still holds (no ?).
  h.setNow(resetAt + 25000)
  r = h.tick('gemini', settings, skewedRec)
  assert.equal(r.pill.pillLayout.question, false)
  assert.equal(r.cmd.length, 0)

  // At +45s: Attempt 2 fires.
  h.setNow(resetAt + 45000)
  r = h.tick('gemini', settings, skewedRec)
  assert.deepEqual(Array.from(r.cmd), ['omarchy-agent-usage-update', '--limits-only', 'agy'])

  // If Attempt 2 STILL returns expired resetsAt, grace ends and backoff applies.
  const stillSkewed = makeRec(resetAt + 45000, resetAt)
  h.finish(r.cmd, skewedRec, stillSkewed)
  assert.equal(h.state.history.agy.resetAttempts, 2)
  h.setNow(resetAt + 50000)
  r = h.tick('gemini', settings, stillSkewed)
  assert.equal(r.pill.pillLayout.question, true)
  assert.equal(r.cmd.length, 0)
})

test('multi-tick reset crossover ends grace immediately when post-reset collector fails', () => {
  const base = Date.UTC(2026, 11, 21, 20, 50, 0)
  const fetchedAt = base - 25000
  const resetAt = base
  const weekReset = base + 5 * day
  const h = harness(base - 1000)
  const settings = h.Settings.read({ providers: ['gemini'], autoProviders: ['gemini'] })
  const oldRec = {
    schemaVersion: 1, ready: true, limitsFetchedAt: fetchedAt,
    limits: [
      { label: 'Session (5-hour)', percent: 0.21, resetsAt: new Date(resetAt).toISOString() },
      { label: 'Weekly (7-day)', percent: 0.16, resetsAt: new Date(weekReset).toISOString() },
    ],
  }

  h.tick('gemini', settings, oldRec)
  h.setNow(resetAt + 12000)
  let r = h.tick('gemini', settings, oldRec)
  assert.deepEqual(Array.from(r.cmd), ['omarchy-agent-usage-update', '--limits-only', 'agy'])
  h.finish(r.cmd, oldRec, oldRec) // unchanged -> failed
  assert.equal(h.state.history.agy.failed, true)

  r = h.tick('gemini', settings, oldRec)
  assert.equal(r.pill.pillLayout.question, true)
  assert.equal(r.cmd.length, 0)
})

test('cross-window state matrix mutes contradictory calm/surplus colours while keeping deficits', () => {
  const now = Date.UTC(2026, 11, 21, 20, 0, 0)
  const Usage = load('Usage.js')
  const read = limits => Usage.snapshot('claude', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits }, now)
  const after = h => new Date(now + h * hour).toISOString()

  // Weekly Cooked + 5-hour healthy/low -> 5-hour blockedByWeekly, pace null, color ''.
  for (const sUsed of [0.17, 0.85, 0.92]) {
    const snap = read([
      { label: '5-hour', percent: sUsed, resetsAt: after(3.5) },
      { label: 'Weekly', percent: 1, resetsAt: after(7) },
    ])
    assert.equal(snap.windows[0].blockedByWeekly, true)
    assert.equal(snap.windows[0].pace, null)
    assert.equal(snap.windows[0].color, '')
  }

  // Weekly red (1%-9% or balanceStep === -2) + 5-hour On pace -> 5-hour keeps step 0 with color '' (no green).
  for (const [wUsed, wHours] of [[0.92, 12], [0.65, 84]]) {
    const snap = read([
      { label: '5-hour', percent: 0.30, resetsAt: after(3.5) },
      { label: 'Weekly', percent: wUsed, resetsAt: after(wHours) },
    ])
    assert.equal(snap.windows[0].pace.balanceStep, 0)
    assert.equal(snap.windows[0].pace.color, '')
    assert.equal(snap.sessionPace.color, '')
  }

  // Weekly red + 5-hour deficit (-1 / -2) -> 5-hour keeps its own warning/urgent colour.
  const mild = read([
    { label: '5-hour', percent: 0.45, resetsAt: after(3) },
    { label: 'Weekly', percent: 0.92, resetsAt: after(12) },
  ])
  assert.equal(mild.windows[0].pace.balanceStep, -1)
  assert.equal(mild.windows[0].pace.color, 'warning')

  const severe = read([
    { label: '5-hour', percent: 0.65, resetsAt: after(3) },
    { label: 'Weekly', percent: 0.92, resetsAt: after(12) },
  ])
  assert.equal(severe.windows[0].pace.balanceStep, -2)
  assert.equal(severe.windows[0].pace.color, 'urgent')

  // 5-hour Cooked (0%) + Weekly Hoarding (+2) -> Weekly keeps balanceStep 2 with color '' (drops magenta).
  const lockedHoarding = read([
    { label: '5-hour', percent: 1, resetsAt: after(3) },
    { label: 'Weekly', percent: 0.1, resetsAt: after(84) },
  ])
  assert.equal(lockedHoarding.windows[0].pace.balanceStep, -2)
  assert.equal(lockedHoarding.windows[1].pace.balanceStep, 2)
  assert.equal(lockedHoarding.windows[1].pace.color, '')
  assert.equal(lockedHoarding.weeklyPace.color, '')
})

test('pinned (On) provider surfaces failed: true for Hover/Overview while keeping bar gauges intact', () => {
  const base = Date.UTC(2026, 11, 21, 20, 0, 0)
  const h = harness(base)
  const settings = h.Settings.read({ providers: ['codex'], autoProviders: [] })
  const rec = {
    schemaVersion: 1, ready: true, limitsFetchedAt: base,
    limits: [
      { label: '5-hour', percent: 0.4, resetsAt: new Date(base + 3 * hour).toISOString() },
      { label: 'Weekly', percent: 0.3, resetsAt: new Date(base + 4 * day).toISOString() },
    ],
  }
  const reading = h.snapFrom('codex', rec)
  h.state.history.codex = { at: base + 1000, failed: true, failures: 1, fetchedAt: base, delay: 300000 }
  h.widget.refreshHistory = h.state.history
  const pill = h.widget.pillSnapshot('codex', settings, { codex: reading })
  assert.equal(pill.failed, true)
  assert.equal(pill.pillLayout.question, false)
  assert.equal(pill.pillLayout.showSessionPace, true)
  assert.equal(pill.pillLayout.showWeeklyPace, true)
  assert.equal(pill.sessionPace, reading.sessionPace)
  assert.equal(pill.weeklyPace, reading.weeklyPace)
})
