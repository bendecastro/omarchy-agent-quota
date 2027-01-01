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

test('idle subscriptions stay hidden on Auto and visible on On', () => {
  for (const provider of ['claude', 'codex', 'gemini', 'grok', 'muse']) {
    const snapshot = { provider, idle: true, sessionPace: null, weeklyPace: null, windows: [] }
    assert.equal(Visibility.layout(snapshot, settings, now).shown, false)
    assert.equal(Visibility.layout(snapshot, { ...settings, autoMode: false }, now).shown, true)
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
    const pinned = Visibility.layout(snapshot, { ...settings, autoMode: false }, now, graceUntil, remembered, refreshFailures)
    assert.equal(pinned.shown, true, label)
    assert.equal(pinned.question, result.question, label)
    if (state.stale || pinned.question) {
      assert.equal(pinned.sessions.length + pinned.weekly.length, 0, label)
      assert.equal(pinned.showWeeklyPace || pinned.showSessionPace, false, label)
    }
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
      assert.equal(result.question, expected, label)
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

test('publish updates remembered Auto need only on non-stale, non-failed, non-error effective readings', () => {
  const fetchedAt = now - 5 * 60000
  const calmFresh = {
    provider: 'codex', stale: false, error: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, sessionPace: pace(0), weeklyPace: pace(0),
    windows: [{ kind: 'session', index: 0, left: 60 }, { kind: 'weekly', index: 0, left: 60 }],
  }
  const urgentFresh = { ...deficit, provider: 'codex', stale: false, error: false, setup: false, idle: false, reauth: false, limitsFetchedAt: fetchedAt }
  const calmStale = { ...calmFresh, stale: true, limitsStale: true, limitsFetchedAt: fetchedAt - 1000 }

  for (const [label, seed] of [['calm', calmFresh], ['urgent', urgentFresh]]) {
    const expectedShown = label === 'urgent'
    const memory = {}
    Visibility.publish('codex', seed, settings, { memory, refreshHistory: {} }, now)
    assert.equal(Visibility.publish('codex', calmStale, settings, { memory, refreshHistory: {} }, now).shownOnBar, expectedShown, label + ' base')

    // Stale, failed, and error readings never overwrite remembered Auto need.
    Visibility.publish('codex', { ...urgentFresh, stale: true, limitsStale: true, limitsFetchedAt: fetchedAt - 2000 }, settings, { memory, refreshHistory: {} }, now)
    assert.equal(Visibility.publish('codex', calmStale, settings, { memory, refreshHistory: {} }, now).shownOnBar, expectedShown, label + ' after stale')

    Visibility.publish('codex', label === 'calm' ? urgentFresh : calmFresh, settings, {
      memory, refreshHistory: { codex: { failed: true, failures: label === 'urgent' ? 1 : 2, fetchedAt } },
    }, now)
    assert.equal(Visibility.publish('codex', calmStale, settings, { memory, refreshHistory: {} }, now).shownOnBar, expectedShown, label + ' after failed')

    Visibility.publish('codex', { ...urgentFresh, error: 'x' }, settings, { memory, refreshHistory: {} }, now)
    assert.equal(Visibility.publish('codex', calmStale, settings, { memory, refreshHistory: {} }, now).shownOnBar, expectedShown, label + ' after error')
  }

  // Fresh calm (autoNeeded: false) -> fresh urgent (autoNeeded: true) updates remembered Auto need so eligible stale shows ?.
  const transitionMemory = {}
  Visibility.publish('codex', calmFresh, settings, { memory: transitionMemory, refreshHistory: {} }, now)
  assert.equal(Visibility.publish('codex', calmStale, settings, { memory: transitionMemory, refreshHistory: {} }, now).shownOnBar, false)
  Visibility.publish('codex', urgentFresh, settings, { memory: transitionMemory, refreshHistory: {} }, now)
  const staleAfterUrgent = Visibility.publish('codex', calmStale, settings, { memory: transitionMemory, refreshHistory: {} }, now)
  assert.equal(staleAfterUrgent.pillLayout.question, true)
  assert.equal(staleAfterUrgent.shownOnBar, true)

  // effective === reading guard: holding a cached fresh reading under different settings does not overwrite remembered Auto need.
  const expiredAt = now
  const sessionWin = { kind: 'session', index: 0, left: 60 }
  const memory = {}
  const heldSettings = { ...settings, sessionMode: 'full' }
  const mildFresh = {
    provider: 'codex', stale: false, error: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, sessionPace: pace(-1), weeklyPace: pace(0), windows: [sessionWin],
  }
  Visibility.publish('codex', mildFresh, { ...settings, sessionMode: 'off' }, { memory, refreshHistory: {} }, fetchedAt)
  const held = Visibility.publish('codex', {
    ...mildFresh, stale: true, limitsStale: false, expiredAt,
  }, heldSettings, { memory, refreshHistory: {} }, expiredAt)
  assert.equal(held.pillLayout.question, false)
  assert.equal(held.shownOnBar, true) // held under sessionMode: 'full' (mild -> autoNeeded: true)
  // After grace ends, remembered Auto need must still be false from the initial sessionMode: 'off' publish.
  const afterGrace = Visibility.publish('codex', {
    ...mildFresh, stale: true, limitsStale: false, expiredAt,
  }, heldSettings, { memory, refreshHistory: {} }, expiredAt + 90000)
  assert.equal(afterGrace.pillLayout.question, false)
  assert.equal(afterGrace.shownOnBar, false)
})

test('publish holds a freshly expired reading for 90s until a post-reset refresh runs or fails', () => {
  const fetchedAt = now - 23000
  const expiredAt = now
  const sessionWin = { kind: 'session', index: 0, left: 82 }
  const cachedFresh = {
    provider: 'codex', stale: false, failed: false, error: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, sessionPace: pace(-1), weeklyPace: pace(0), windows: [sessionWin],
  }
  const reading = {
    provider: 'codex', stale: true, limitsStale: false, error: false, failed: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, expiredAt, windows: [sessionWin],
  }
  const priorOk = { at: fetchedAt, failed: false, fetchedAt }
  const holds = (nextReading, at, lastRefresh, seedFresh = cachedFresh) => {
    const memory = {}
    if (seedFresh) Visibility.publish('codex', seedFresh, settings, { memory, refreshHistory: {} }, fetchedAt)
    const refreshHistory = lastRefresh ? { codex: lastRefresh } : {}
    const res = Visibility.publish('codex', nextReading, settings, { memory, refreshHistory }, at)
    return !res.pillLayout.question && !res.stale
  }

  assert.equal(holds(reading, expiredAt, undefined), true)
  assert.equal(holds(reading, expiredAt, priorOk), true)
  assert.equal(holds(reading, expiredAt + 89999, priorOk), true)

  // Ends at 90s past reset.
  assert.equal(holds(reading, expiredAt + 90000, priorOk), false)
  // Ends before reset.
  assert.equal(holds(reading, expiredAt - 1, priorOk), false)
  // Ends once a post-reset refresh ran with no clock-skew retry pending.
  assert.equal(holds(reading, expiredAt + 5000, { at: expiredAt, failed: false, fetchedAt }), false)
  // Holds while the single clock-skew retry is pending (resetAttempts < 2, resetExpiredAt matches, !failed, reading fetched at/after reset).
  const skewedReading = { ...reading, limitsFetchedAt: expiredAt + 10000 }
  const skewAttempt1 = { at: expiredAt + 10000, failed: false, fetchedAt: expiredAt + 10000, resetExpiredAt: expiredAt, resetAttempts: 1 }
  assert.equal(holds(skewedReading, expiredAt + 20000, skewAttempt1), true)
  // Non-failure skew exits: resetAttempts >= 2, resetExpiredAt mismatch, or reading fetched before expiredAt.
  const skewAttempt2 = { at: expiredAt + 40000, failed: false, fetchedAt: expiredAt + 40000, resetExpiredAt: expiredAt, resetAttempts: 2 }
  assert.equal(holds({ ...reading, limitsFetchedAt: expiredAt + 40000 }, expiredAt + 45000, skewAttempt2), false)
  assert.equal(holds(skewedReading, expiredAt + 20000, { ...skewAttempt1, resetExpiredAt: expiredAt - 1 }), false)
  assert.equal(holds({ ...reading, limitsFetchedAt: expiredAt - 1 }, expiredAt + 20000, skewAttempt1), false)
  // Ends if the fetched reading already failed refresh.
  assert.equal(holds(reading, expiredAt + 5000, { at: fetchedAt + 1000, failed: true, fetchedAt }), false)
  // Rejects limitsStale, errors, failed, missing/mismatched cachedFresh, and over-age readings.
  assert.equal(holds({ ...reading, limitsStale: true }, expiredAt, priorOk), false)
  assert.equal(holds({ ...reading, error: true }, expiredAt, priorOk), false)
  assert.equal(holds({ ...reading, failed: true }, expiredAt, priorOk), false)
  assert.equal(holds({ ...reading, expiredAt: 0 }, expiredAt, priorOk), false)
  assert.equal(holds(reading, expiredAt, priorOk, null), false)
  assert.equal(holds(reading, expiredAt, priorOk, { ...cachedFresh, limitsFetchedAt: fetchedAt - 1 }), false)
  assert.equal(holds(reading, fetchedAt + 1800000, priorOk), false)

  // Publishing a stale seed leaves no cached fresh snapshot so a subsequent expired reading does not hold grace;
  // publishing a stale reading also leaves an existing cachedFresh intact.
  const memStaleSeed = {}
  Visibility.publish('codex', { ...cachedFresh, stale: true }, settings, { memory: memStaleSeed, refreshHistory: {} }, fetchedAt)
  const afterStaleSeed = Visibility.publish('codex', reading, settings, { memory: memStaleSeed, refreshHistory: {} }, expiredAt)
  assert.equal(afterStaleSeed.pillLayout.question, true)
  assert.equal(afterStaleSeed.stale, true)

  const memStale = {}
  Visibility.publish('codex', cachedFresh, settings, { memory: memStale, refreshHistory: {} }, fetchedAt)
  Visibility.publish('codex', { ...reading, limitsFetchedAt: fetchedAt + 1000 }, settings, { memory: memStale, refreshHistory: {} }, fetchedAt + 1000)
  const afterStale = Visibility.publish('codex', reading, settings, { memory: memStale, refreshHistory: {} }, expiredAt)
  assert.equal(afterStale.pillLayout.question, false)
  assert.equal(afterStale.stale, false)

  // Non-stale reading publishes fresh directly rather than holding cachedFresh.
  const freshNow = { ...reading, stale: false, limitsFetchedAt: expiredAt }
  const memFresh = {}
  Visibility.publish('codex', cachedFresh, settings, { memory: memFresh, refreshHistory: {} }, fetchedAt)
  const freshRes = Visibility.publish('codex', freshNow, settings, { memory: memFresh, refreshHistory: {} }, expiredAt)
  assert.equal(freshRes.limitsFetchedAt, expiredAt)

  // error reading never clears cachedFresh: fresh -> error -> expired still holds grace.
  const memError = {}
  Visibility.publish('codex', cachedFresh, settings, { memory: memError, refreshHistory: {} }, fetchedAt)
  const errRes = Visibility.publish('codex', { ...reading, stale: false, error: true }, settings, { memory: memError, refreshHistory: {} }, fetchedAt + 1000)
  assert.equal(errRes.pillLayout.reason, 'error')
  assert.equal(errRes.pillLayout.labelRole, 'urgent')
  assert.equal(errRes.failed, false)
  const afterErr = Visibility.publish('codex', reading, settings, { memory: memError, refreshHistory: {} }, expiredAt)
  assert.equal(afterErr.pillLayout.question, false)
  assert.equal(afterErr.stale, false)

  // setup/idle overwrite cachedFresh (breaking grace) and update autoNeeded,
  // except last.failed && last.fetchedAt === undefined skips snapshot overwrite while still forcing failed: false and updating autoNeeded.
  const setupReading = { provider: 'codex', stale: false, error: false, setup: true, idle: false, reauth: false, limitsFetchedAt: undefined, windows: [] }
  const memSetup = {}
  Visibility.publish('codex', cachedFresh, settings, { memory: memSetup, refreshHistory: {} }, fetchedAt)
  const setupRes = Visibility.publish('codex', setupReading, settings, { memory: memSetup, refreshHistory: {} }, fetchedAt + 1000)
  assert.equal(setupRes.failed, false)
  assert.equal(setupRes.pillLayout.labelRole, 'urgent')
  assert.equal(Visibility.publish('codex', reading, settings, { memory: memSetup, refreshHistory: {} }, expiredAt).pillLayout.question, false)
  // Setup wrote autoNeeded: false so calmStale applies to expired reading.
  assert.equal(Visibility.publish('codex', reading, settings, { memory: memSetup, refreshHistory: {} }, expiredAt).shownOnBar, false)

  const memSetupSkip = {}
  Visibility.publish('codex', cachedFresh, settings, { memory: memSetupSkip, refreshHistory: {} }, fetchedAt)
  const failUndef = { codex: { failed: true, failures: 2, fetchedAt: undefined } }
  const setupSkipped = Visibility.publish('codex', setupReading, settings, { memory: memSetupSkip, refreshHistory: failUndef }, fetchedAt + 1000)
  assert.equal(setupSkipped.failed, false)
  // Older cachedFresh survived snapshot skip so grace still holds!
  const afterSetupSkip = Visibility.publish('codex', reading, settings, { memory: memSetupSkip, refreshHistory: {} }, expiredAt)
  assert.equal(afterSetupSkip.pillLayout.question, false)
  // And setup still updated autoNeeded: false (after grace expires, calmStale hides it).
  const afterSetupSkipExpired = Visibility.publish('codex', reading, settings, { memory: memSetupSkip, refreshHistory: {} }, expiredAt + 90000)
  assert.equal(afterSetupSkipExpired.pillLayout.question, false)
  assert.equal(afterSetupSkipExpired.shownOnBar, false)

  // Idle never calls for a pill.
  for (const provider of ['claude', 'codex', 'gemini', 'grok', 'muse']) {
    const memIdle = {}
    const idleReading = { provider, stale: false, error: false, setup: false, idle: true, reauth: false, limitsFetchedAt: undefined, windows: [] }
    Visibility.publish(provider, { ...cachedFresh, provider }, settings, { memory: memIdle, refreshHistory: {} }, fetchedAt)
    const idleRes = Visibility.publish(provider, idleReading, settings, { memory: memIdle, refreshHistory: failUndef }, fetchedAt + 1000)
    assert.equal(idleRes.failed, false)
    assert.equal(idleRes.pillLayout.autoNeeded, false)
    const afterIdleExpired = Visibility.publish(provider, { ...reading, provider }, settings, { memory: memIdle, refreshHistory: {} }, expiredAt + 90000)
    assert.equal(afterIdleExpired.shownOnBar, false, provider)
  }
})

test('layout sets labelRole to urgent exactly when setup, reauth, error or stale is true', () => {
  for (const setup of [false, true])
  for (const reauth of [false, true])
  for (const error of [false, true])
  for (const stale of [false, true])
  for (const failed of [false, true])
  for (const autoMode of [false, true]) {
    const snapshot = {
      ...deficit,
      limitsFetchedAt: now - 5 * 60000,
      setup, reauth, error, stale, failed,
    }
    const result = Visibility.layout(snapshot, { ...settings, autoMode }, now, 0, true, failed ? 2 : 0)
    const expected = (setup || reauth || error || stale) ? 'urgent' : ''
    assert.equal(result.labelRole, expected, JSON.stringify({ setup, reauth, error, stale, failed, autoMode }))
  }
})

test('publish handles autoMode precedence, agentId mapping, omitted state/memory, failures default, and forces failed false on non-fresh readings', () => {
  const fetchedAt = now - 5 * 60000
  const calmReading = {
    provider: 'gemini', stale: false, error: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, sessionPace: pace(0), weeklyPace: pace(0),
    windows: [{ kind: 'session', index: 0, left: 60 }, { kind: 'weekly', index: 0, left: 60 }],
  }
  const urgentReading = { ...deficit, provider: 'gemini', stale: false, error: false, setup: false, idle: false, reauth: false, limitsFetchedAt: fetchedAt }

  // Omitted / nullish state and memory do not throw and share no hidden module-level cache.
  const noState = Visibility.publish('gemini', calmReading, { ...settings, autoMode: true }, undefined, now)
  assert.equal(noState.shownOnBar, false)
  assert.equal(noState.failed, false)
  const afterNoStateStale = Visibility.publish('gemini', { ...calmReading, stale: true }, { ...settings, autoMode: true }, null, now)
  assert.equal(afterNoStateStale.shownOnBar, true)
  const noMemory = Visibility.publish('gemini', calmReading, { ...settings, autoMode: true }, { refreshHistory: {} }, now)
  assert.equal(noMemory.shownOnBar, false)

  // autoMode precedence: explicit autoMode overrides autoProviders; undefined falls back to autoProviders.
  for (const autoMode of [undefined, false, true])
  for (const autoProviders of [undefined, [], ['gemini']]) {
    const pub = Visibility.publish('gemini', calmReading, { sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto', autoMode, autoProviders }, {}, now)
    const expectedAuto = autoMode !== undefined ? !!autoMode : Array.isArray(autoProviders) && autoProviders.includes('gemini')
    assert.equal(pub.shownOnBar, !expectedAuto, JSON.stringify({ autoMode, autoProviders }))
  }

  // agentId defaults to identity; custom callback maps gemini -> agy.
  const defaultHistory = { gemini: { failed: true, fetchedAt } }
  const viaDefault = Visibility.publish('gemini', urgentReading, settings, { refreshHistory: defaultHistory }, now)
  assert.equal(viaDefault.failed, true)
  assert.equal(viaDefault.pillLayout.question, true) // failures omitted -> defaults to 2
  assert.equal(viaDefault.sessionPace, null)
  assert.equal(viaDefault.weeklyPace, null)

  const agyHistory = { agy: { failed: true, fetchedAt } }
  const missedWithoutAgentId = Visibility.publish('gemini', urgentReading, settings, { refreshHistory: agyHistory }, now)
  assert.equal(missedWithoutAgentId.failed, false)
  const hitWithAgentId = Visibility.publish('gemini', urgentReading, settings, { refreshHistory: agyHistory, agentId: Usage.agentId }, now)
  assert.equal(hitWithAgentId.failed, true)
  assert.equal(hitWithAgentId.pillLayout.question, true)
  assert.equal(hitWithAgentId.sessionPace, null)
  assert.equal(hitWithAgentId.weeklyPace, null)

  // Stale/error/setup/idle readings always publish failed: false on both Auto and On.
  // On stale with sameFetch and failures: 1, calmStale tightens maxAge from 60m to 30m (session monitored).
  const staleAt40m = { ...calmReading, stale: true, failed: true, limitsFetchedAt: now - 40 * 60000 }
  const staleAt20m = { ...calmReading, stale: true, failed: true, limitsFetchedAt: now - 20 * 60000 }
  for (const autoMode of [true, false]) {
    const memory = {}
    const pubSettings = { ...settings, autoMode }
    Visibility.publish('gemini', { ...calmReading, limitsFetchedAt: now - 20 * 60000 }, pubSettings, { memory, agentId: Usage.agentId }, now)
    const stale1Fail40m = Visibility.publish('gemini', staleAt40m, pubSettings, {
      memory, agentId: Usage.agentId, refreshHistory: { agy: { failed: true, failures: 1, fetchedAt: now - 40 * 60000 } },
    }, now)
    assert.equal(stale1Fail40m.failed, false, JSON.stringify({ autoMode, case: 'stale40m' }))
    assert.equal(stale1Fail40m.pillLayout.labelRole, 'urgent')
    assert.equal(stale1Fail40m.shownOnBar, true) // Auto: 40m >= 30m staleLimit; On: always shown

    const stale1Fail20m = Visibility.publish('gemini', staleAt20m, pubSettings, {
      memory, agentId: Usage.agentId, refreshHistory: { agy: { failed: true, failures: 1, fetchedAt: now - 20 * 60000 } },
    }, now)
    assert.equal(stale1Fail20m.failed, false, JSON.stringify({ autoMode, case: 'stale20m' }))
    assert.equal(stale1Fail20m.shownOnBar, !autoMode) // Auto: 20m < 30m staleLimit -> calmStale hidden

    for (const kind of [{ error: true }, { setup: true }, { idle: true }]) {
      const special = Visibility.publish('gemini', { ...calmReading, ...kind, failed: true, limitsFetchedAt: fetchedAt }, pubSettings, {
        memory: {}, agentId: Usage.agentId, refreshHistory: { agy: { failed: true, failures: 2, fetchedAt } },
      }, now)
      assert.equal(special.failed, false, JSON.stringify({ autoMode, kind }))
    }
  }
})

test('clearProvider drops both cached snapshot and Auto-need memory for one provider and no-ops safely', () => {
  const fetchedAt = now - 23000
  const expiredAt = now
  const sessionWin = { kind: 'session', index: 0, left: 82 }
  const calmFresh = {
    stale: false, failed: false, error: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, sessionPace: pace(0), weeklyPace: pace(0), windows: [sessionWin],
  }
  const expired = {
    stale: true, limitsStale: false, error: false, failed: false, setup: false, idle: false, reauth: false,
    limitsFetchedAt: fetchedAt, expiredAt, windows: [sessionWin],
  }
  const memory = {}
  const state = { memory, refreshHistory: {}, graceUntil: 0 }

  // Safe no-ops do not throw.
  Visibility.clearProvider(undefined, 'codex')
  Visibility.clearProvider(null, 'codex')
  Visibility.clearProvider(memory, '')
  Visibility.clearProvider(memory, undefined)

  // Seed both codex and claude with calm fresh readings.
  Visibility.publish('codex', calmFresh, settings, state, fetchedAt)
  Visibility.publish('claude', calmFresh, settings, state, fetchedAt)
  assert.equal(Visibility.publish('codex', expired, settings, state, expiredAt).pillLayout.question, false)
  assert.equal(Visibility.publish('claude', expired, settings, state, expiredAt).pillLayout.question, false)

  // Clear codex only: loses both reset-grace hold and calmStale suppression.
  Visibility.clearProvider(memory, 'codex')
  const codexAfterClear = Visibility.publish('codex', expired, settings, state, expiredAt)
  assert.equal(codexAfterClear.pillLayout.question, true)
  assert.equal(codexAfterClear.shownOnBar, true)
  const codexStaleLater = Visibility.publish('codex', { ...expired, limitsStale: true }, settings, state, expiredAt)
  assert.equal(codexStaleLater.shownOnBar, true)

  // Claude memory is untouched.
  const claudeStillHeld = Visibility.publish('claude', expired, settings, state, expiredAt)
  assert.equal(claudeStillHeld.pillLayout.question, false)
  assert.equal(claudeStillHeld.shownOnBar, false)
})

test('publishAll strips pace on Auto and On failed questions, keeps pace on 1st failure, and accepts omitted state/memory', () => {
  const fetchedAt = now - 5 * 60000
  const reading = provider => ({
    ...deficit, provider, stale: false, error: false, setup: false, idle: false, reauth: false, limitsFetchedAt: fetchedAt,
  })
  const allSettings = {
    providers: ['claude', 'codex', 'gemini'],
    autoProviders: ['claude', 'gemini'],
    sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto',
  }
  const records = { claude: reading('claude'), codex: reading('codex'), gemini: reading('gemini') }
  const refreshHistory = {
    claude: { failed: true, failures: 2, fetchedAt },
    codex: { failed: true, failures: 2, fetchedAt },
    agy: { failed: true, failures: 1, fetchedAt },
  }
  const published = Visibility.publishAll(allSettings, records, { refreshHistory, agentId: Usage.agentId }, now)
  assert.deepEqual(Object.keys(published), ['claude', 'codex', 'gemini'])
  // Claude: Auto + 2nd failure -> ? shown, pace stripped.
  assert.equal(published.claude.failed, true)
  assert.equal(published.claude.pillLayout.question, true)
  assert.equal(published.claude.sessionPace, null)
  assert.equal(published.claude.weeklyPace, null)
  assert.equal(published.claude.pillLayout.labelRole, '')
  // Codex: On + 2nd failure -> no gauges or pace.
  assert.equal(published.codex.failed, true)
  assert.equal(published.codex.pillLayout.question, true)
  assert.deepEqual(published.codex.sessionPace, null)
  assert.deepEqual(published.codex.weeklyPace, null)
  // Gemini (mapped to agy): Auto + 1st non-Cooked failure -> normal layout, pace intact.
  assert.equal(published.gemini.failed, true)
  assert.equal(published.gemini.pillLayout.question, false)
  assert.deepEqual(published.gemini.sessionPace, deficit.sessionPace)
  assert.deepEqual(published.gemini.weeklyPace, deficit.weeklyPace)
  // Omitted state does not throw.
  const bare = Visibility.publishAll(allSettings, records, undefined, now)
  assert.deepEqual(Object.keys(bare), ['claude', 'codex', 'gemini'])
  assert.equal(bare.claude.failed, false)
})

test('banked resets show on the bar from warning expiry or a weekly window at 0%, and reveal Auto only when urgent', () => {
  const weekly = left => ({ kind: 'weekly', index: 0, left, resetsInMs: 3 * 86400000, pace: pace(0) })
  const snap = (credits, left = 60, extra = {}) => ({ windows: [weekly(left)], sessionPace: null, weeklyPace: pace(0), resetCredits: credits, ...extra })
  const credits = expiryColor => ({ count: 1, expiryText: '2d', expiryColor })

  const calm = Visibility.layout(snap(credits('')), settings, now)
  assert.deepEqual({ ...calm.credits }, { shown: false, expiry: false })
  assert.equal(calm.shown, false)

  const warning = Visibility.layout(snap(credits('warning')), settings, now)
  assert.deepEqual({ ...warning.credits }, { shown: true, expiry: true })
  assert.equal(warning.shown, false)

  const urgent = Visibility.layout(snap(credits('urgent')), settings, now)
  assert.deepEqual({ ...urgent.credits }, { shown: true, expiry: true })
  assert.equal(urgent.reason, 'credits')
  assert.equal(urgent.shown, true)
  assert.equal(urgent.driver, null)
  assert.equal(urgent.weekly[0].showNumber, false)
  assert.equal(urgent.weekly[0].showCountdown, false)

  const weeklyOut = Visibility.layout(snap(credits(''), 0), settings, now)
  assert.deepEqual({ ...weeklyOut.credits }, { shown: true, expiry: false })
  assert.equal(weeklyOut.reason, 'cooked')

  const off = { ...settings, showResetCredits: false }
  const hiddenBadge = Visibility.layout(snap(credits('urgent')), off, now)
  assert.deepEqual({ ...hiddenBadge.credits }, { shown: false, expiry: false })
  assert.equal(hiddenBadge.shown, false)

  const fableOnly = Visibility.layout(snap(null, 60, { fableResetCredits: credits('urgent'), fable: { left: 0 } }), settings, now)
  assert.deepEqual({ ...fableOnly.credits }, { shown: false, expiry: false })
  assert.equal(fableOnly.shown, false)

  const question = Visibility.layout(snap(credits('urgent'), 60, { stale: true }), settings, now)
  assert.equal(question.credits.shown, false)
})

test('a live drain reveals only enabled pills, preserving details, question marks and calm stale memory', () => {
  const calm = { provider: 'codex', limitsFetchedAt: now, windows: [{ kind: 'weekly', left: 50, resetsInMs: 3600000 }] }
  const prefs = { ...settings, providers: ['codex'] }
  for (const state of ['running', 'offered']) {
    const drain = { state, until: now + 1, reset: null }
    const shared = { memory: {}, drains: { codex: drain, gemini: drain } }
    for (const reading of [calm, { ...calm, stale: true }, { ...calm, error: true }, { ...calm, setup: true },
      { ...calm, windows: [{ ...calm.windows[0], left: 0 }] }]) {
      const records = { codex: reading }
      const plain = Visibility.publishAll(prefs, records, { memory: shared.memory }, now).codex
      const expected = { ...plain, drain, shownOnBar: true, pillLayout: { ...plain.pillLayout, shown: true } }
      const live = Visibility.publishAll(prefs, records, shared, now)
      const expired = Visibility.publishAll(prefs, records, shared, now + 1)
      assert.deepEqual(JSON.parse(JSON.stringify([live, expired])), JSON.parse(JSON.stringify([{ codex: expected }, { codex: plain }])))
    }
  }
})

const quiet = { quietProviders: ['codex'], numberMode: 'on', countdownMode: 'on' }
const hour = 3600000

test('Quiet shows only trusted due gauges, plus any live drain', () => {
  for (const session of steps) for (const week of steps)
  for (const sessionMode of ['full', 'bar', 'off']) for (const recent of [true, false])
  for (const resetsInMs of [24 * hour - 1, 24 * hour]) for (const drain of [true, false])
  for (const health of ['fresh', 'stale', 'error', 'failed', 'old']) {
    const prefs = { ...quiet, sessionMode }
    const state = { memory: {}, drains: drain ? { codex: { until: now + 1 } } : {} }
    const reading = { limitsFetchedAt: now, sessionPace: pace(session), weeklyPace: pace(week),
      resetCredits: { expiryColor: 'urgent' }, windows: [
        { kind: 'session', left: 5, nudge: true, resetsInMs: 1000 },
        { kind: 'weekly', left: 5, resetsInMs },
      ] }
    if (recent) Visibility.publish('codex', { ...reading, limitsFetchedAt: now - 1,
      windows: reading.windows.map(win => ({ ...win, left: 6 })) }, prefs, state, now)
    if (health === 'failed') state.refreshHistory = { codex: { failed: true, fetchedAt: now } }
    if (health === 'error' || health === 'stale') reading[health] = true
    if (health === 'old') reading.limitsFetchedAt -= sessionMode === 'off' ? hour : hour / 2
    const result = Visibility.publish('codex', reading, prefs, state, now).pillLayout
    const red = health === 'fresh' && recent
    const shortDue = red && session === -2 && sessionMode !== 'off'
    const weekDue = (red && week === -2) || (health === 'fresh' && week === 2 && resetsInMs < 24 * hour)
    assert.equal(result.shown, drain || shortDue || weekDue)
    assert.equal(result.showSessionPace, shortDue)
    assert.equal(result.showWeeklyPace, weekDue)
    assert.equal(result.question || result.credits.shown, false)
    assert.equal(result.sessions.length + result.weekly.length, 0)
  }
})

test('only a newer healthy reading with less left in a window both readings have counts as recent use', () => {
  const lefts = [undefined, 20, 50, 80]
  const windows = (session, weekly) => [['session', session], ['weekly', weekly]]
    .filter(([, left]) => left !== undefined).map(([kind, left]) => ({ kind, index: 0, left, resetsInMs: hour }))
  for (const s0 of lefts) for (const w0 of lefts) for (const s1 of lefts) for (const w1 of lefts)
  for (const sessionMode of ['full', 'off']) for (const gap of [-1, 0, 1])
  for (const health of ['fresh', 'stale', 'error', 'failed']) {
    const state = { memory: {} }
    const prefs = { ...quiet, sessionMode }
    const at = now + gap
    Visibility.publish('codex', { limitsFetchedAt: now, windows: windows(s0, w0) }, prefs, state, now + 1)
    if (health === 'failed') state.refreshHistory = { codex: { failed: true, fetchedAt: at } }
    Visibility.publish('codex', { limitsFetchedAt: at, windows: windows(s1, w1), [health]: true }, prefs, state, now + 1)
    const dropped = s1 < s0 || w1 < w0
    assert.equal(state.memory.lastDrop.codex, health === 'fresh' && gap > 0 && dropped ? at : undefined)
  }
})

test('Quiet remembers actual drops across bars and mode changes for less than an hour from fetch', () => {
  for (const mode of [quiet, { autoProviders: ['codex'] }, {}]) {
    const memory = {}
    function publish(minutes, used, prefs = quiet, reset = 240, delay = 0, state = {}) {
      const fetched = now + minutes * 60000
      const at = fetched + delay
      const reading = Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: fetched, limits: [
        { label: '5-hour', percent: used, resetsAt: new Date(now + reset * 60000).toISOString() },
        { label: 'Weekly', percent: .95, resetsAt: new Date(now + 4 * 86400000).toISOString() },
      ] }, at)
      return Visibility.publish('codex', reading, prefs, { memory, ...state }, at).shownOnBar
    }
    assert.equal(publish(0, .8), false)
    assert.equal(publish(1, .1, quiet, 241), false, 'reset')
    publish(2, .95, mode, 241, 1000)
    for (let bar = 0; bar < 3; bar++) assert.equal(publish(2, .95, quiet, 241, 2000), true)
    assert.equal(publish(61, .95, quiet, 241, 59999), true)
    assert.equal(publish(61, .95, quiet, 241, 60000), false)
    assert.equal(publish(63, 1, quiet, 241, 0, { refreshHistory: { codex: { failed: true, fetchedAt: now + 63 * 60000 } } }), false)
    assert.equal(publish(64, .95, quiet, 241), false)
    assert.equal(publish(65, 1, quiet, 241.02), true, 'services shift the reset time a little between fetches')
    assert.equal(publish(65, 1, quiet, 241, 0, { memory: {} }), false)
  }
})

test('Quiet last-day Hoarding stays purple even with the session Cooked and disappears at reset', () => {
  const reading = at => Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [
    { label: '5-hour', percent: 1, resetsAt: new Date(now + hour).toISOString() },
    { label: 'Weekly', percent: .2, resetsAt: new Date(now + 1000).toISOString() },
  ] }, at)
  const state = { memory: {} }
  const before = Visibility.publish('codex', reading(now), quiet, state, now)
  assert.equal(before.pillLayout.showWeeklyPace, true)
  assert.equal(before.weeklyPace.color, 'surplus')
  assert.equal(Visibility.publish('codex', reading(now + 1000), quiet, state, now + 1000).shownOnBar, false)
})

test('Auto holds a fresh look until stale or two renewal failures; disabled always hides', () => {
  const good = { windows: [{ kind: 'weekly', left: 0 }], limitsFetchedAt: now }
  for (const renewClaude of [true, false]) for (const renewalFailures of [0, 1, 2, 3])
    for (const age of [0, 3599999, 3600000]) {
      const state = { memory: {}, refreshHistory: { claude: { renewalFailures } } }
      Visibility.publish('claude', good, settings, state, now)
      const result = Visibility.publish('claude', { paused: true, stale: true, windows: [] },
        { ...settings, renewClaude }, state, now + age)
      assert.equal(result.shownOnBar, renewClaude && (age < 3600000 || renewalFailures >= 2))
      assert.equal(result.pillLayout.question, renewClaude && renewalFailures >= 2)
      assert.equal(result.renewal, !renewClaude ? '' : renewalFailures >= 2 ? 'failed' : 'due')
    }
})

test('On holds only fresh cached numbers on pause, even with renewal disabled', () => {
  const reading = { paused: true, stale: true, windows: [{ kind: 'weekly', left: 0 }] }
  for (const renewalFailures of [2, 1, 0]) for (const renewGrok of [false, true])
  for (const age of [undefined, 0, hour - 1, hour]) {
    const state = { memory: {}, refreshHistory: { grok: { renewalFailures } } }
    const prefs = { ...settings, autoMode: false, renewGrok }
    if (age !== undefined) Visibility.publish('grok', { windows: reading.windows, limitsFetchedAt: now - age }, prefs, state, now)
    const pill = Visibility.publish('grok', reading, prefs, state, now).pillLayout
    assert.equal(pill.shown, true)
    assert.equal(pill.question, !(age < hour) || (renewGrok && renewalFailures >= 2))
    assert.equal(pill.weekly.length, pill.question ? 0 : 1)
  }
})

test('Quiet compares duration and occurrence despite insertion and ignores older or renewal drops', () => {
  const Refresh = vm.createContext({})
  vm.runInContext(readFileSync(new URL('../../Refresh.js', import.meta.url), 'utf8'), Refresh)
  const record = (offset, values) => Usage.snapshot('claude', { schemaVersion: 1, ready: true, limitsFetchedAt: now + offset,
    limits: values.map(([label, percent]) => ({ label, percent, resetsAt: new Date(now + hour).toISOString() })) }, now + offset)
  const base = [['5-hour', .1], ['5-hour', .5]]
  for (const reason of ['insert', 'older', 'renewed', 'running', 'drop']) {
    const state = { memory: {} }
    const publish = reading => Visibility.publish('claude', reading, { quietProviders: ['claude'] }, state, now + 5)
    const first = record(0, base)
    publish(first)
    if (reason === 'older') publish(record(-1, [['5-hour', 0]]))
    const values = reason === 'insert' ? [['30m window', .9], ...base] : reason === 'older' ? base : [base[0], ['5-hour', .6]]
    const next = record(1, values)
    if (reason === 'running') state.renewals = ['claude']
    if (reason === 'renewed') state.refreshHistory = Refresh.finished({}, ['claude'], { claude: first }, { claude: next }, now + 2, ['claude'])
    publish(next)
    assert.equal(state.memory.lastDrop.claude, reason === 'drop' ? now + 1 : undefined, reason)
    state.renewals = []
    publish(record(3, [base[0], ['5-hour', .7]]))
    assert.equal(state.memory.lastDrop.claude, now + 3, reason)
  }
})

test('paused login without a quota reading never borrows a setup or idle look, even during a drain', () => {
  for (const prior of ['setup', 'idle']) for (const mode of ['on', 'auto', 'quiet'])
  for (const renewClaude of [false, true]) for (const renewalFailures of [0, 1, 2]) for (const drain of [false, true]) {
    const prefs = { autoMode: mode === 'auto', quietProviders: mode === 'quiet' ? ['claude'] : [], renewClaude }
    const state = { memory: {}, refreshHistory: { claude: { renewalFailures } }, drains: drain ? { claude: { until: now + 1 } } : {} }
    Visibility.publish('claude', { [prior]: true, windows: [], limitsFetchedAt: now }, prefs, state, now)
    const paused = Visibility.publish('claude', { paused: true, windows: [] }, prefs, state, now)
    const question = mode === 'on' || (mode === 'auto' && renewClaude && renewalFailures === 2)
    assert.equal(paused.pillLayout.question, question, `${prior} ${mode}`)
    assert.equal(paused.shownOnBar, question || drain)
    assert.equal(!!paused.drain, drain)
  }
})

test('unused quota and local midnight control surplus on On, Auto and Quiet without a new fetch', () => {
  const monday = new Date(2027, 1, 1).getTime()
  const fetched = monday - 60000
  const resetsAt = new Date(monday + 1800000).toISOString()
  for (const percent of [.1, .3, 1]) {
    const history = {}
    const record = { schemaVersion: 1, ready: true, limitsFetchedAt: fetched,
      limits: ['5-hour', 'Weekly'].map(label => ({ label, percent, resetsAt })) }
    for (const at of [fetched, monday]) for (const unusedQuota of [false, true]) {
      const snap = Usage.snapshot('codex', record, at, history, { daysOff: [0], unusedQuota })
      const surplus = unusedQuota && at === monday && percent < 1
      assert.equal(snap.weeklyPace.balanceStep, percent === 1 ? -2 : surplus ? 2 : 0)
      assert.equal(snap.windows[0].nudge, surplus)
      assert.equal(snap.sessionPace.color, percent === 1 ? 'urgent' : surplus ? 'surplus' : 'onPace')
      for (const mode of ['on', 'auto', 'quiet']) {
        const layout = Visibility.layout(snap, { ...settings, autoMode: mode === 'auto', quietMode: mode === 'quiet', recentUse: true }, at)
        assert.equal(layout.shown, mode === 'on' || surplus || percent === 1)
      }
    }
  }
})

test('Friday is the final working day for Auto details, Quiet gauges and Quiet login renewal', () => {
  const Refresh = vm.createContext({})
  vm.runInContext(readFileSync(new URL('../../Refresh.js', import.meta.url), 'utf8'), Refresh)
  const prefs = { ...settings, daysOff: [6, 0], quietProviders: ['grok'] }
  const reset = new Date(2027, 1, 8).getTime()
  for (let hours = 96; hours >= 0; hours--) {
    const at = reset - hours * 3600000
    const history = {}
    const record = { schemaVersion: 1, ready: true, limitsFetchedAt: at,
      limits: [{ label: 'Weekly', percent: .2, resetsAt: new Date(reset).toISOString() }] }
    const snap = Usage.snapshot('grok', record, at, history, prefs)
    const friday = hours < 72 && hours > 48
    const auto = Visibility.layout(snap, prefs, at)
    assert.equal(!!auto.weekly?.[0]?.showCountdown, friday, `Auto ${hours}`)
    assert.equal(Visibility.layout(snap, { ...prefs, quietMode: true }, at).shown, friday, `Quiet ${hours}`)
    const grok = Usage.snapshot('grok', { ...record, usageStatusText: 'Limits paused', limits: [] }, at, history, prefs)
    const renewals = []
    Refresh.command({ grok }, {}, at, false, false, false, prefs, false, renewals)
    assert.equal(renewals.includes('grok'), hours > 0 && hours < 72, `renewal ${hours}`)
  }
})

test('a held fresh look follows pace edits and midnight during a pause or reset grace', () => {
  const friday = new Date(2027, 1, 5, 23, 59).getTime()
  const reset = new Date(2027, 1, 8).toISOString()
  for (const paused of [true, false]) {
    const state = { memory: {} }
    const record = { schemaVersion: 1, ready: true, limitsFetchedAt: friday, limits: [
      { label: 'Weekly', percent: .6, resetsAt: reset },
      { label: '5-hour', percent: .1, resetsAt: new Date(friday + 30000).toISOString() },
    ] }
    const fresh = Usage.snapshot('claude', record, friday)
    Visibility.publish('claude', fresh, settings, state, friday)
    const hold = (offset, edits) => {
      const at = friday + offset
      const prefs = { ...settings, ...edits }
      const next = paused ? { ...record, usageStatusText: 'Limits paused', limits: [] } : record
      return Visibility.publish('claude', Usage.snapshot('claude', next, at, {}, prefs), prefs, state, at)
    }
    assert.equal(hold(31000, { daysOff: [6, 0] }).weeklyPace.balanceStep, 2)
    assert.equal(hold(32000, { unusedQuota: false }).weeklyPace.balanceStep, 0)
    assert.equal(hold(60000, { daysOff: [6, 0] }).weeklyPace.balanceStep, 0)
  }
})
