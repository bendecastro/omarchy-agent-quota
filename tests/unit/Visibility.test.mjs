import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const Visibility = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Visibility.js', import.meta.url), 'utf8'), Visibility)
const Usage = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Usage.js', import.meta.url), 'utf8'), Usage)
const now = Date.UTC(2026, 0, 1)
const settings = { autoMode: true, sessionMode: 'full', showPace: true, numberMode: 'auto', countdownMode: 'auto' }
const steps = [null, -2, -1, 0, 1, 2]
const pace = balanceStep => balanceStep === null ? null : { balanceStep, color: 'onPace' }

test('Auto details follow deficit and reset rules; weekly surplus independently shows the provider', () => {
  for (const session of steps) for (const week of steps)
  for (const left of [0, 1, 25, 26, 80]) for (const resetsInMs of [0, 1, 3599999, 3600000, 86399999, 86400000]) {
    const short = { kind: 'session', durationMs: 18000000, left, resetsInMs }
    const weekly = { kind: 'weekly', left, resetsInMs }
    const snapshot = { windows: [short, weekly], sessionPace: pace(session), weeklyPace: pace(week) }
    short.nudge = Usage.sessionNudge(short, snapshot)
    const sessionDetails = !left || session === -2 || ([1, 3599999].includes(resetsInMs) && session > 0 && [0, 1, 2].includes(week))
    const weekDetails = !left || week === -2 || ![0, 86400000].includes(resetsInMs)
    const result = Visibility.layout(snapshot, settings, now)
    for (const [win, details] of [[result.sessions[0], sessionDetails], [result.weekly[0], weekDetails]]) {
      assert.equal(win.showNumber, details)
      assert.equal(win.showCountdown, !!resetsInMs && details)
    }
    assert.equal(result.autoNeeded, sessionDetails || weekDetails || week === 2 || session === -1 || week === -1)
    assert.equal(result.shown, result.autoNeeded)
  }
})

test('setup follows On or Auto regardless of legacy settings and quota alerts', () => {
  for (const hideSetup of [undefined, false, true]) for (const autoMode of [false, true])
  for (const windows of [[], [{ kind: 'weekly', left: 0 }]]) {
    const snapshot = { setup: true, sessionPace: null, weeklyPace: null, windows }
    assert.equal(Visibility.layout(snapshot, { ...settings, hideSetup, autoMode }, now).shown, !autoMode)
  }
})

test('idle subscriptions appear on Auto except Muse', () => {
  for (const provider of ['codex', 'muse']) {
    const snapshot = { provider, idle: true, sessionPace: null, weeklyPace: null, windows: [] }
    assert.equal(Visibility.layout(snapshot, settings, now).autoNeeded, provider !== 'muse')
  }
})

const short = { kind: 'session', nudge: true, left: 40, resetsInMs: 3540000 }
const weekly = { kind: 'weekly', left: 50, resetsInMs: 172800000 }
const nudged = { windows: [short, weekly], sessionPace: pace(2), weeklyPace: pace(0) }

test('manual detail controls gate a nudge but leave weekly controls independent', () => {
  const modes = ['on', 'auto', 'off']
  for (const sessionMode of ['full', 'bar', 'off']) for (const numberMode of modes) for (const countdownMode of modes) {
    const result = Visibility.layout(nudged, { ...settings, sessionMode, numberMode, countdownMode }, now)
    assert.equal(result.weekly[0].showNumber, numberMode === 'on')
    assert.equal(result.weekly[0].showCountdown, countdownMode === 'on')
    assert.equal(result.autoNeeded, sessionMode === 'full' && (numberMode !== 'off' || countdownMode !== 'off'))
  }
})

const deficit = { ...nudged, windows: [{ ...short, nudge: false }, weekly], sessionPace: pace(-2) }

test('a disabled session deficit cannot reveal an Auto provider or hide weekly alerts', () => {
  for (const showPace of [true, false]) for (const week of steps) {
    const result = Visibility.layout({ ...deficit, weeklyPace: pace(week) }, { ...settings, sessionMode: 'off', showPace }, now)
    assert.equal(result.shown, week === -2 || week === -1 || week === 2)
    assert.equal(result.sessions.length, 0)
  }
})

test('Bar only omits the session when Pace bars are off', () => {
  for (const showPace of [false, true]) {
    const result = Visibility.layout(deficit, { ...settings, sessionMode: 'bar', showPace }, now)
    assert.equal(result.shown, showPace)
    assert.equal(result.sessions.length, showPace ? 1 : 0)
    assert.equal(result.showSessionPace, showPace)
    assert.equal(result.showWeeklyPace, showPace)
    assert.equal(result.hasLeftSection, showPace)
    assert.equal(result.hasRightSection, showPace)
  }
})

