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
const pace = balanceStep => balanceStep === null ? null : { balanceStep, color: '#a6e3a1' }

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
    assert.equal(result.autoNeeded, sessionDetails || weekDetails || week === 2)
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
    assert.equal(result.shown, week === -2 || week === 2)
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
    assert.equal(snapshot.sessionPace.color, nudge ? '#cba6f7' : '#a6e3a1')
    assert.equal(result.sessions[0].showNumber, nudge)
    assert.equal(result.sessions[0].showCountdown, nudge)
    // Half the week gone with 40% left or less: out for a third of the time left, a severe deficit.
    assert.equal(result.autoNeeded, nudge || percent >= .6)
  }
})

test('purple alone does not reveal a provider below significant weekly surplus', () => {
  for (const balanceStep of [1, 2]) {
    const snapshot = { windows: [weekly], sessionPace: null, weeklyPace: { balanceStep, color: '#cba6f7' } }
    const result = Visibility.layout(snapshot, settings, now)
    assert.equal(result.autoNeeded, balanceStep === 2)
    assert.equal(result.weekly[0].showNumber, false)
    assert.equal(result.weekly[0].showCountdown, false)
  }
})

test('unknown usage and unrelated windows do not inherit a warning', () => {
  const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limits: [
    { label: 'Daily', percent: .9 }, { label: 'Weekly', percent: null },
  ] }, now)
  assert.equal(snapshot.windows.length, 0)
  assert.equal(Visibility.layout(snapshot, settings, now).autoNeeded, false)
})
