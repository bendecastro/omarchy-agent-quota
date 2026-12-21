import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const Visibility = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Visibility.js', import.meta.url), 'utf8'), Visibility)
const Usage = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Usage.js', import.meta.url), 'utf8'), Usage)
const now = Date.UTC(2026, 0, 1)
const settings = { autoMode: true, sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto' }
const steps = [null, -2, -1, 0, 1, 2]
const pace = balanceStep => balanceStep === null ? null : { balanceStep, color: 'onPace' }

test('Auto details and reveals follow exhaustion, severe deficits, weekly under 10%, 5-hour mild deficits, nudges and weekly Hoarding', () => {
  for (const session of steps) for (const week of steps)
  for (const left of [0, 1, 9, 10, 25, 26, 80]) for (const resetsInMs of [0, 1, 3599999, 3600000, 86399999, 86400000]) {
    const short = { kind: 'session', durationMs: 18000000, left, resetsInMs }
    const weekly = { kind: 'weekly', left, resetsInMs }
    const snapshot = { windows: [short, weekly], sessionPace: pace(session), weeklyPace: pace(week) }
    short.nudge = Usage.sessionNudge(short, snapshot)
    // A 5-hour deficit counts whatever the weekly pace: agents stopping is its own harm.
    const sessionSevere = session === -2
    const nudge = [1, 3599999].includes(resetsInMs) && session > 0 && [1, 2].includes(week)
    const sessionDetails = !left || sessionSevere || nudge
    const weekDetails = !left || left < 10 || week === -2 || (week === 2 && resetsInMs > 0 && resetsInMs < 86400000)
    const result = Visibility.layout(snapshot, settings, now)
    for (const [win, details] of [[result.sessions[0], sessionDetails], [result.weekly[0], weekDetails]]) {
      assert.equal(win.showNumber, details)
      assert.equal(win.showCountdown, !!resetsInMs && details)
    }
    assert.equal(result.autoNeeded, sessionDetails || weekDetails || week === 2 || session === -1)
    assert.equal(result.shown, result.autoNeeded)
  }
})

test('weekly under 10% reveals with reason low only when numbers or countdowns can show', () => {
  const weeklyLow = { kind: 'weekly', index: 0, left: 9, resetsInMs: 86400000 }
  const snapshot = { windows: [weeklyLow], sessionPace: null, weeklyPace: pace(0) }
  for (const numberMode of ['off', 'auto', 'on']) for (const countdownMode of ['off', 'auto', 'on']) {
    const result = Visibility.layout(snapshot, { ...settings, numberMode, countdownMode }, now)
    const detailsShown = numberMode !== 'off' || countdownMode !== 'off'
    assert.equal(result.autoNeeded, detailsShown)
    assert.equal(result.shown, detailsShown)
    assert.equal(result.reason, detailsShown ? 'low' : '')
    assert.equal(result.driver, detailsShown ? weeklyLow : null)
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
const nudged = { windows: [short, weekly], sessionPace: pace(2), weeklyPace: pace(1) }

test('manual detail controls gate a nudge but leave weekly controls independent', () => {
  const modes = ['on', 'auto', 'off']
  for (const sessionMode of ['full', 'bar', 'off']) for (const numberMode of modes) for (const countdownMode of modes) {
    const result = Visibility.layout(nudged, { ...settings, sessionMode, numberMode, countdownMode }, now)
    assert.equal(result.weekly[0].showNumber, numberMode === 'on')
    assert.equal(result.weekly[0].showCountdown, countdownMode === 'on')
    assert.equal(result.autoNeeded, sessionMode === 'full' && (numberMode !== 'off' || countdownMode !== 'off'))
  }
})

const deficit = { ...nudged, windows: [{ ...short, nudge: false }, weekly], sessionPace: pace(-2), weeklyPace: pace(0) }

test('a disabled session deficit cannot reveal an Auto provider or hide weekly alerts', () => {
  for (const session of [-2, -1]) for (const week of steps) {
    const snapshot = { ...deficit, sessionPace: pace(session), weeklyPace: pace(week) }
    const result = Visibility.layout(snapshot, { ...settings, sessionMode: 'off' }, now)
    assert.equal(result.shown, week === -2 || week === 2)
    assert.equal(result.sessions.length, 0)
  }
})

test('every 5-hour window option but Off monitors the session', () => {
  for (const sessionMode of ['off', 'bar', 'full']) assert.equal(Visibility.monitorsSession({ sessionMode }), sessionMode !== 'off')
})

test('Gauge reveals a session deficit with both pace gauges and no session details', () => {
  for (const session of [-2, -1]) {
    const snapshot = { ...deficit, sessionPace: pace(session) }
    const result = Visibility.layout(snapshot, { ...settings, sessionMode: 'bar' }, now)
    assert.equal(result.shown, true)
    assert.equal(result.sessions.length, 1)
    assert.equal(result.sessions[0].showNumber || result.sessions[0].showCountdown, false)
    assert.equal(result.showSessionPace, true)
    assert.equal(result.showWeeklyPace, true)
  }
})

test('only actionable session surplus turns mauve; missing or exhausted weekly quota vetoes it', () => {
  const after = minutes => new Date(now + minutes * 60000).toISOString()
  for (const percent of [0, .4, .43, .44, .5, .6, .8, 1, null]) {
    const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [
      { label: '5-hour', percent: .6, resetsAt: after(59) },
      { label: 'Weekly', percent, resetsAt: after(84 * 60) },
    ] }, now)
    const result = Visibility.layout(snapshot, settings, now)
    // Half the week gone: the week is behind from 57% left; severe from 38% left.
    const nudge = percent !== null && percent <= .43
    const weeklyCooked = percent === 1
    const weeklyRed = percent !== null && !weeklyCooked && (percent >= .62 || percent > .9)
    if (weeklyCooked) {
      assert.equal(snapshot.sessionPace, null)
      assert.equal(result.showSessionPace, false)
    } else if (weeklyRed) {
      assert.equal(snapshot.sessionPace.color, '')
      assert.equal(snapshot.sessionPace.balanceStep, 0)
    } else {
      assert.equal(snapshot.sessionPace.color, nudge ? 'surplus' : 'onPace')
      assert.equal(snapshot.sessionPace.balanceStep, nudge ? 2 : 0)
    }
    assert.equal(result.sessions[0].showNumber, nudge)
    assert.equal(result.sessions[0].showCountdown, nudge)
    assert.equal(result.autoNeeded, nudge || percent >= .62)
  }
})

test('fresh weekly Cooked hides 5-hour pace gauge and keeps Weekly as sole Auto driver', () => {
  const after = minutes => new Date(now + minutes * 60000).toISOString()
  const snapshot = Usage.snapshot('claude', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [
    { label: '5-hour', percent: .17, resetsAt: after(212) },
    { label: 'Weekly', percent: 1, resetsAt: after(442) },
  ] }, now)
  const result = Visibility.layout(snapshot, settings, now)
  assert.equal(result.showSessionPace, false)
  assert.equal(result.showWeeklyPace, true)
  assert.equal(result.reason, 'cooked')
  assert.equal(result.driver, snapshot.windows[1])
  assert.equal(result.sessions[0].showNumber, false)
  assert.equal(result.sessions[0].showCountdown, false)
})

test('weekly Slacking stays hidden; Hoarding reveals without details more than a day out', () => {
  for (const balanceStep of [1, 2]) {
    const snapshot = { windows: [weekly], sessionPace: null, weeklyPace: { balanceStep, color: balanceStep === 2 ? 'surplus' : '' } }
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

test('a lone fresh window shows on Auto exactly when cooked, severe, weekly under 10%, a 5-hour mild deficit or weekly Hoarding', () => {
  for (const [label, hours] of [['5-hour', 5], ['Weekly', 168]]) {
    for (let elapsed = 0; elapsed < 100; elapsed++) for (let used = 0; used <= 100; used++) {
      const resetsAt = new Date(now + (100 - elapsed) * hours * 36000).toISOString()
      const snapshot = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now,
        limits: [{ label, percent: used / 100, resetsAt }] }, now)
      const step = (snapshot.sessionPace || snapshot.weeklyPace).balanceStep
      const due = used === 100 || step === -2 || (hours === 5 && step === -1) || (hours === 168 && (step === 2 || 100 - used < 10))
      assert.equal(Visibility.layout(snapshot, settings, now).shown, due, `${label}, used ${used}, elapsed ${elapsed}`)
    }
  }
})

test('the 2026-12-20 readings show Claude for Hoarding and hide Gemini and Codex', () => {
  const at = iso => Date.parse(iso)
  const readings = {
    gemini: { limitsFetchedAt: 1797790542234, limits: [
      { label: '5-hour', percent: .0179, resetsAt: '2026-12-20T19:06:33Z' },
      { label: 'Weekly', percent: .0807, resetsAt: '2026-12-27T03:10:30Z' }] },
    claude: { limitsFetchedAt: 1797790604294, limits: [
      { label: '5-hour', percent: .21, resetsAt: '2026-12-20T22:10:00Z' },
      { label: 'Weekly', percent: .04, resetsAt: '2026-12-22T03:00:00Z' }] },
    codex: { limitsFetchedAt: 1797790622635, limits: [
      { label: 'Weekly', percent: .18, resetsAt: '2026-12-26T22:01:04Z' }] },
  }
  const live = { autoMode: true, sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto' }
  const result = {}
  for (const [provider, reading] of Object.entries(readings)) {
    const nowLive = reading.limitsFetchedAt
    const snapshot = Usage.snapshot(provider, { schemaVersion: 1, ready: true, ...reading }, nowLive)
    result[provider] = { snapshot, layout: Visibility.layout(snapshot, live, nowLive) }
  }
  // Gemini: the 5-hour window expires unused within the hour, but the week is on pace.
  assert.equal(result.gemini.snapshot.weeklyPace.balanceStep, 0)
  assert.equal(result.gemini.snapshot.windows[0].nudge, false)
  assert.equal(result.gemini.layout.shown, false)
  assert.equal(result.claude.snapshot.weeklyPace.balanceStep, 2)
  assert.equal(result.claude.layout.reason, 'hoarding')
  assert.equal(result.claude.layout.shown, true)
  // Codex: Vibecoding (-1) on day one.
  assert.equal(result.codex.snapshot.weeklyPace.balanceStep, -1)
  assert.equal(result.codex.layout.shown, false)
  assert.ok(at('2026-12-20T19:06:33Z') - readings.gemini.limitsFetchedAt < 3600000)
})

test('one monitored window explains the reveal: cooked, severe, low, mild, nudge, then Hoarding', () => {
  for (const [session, week, left, expected, driver] of [[-1, 2, 20, 'mild', 0], [-1, -2, 20, 'severe', 1],
    [-2, 2, 0, 'cooked', 0], [0, 2, 20, 'hoarding', 1], [-2, 0, 20, 'severe', 0], [-2, null, 20, 'severe', 0],
    [-2, 1, 20, 'severe', 0], [-2, 2, 20, 'severe', 0], [-1, -1, 20, 'mild', 0], [-1, 1, 20, 'mild', 0],
    [0, -1, 20, '', null], [0, 0, 20, '', null]]) {
    const windows = [{ ...short, nudge: false, left }, { ...weekly, resetsInMs: 1000 }]
    const result = Visibility.layout({ windows, sessionPace: pace(session), weeklyPace: pace(week) }, settings, now)
    assert.equal(result.reason, expected, `session ${session}, week ${week}`)
    assert.equal(result.driver, driver === null ? null : windows[driver])
  }
  const lowWeek = { ...weekly, left: 9, resetsInMs: 1000 }
  for (const [session, week, expected, driver] of [[-2, 0, 'severe', 0], [-1, 0, 'low', 1], [0, -2, 'severe', 1], [0, 2, 'low', 1]]) {
    const windows = [{ ...short, nudge: false, left: 20 }, lowWeek]
    const result = Visibility.layout({ windows, sessionPace: pace(session), weeklyPace: pace(week) }, settings, now)
    assert.equal(result.reason, expected, `lowWeek session ${session}, week ${week}`)
    assert.equal(result.driver, windows[driver])
  }
  assert.equal(Visibility.layout(nudged, settings, now).reason, 'nudge')
  // A mild 5-hour window outranks a nudging one.
  const windows = [{ ...short, index: 0, pace: pace(2) }, { ...short, index: 1, nudge: false, pace: pace(-1) }, weekly]
  const result = Visibility.layout({ ...nudged, windows, sessionPace: pace(-1) }, settings, now)
  assert.equal(result.reason, 'mild')
  assert.equal(result.driver, windows[1])
})

test('Hoarding needs the worst weekly window at +2 too', () => {
  const windows = [{ ...weekly, pace: pace(2) }, { ...weekly, index: 1, pace: pace(0) }]
  assert.equal(Visibility.layout({ windows, sessionPace: null, weeklyPace: pace(0) }, settings, now).shown, false)
  assert.equal(Visibility.layout({ windows, sessionPace: null, weeklyPace: pace(2) }, settings, now).reason, 'hoarding')
})

test('5-hour Vibecoding reveals gauges without Auto details; weekly Vibecoding stays hidden on Auto', () => {
  for (const isWeek of [true, false]) for (const week of isWeek ? [-1] : steps) {
    const snapshot = { ...deficit, sessionPace: pace(isWeek ? 0 : -1), weeklyPace: pace(isWeek ? -1 : week) }
    const auto = Visibility.layout(snapshot, settings, now)
    if (isWeek || (week !== -2 && week !== 2)) {
      assert.equal(auto.shown, !isWeek, `week ${week}`)
      assert.equal(auto.reason, isWeek ? '' : 'mild')
    }
    assert.equal(auto.sessions[0].showNumber, false)
    assert.equal(auto.sessions[0].showCountdown, false)
    if (!isWeek) {
      assert.equal(auto.showSessionPace, true)
      assert.equal(auto.showWeeklyPace, week !== null)
    }
    const result = Visibility.layout(snapshot, { ...settings, autoMode: false }, now)
    assert.equal(result.shown, true)
    assert.equal(result.showSessionPace, true)
    assert.equal(result.showWeeklyPace, week !== null)
  }
})

test('Auto has no compact layout', () => {
  assert.doesNotMatch(readFileSync(new URL('../../Visibility.js', import.meta.url), 'utf8'), /compact/)
  assert.doesNotMatch(readFileSync(new URL('../../ProviderItem.qml', import.meta.url), 'utf8'), /compact/)
})

test('Auto delays the ? pill until a second consecutive failure unless error, Cooked or past staleness', () => {
  const halfHour = 1800000
  const hour = 3600000
  for (const refreshFailures of [0, 1, 2])
  for (const remembered of [true, false, undefined])
  for (const age of [-1, 0, 5 * 60000, halfHour - 1, halfHour, hour - 1, hour])
  for (const zeroLeft of [false, true])
  for (const hasSession of [false, true])
  for (const state of [{ stale: true }, { failed: true }, { error: true }])
  for (const graceUntil of [0, now + 1]) {
    const windows = hasSession
      ? [{ kind: 'session', index: 0, left: zeroLeft ? 0 : 40 }, { kind: 'weekly', index: 0, left: 60 }]
      : [{ kind: 'weekly', index: 0, left: zeroLeft ? 0 : 60 }]
    const snapshot = { ...state, limitsFetchedAt: now - age, sessionPace: null, weeklyPace: null, windows }
    const staleLimit = hasSession ? halfHour : hour
    const label = JSON.stringify({ refreshFailures, remembered, age, zeroLeft, hasSession, state, graceUntil })
    const result = Visibility.layout(snapshot, settings, now, graceUntil, remembered, refreshFailures)
    if (state.error) {
      assert.equal(result.question, true, label)
      assert.equal(result.shown, true, label)
      assert.equal(result.reason, 'error', label)
    } else if (state.failed) {
      const confirmed = refreshFailures >= 2 || zeroLeft || !(age >= 0 && age < staleLimit)
      assert.equal(result.question, confirmed, label)
      assert.equal(result.shown, confirmed, label)
      assert.equal(result.reason, confirmed ? 'failed' : '', label)
    } else {
      const maxAge = refreshFailures > 0 ? staleLimit : hour
      const calm = remembered === false && age >= 0 && age < maxAge && !zeroLeft && refreshFailures < 2
      const expected = !calm && now >= graceUntil
      assert.equal(result.question, true, label)
      assert.equal(result.shown, expected, label)
      assert.equal(result.autoNeeded, expected, label)
    }
  }
})

test('a single failed refresh keeps a visible non-Cooked Auto provider on its normal layout', () => {
  const snapshot = { ...deficit, failed: true, limitsFetchedAt: now - 5 * 60000 }
  const first = Visibility.layout(snapshot, settings, now, 0, true, 1)
  assert.equal(first.question, false)
  assert.equal(first.shown, true)
  assert.equal(first.reason, 'severe')
  assert.equal(first.showSessionPace, true)
  const second = Visibility.layout(snapshot, settings, now, 0, true, 2)
  assert.equal(second.question, true)
  assert.equal(second.shown, true)
  assert.equal(second.reason, 'failed')
})

test('only a reading that is not stale, failed or error updates the remembered Auto need', () => {
  for (const state of [{}, { stale: true }, { failed: true }, { error: 'x' }])
  for (const autoNeeded of [true, false]) {
    const memory = { codex: 'before' }
    Visibility.rememberFresh(memory, 'codex', state, { autoNeeded })
    assert.equal(memory.codex, Object.keys(state).length ? 'before' : autoNeeded, JSON.stringify(state))
  }
})

test('holdResetGrace keeps a freshly expired reading for 90s until a post-reset refresh runs or fails', () => {
  const fetchedAt = now - 23000
  const expiredAt = now
  const sessionWin = { kind: 'session', index: 0, left: 82 }
  const cachedFresh = { stale: false, failed: false, error: false, limitsFetchedAt: fetchedAt, windows: [sessionWin] }
  const reading = {
    stale: true, limitsStale: false, error: false, failed: false,
    limitsFetchedAt: fetchedAt, expiredAt, windows: [sessionWin],
  }
  const priorOk = { at: fetchedAt, failed: false, fetchedAt }

  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt, undefined), true)
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt, priorOk), true)
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt + 89999, priorOk), true)

  // Ends at 90s past reset.
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt + 90000, priorOk), false)
  // Ends before reset.
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt - 1, priorOk), false)
  // Ends once a post-reset refresh ran with no clock-skew retry pending.
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt + 5000, { at: expiredAt, failed: false, fetchedAt }), false)
  // Holds while the single clock-skew retry is pending (resetAttempts < 2, !failed, reading fetched at/after reset).
  const skewedReading = { ...reading, limitsFetchedAt: expiredAt + 10000 }
  const skewAttempt1 = { at: expiredAt + 10000, failed: false, fetchedAt: expiredAt + 10000, resetExpiredAt: expiredAt, resetAttempts: 1 }
  assert.equal(Visibility.holdResetGrace(skewedReading, cachedFresh, settings, expiredAt + 20000, skewAttempt1), true)
  // Ends once clock-skew retry is exhausted (resetAttempts >= 2).
  const skewAttempt2 = { at: expiredAt + 40000, failed: false, fetchedAt: expiredAt + 40000, resetExpiredAt: expiredAt, resetAttempts: 2 }
  assert.equal(Visibility.holdResetGrace({ ...reading, limitsFetchedAt: expiredAt + 40000 }, cachedFresh, settings, expiredAt + 45000, skewAttempt2), false)
  // Ends if the fetched reading already failed refresh.
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, expiredAt + 5000, { at: fetchedAt + 1000, failed: true, fetchedAt }), false)
  // Rejects limitsStale, errors, failed, non-stale, missing/mismatched cachedFresh, and over-age readings.
  assert.equal(Visibility.holdResetGrace({ ...reading, limitsStale: true }, cachedFresh, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace({ ...reading, error: true }, cachedFresh, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace({ ...reading, failed: true }, cachedFresh, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace({ ...reading, stale: false }, cachedFresh, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace({ ...reading, expiredAt: 0 }, cachedFresh, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace(reading, null, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace(reading, { ...cachedFresh, stale: true }, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace(reading, { ...cachedFresh, limitsFetchedAt: fetchedAt - 1 }, settings, expiredAt, priorOk), false)
  assert.equal(Visibility.holdResetGrace(reading, cachedFresh, settings, fetchedAt + 1800000, priorOk), false)
})