test('only actionable session surplus turns mauve; missing or exhausted weekly quota vetoes it', () => {
  const after = minutes => new Date(now + minutes * 60000).toISOString()
  for (const percent of [0, .4, .5, .6, .8, 1, null]) {
    const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [
      { label: '5-hour', percent: .6, resetsAt: after(59) },
      { label: 'Weekly', percent, resetsAt: after(84 * 60) },
    ] }, now)
    const result = Visibility.layout(snapshot, settings, now)
    const nudge = percent !== null && percent <= .5
    assert.equal(snapshot.sessionPace.color, nudge ? 'surplus' : 'onPace')
    assert.equal(snapshot.sessionPace.balanceStep, nudge ? 2 : 0)
    assert.equal(result.sessions[0].showNumber, nudge)
    assert.equal(result.sessions[0].showCountdown, nudge)
    // Half the week gone with 40% left or less: at least a mild deficit.
    assert.equal(result.autoNeeded, nudge || percent >= .6)
  }
})

test('purple alone does not reveal a provider below significant weekly surplus', () => {
  for (const balanceStep of [1, 2]) {
    const snapshot = { windows: [weekly], sessionPace: null, weeklyPace: { balanceStep, color: 'surplus' } }
    const result = Visibility.layout(snapshot, settings, now)
    assert.equal(result.autoNeeded, balanceStep === 2)
    assert.equal(result.weekly[0].showNumber, false)
    assert.equal(result.weekly[0].showCountdown, false)
  }
})

test('unknown age without usable windows shows a question, not a balance', () => {
  const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits: [
    { label: 'Daily', percent: .9 }, { label: 'Weekly', percent: null },
  ] }, now)
  assert.equal(snapshot.windows.length, 0)
  assert.equal(Visibility.layout(snapshot, settings, now).question, true)
})

test('Auto replaces stale and failed details with a question mark except during stale wake grace', () => {
  for (const state of [{ stale: true }, { failed: true }, { error: true }]) {
    const result = Visibility.layout({ ...deficit, ...state }, settings, now)
    assert.equal(result.question, true)
    assert.equal(result.shown, true)
    assert.equal(result.sessions.length + result.weekly.length, 0)
    assert.equal(result.showWeeklyPace || result.showSessionPace, false)
    assert.equal(Visibility.layout({ ...deficit, ...state }, settings, now, now + 1).shown, !state.stale)
  }
})

test('hidden Auto readings are fresh with quota and no deficit', () => {
  for (const [label, hours] of [['5-hour', 5], ['Weekly', 168]]) {
    for (let elapsed = 0; elapsed <= 100; elapsed++) for (let used = 0; used <= 100; used++) {
      const resetsAt = new Date(now + (100 - elapsed) * hours * 36000).toISOString()
      const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now,
        limits: [{ label, percent: used / 100, resetsAt }] }, now)
      if (!Visibility.layout(snapshot, settings, now).shown) {
        assert.ok(!snapshot.stale && used < 100 && (snapshot.sessionPace || snapshot.weeklyPace).balanceStep >= 0,
          `${label}, used ${used}, elapsed ${elapsed}`)
      }
    }
  }
})

test('one monitored window explains the reveal, preferring exhaustion and deficits', () => {
  for (const [session, week, left, expected] of [[-1, 2, 20, 'mild'], [-1, -2, 20, 'severe'],
    [-2, 2, 0, 'cooked'], [0, 2, 20, 'hoarding'], [0, 0, 20, 'lastDay']]) {
    const windows = [{ ...short, nudge: false, left }, { ...weekly, resetsInMs: week === 0 ? 1000 : weekly.resetsInMs }]
    const result = Visibility.layout({ windows, sessionPace: pace(session), weeklyPace: pace(week) }, settings, now)
    assert.equal(result.reason, expected)
    assert.equal(result.driver, windows[expected === 'mild' || expected === 'cooked' ? 0 : 1])
  }
  assert.equal(Visibility.layout(nudged, settings, now).reason, 'nudge')
})

test('a lone mild reveal shows only its gauge beside the logo', () => {
  for (const isWeek of [true, false]) {
    const result = Visibility.layout({ ...deficit, sessionPace: pace(isWeek ? 0 : -1), weeklyPace: pace(isWeek ? -1 : 0) }, settings, now)
    assert.equal(result.shown, true)
    assert.equal(result.showSessionPace, !isWeek)
    assert.equal(result.showWeeklyPace, isWeek)
    assert.ok([...result.sessions, ...result.weekly].every(w => !w.showNumber && !w.showCountdown))
  }
})
