import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const usage = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Usage.js', import.meta.url), 'utf8'), usage)
const now = Date.UTC(2026, 0, 1, 12)
const hour = 3600000
const after = hours => new Date(now + hours * hour).toISOString()
const weekly = { label: 'Weekly (7-day)', percent: .3484, resetsAt: after(84) }
const session = { label: 'Session (5-hour)', percent: .1, resetsAt: after(1.05) }
const record = { schemaVersion: 1, ready: true, tierLabel: 'Pro', limitsFetchedAt: now, limits: [weekly] }
const read = (fields, provider = 'codex') => usage.snapshot(provider, { ...record, ...fields }, now)

test('active limits only, ordered shortest first with model limits separate and no account data', () => {
  const email = 'tester@example.invalid'
  const data = read({ accountName: email, accounts: [{ email }], limits: [weekly, { ...weekly, label: 'Fable Weekly' }, session] }, 'gemini')
  assert.equal(usage.agentId(data.provider), 'agy')
  assert.doesNotMatch(JSON.stringify(data), /account|email|@/i)
  assert.equal(data.plan, 'Pro')
  assert.equal(data.windows.length, 2)
  const [short, week] = data.windows
  assert.equal(short.label, '5-hour')
  assert.equal(short.resetText, '1h03')
  assert.match(short.resetAtText, /^\d\d:\d\d$/)
  assert.equal(week.label, 'Weekly')
  assert.equal(week.left, 65)
  assert.equal(week.color, '')
  assert.equal(week.resetText, '3d12h')
  assert.equal(week.resetColor, '')
  assert.match(week.resetAtText, /\w{3}.*\d\d:\d\d/)
  assert.match(data.extraLines[0], /Fable Weekly.*65%/)
  assert.equal(data.sessionPace.balanceStep, 0)
  assert.equal(data.sessionPace.color, 'onPace')
  // 65% left with half the week to go: Slacking, plain rather than on-pace green.
  assert.equal(data.weeklyPace.balanceStep, 1)
  assert.equal(data.weeklyPace.color, '')
})

test('reset countdowns stay plain even at the start of a window', () => {
  for (let hours = 1; hours <= 168; hours++) {
    const data = read({ limits: [{ ...weekly, resetsAt: after(hours) }] })
    assert.equal(data.windows[0].resetColor, '')
  }
})

test('every whole percent left at half time maps to its balance step, colour and severity', () => {
  for (let used = 0; used <= 100; used++) {
    const data = read({ limits: [{ ...weekly, percent: used / 100 }] })
    const left = 100 - used
    // Half the week gone: smoothed share crosses 33% at 62% used and 15% at 56%, both with
    // more than a day of projected lockout. Slacking from 7 points, Hoarding from 1.5 times time left.
    const step = left <= 38 ? -2 : left <= 44 ? -1 : left < 57 ? 0 : left < 75 ? 1 : 2
    assert.equal(data.windows[0].left, left)
    assert.equal(data.windows[0].color, left >= 20 ? '' : left >= 10 ? 'warning' : 'urgent')
    assert.equal(data.status, left <= 10 ? 'critical' : left <= 25 ? 'warning' : 'normal')
    assert.equal(data.weeklyPace.balanceStep, step)
    assert.equal(data.weeklyPace.color, ['urgent', 'warning', 'onPace', '', 'surplus'][step + 2])
    assert.equal(data.sessionPace, null)
  }
  const exhausted = read({ limits: [{ ...session, label: '5h window', percent: 1, resetsAt: after(.25) }] })
  assert.equal(exhausted.sessionPace.balanceStep, -2)
  assert.equal(exhausted.windows[0].resetText, '15m')
})

test('a 5-hour window about to run out early warns instead of showing on pace', () => {
  // 1% left with 20 minutes to go: at the average rate the quota is gone about 17 minutes early.
  const data = read({ limits: [{ ...session, percent: .99, resetsAt: after(1 / 3) }] })
  assert.equal(data.sessionPace.balanceStep, -2)
})

test('the last minutes of a window still warn when the quota will not last', () => {
  // 1% left with 10 minutes to go: out for about 7 of those minutes at the average rate.
  const fiveHour = read({ limits: [{ ...session, percent: .99, resetsAt: after(1 / 6) }] })
  assert.equal(fiveHour.sessionPace.balanceStep, -2)
  // 10% left with a day to go: smoothed share about 29%, so about 7 hours without quota.
  const week = read({ limits: [{ ...weekly, percent: .9, resetsAt: after(24) }] })
  assert.equal(week.weeklyPace.balanceStep, 0)
  // 9% left: share about 36% would be Tokenmaxxing, but under 24 hours of lockout is Vibecoding.
  assert.equal(usage.pace(.91, 24 * hour, 168 * hour).balanceStep, -1)
})

test('a weekly share deficit needs 8 hours of projected lockout for Vibecoding and 24 for Tokenmaxxing', () => {
  const week = 168 * hour
  // Exactly on budget with 09-17 workdays: the run-out share alarmed before the week completed.
  assert.equal(usage.pace(.965, 10 * hour, week).balanceStep, 0)
  for (const previous of [0, -1, -2])
  for (let remaining = 1; remaining <= 167; remaining++) for (let used = 0; used <= 99; used++) {
    const t = remaining / 168
    const adjusted = Math.max(0, used / 100 - .005)
    const share = Math.max(0, 1 - (1 - adjusted) / ((adjusted + .25) / (1 - t + .25)) / t)
    const lockout = share * remaining
    const delta = 100 - used - 100 * t
    const points = delta <= -20 ? -2 : delta <= -7 ? -1 : 0
    // Exit levels: severe stays from 20 hours, mild from 6, once the previous step is at that level.
    const severeHours = previous === -2 ? 20 : 24
    const mildHours = previous < 0 ? 6 : 8
    const tokenmaxxing = previous === -2 ? .28 : .33
    const vibecoding = previous < 0 ? .10 : .15
    const shared = share >= tokenmaxxing && lockout >= severeHours ? -2
      : share >= vibecoding && lockout >= mildHours ? -1 : 0
    const actual = usage.pace(used / 100, remaining * hour, week, 0, previous).balanceStep
    if ([6, 8, 20, 24].some(edge => Math.abs(lockout - edge) < 1e-6)) continue
    assert.equal(Math.min(0, actual), Math.min(points, shared), `used ${used}%, ${remaining}h left, previous ${previous}`)
  }
})

test('weekly lockout steps enter at 24 and 8 hours and leave below 20 and 6', () => {
  const week = 168 * hour
  const step = (used, remaining, previous) => usage.pace(used, remaining * hour, week, 0, previous).balanceStep
  // 30 hours left: 3% left projects 24.8 hours out, 4% 23.3, 6% 20.1, 13% 8.2, 14% 6.4.
  assert.equal(step(.97, 30, 0), -2)
  assert.equal(step(.96, 30, 0), -1)
  assert.equal(step(.96, 30, -2), -2)
  assert.equal(step(.94, 30, -2), -2)
  assert.equal(step(.94, 30, -1), -1)
  // 40 hours left, 13% left: 19.4 hours out leaves severe.
  assert.equal(step(.87, 40, -2), -1)
  assert.equal(step(.87, 30, 0), -1)
  assert.equal(step(.86, 30, 0), 0)
  assert.equal(step(.86, 30, -1), -1)
  assert.equal(step(.86, 30, -2), -1)
  // 36 hours left, 18% left: 5.8 hours out leaves mild.
  assert.equal(step(.82, 36, -1), 0)
})

test('a weekly sprint that exhausts quota within two hours and before reset is severe however close the reset', () => {
  const week = 168 * hour
  // 4.5% left, the recent rate exhausts it in one hour.
  const recent = .045 * 168
  for (const remaining of [1.5, 3, 7, 8.5, 9.5, 30, 100]) {
    assert.equal(usage.pace(.955, remaining * hour, week, recent).balanceStep, -2, `${remaining}h left`)
  }
  // The same sprint after the reset, or taking longer than two hours, is not a sprint.
  assert.equal(usage.pace(.955, .9 * hour, week, recent).balanceStep, 0)
  assert.equal(usage.pace(.955, 7 * hour, week, recent / 2.5).balanceStep, 0)
  assert.equal(usage.pace(.5, 84 * hour, week, .5 * 168).balanceStep, -2)
  assert.equal(usage.pace(.8, 24.5 * hour, week, .2 * 168).balanceStep, -2)
  assert.equal(usage.pace(.8, 25.5 * hour, week).balanceStep, 0)
})

test('whole percent rounding and smoothing avoid false alarms near reset and at a tenth', () => {
  assert.equal(usage.pace(.99, 270000, 5 * hour).balanceStep, 0)
  for (const elapsed of [.099, .10]) assert.equal(usage.pace(.13, (1 - elapsed) * 5 * hour, 5 * hour).balanceStep, 0)
})

for (const duration of [5 * hour, 168 * hour]) {
  const step = (used, elapsed) => usage.pace(used / 100, duration * (1 - elapsed / 100), duration).balanceStep
  test(`pace at ${duration / hour}h never improves with use or lags points; even use stays calm`, () => {
    for (let elapsed = 0; elapsed <= 100; elapsed++) {
      let previous = 2
      for (let used = 0; used <= 100; used++) {
        const actual = step(used, elapsed)
        const d = elapsed - used
        // Weekly Hoarding: at least 7 points and quota left at least 1.5 times time left.
        const hoarding = duration === 5 * hour ? d >= 20 : 2 * (100 - used) >= 3 * (100 - elapsed)
        const points = d <= -20 ? -2 : d <= -7 ? -1 : d >= 7 ? (hoarding ? 2 : 1) : 0
        const where = `elapsed ${elapsed}%, used ${used}%`
        assert.ok(actual <= previous, `improved: ${where}`)
        assert.ok(actual <= points, `behind points: ${where}`)
        if (used < 100 && Math.abs(d) <= .5) assert.ok(actual >= 0, `false alarm: ${where}`)
        // Integer half-points: compare projected consumption with the available balance
        // without dividing by the remaining time or repeating the floating-point calculation.
        const adjusted = Math.max(0, 2 * used - 1)
        const supply = (200 - adjusted) * (elapsed + 25)
        const demand = (adjusted + 50) * (100 - elapsed)
        const short = duration === 5 * hour
        // Weekly lockout hours = (1 - supply / demand) * (100 - elapsed) / 100 * 168.
        const lockout = hours => short || 168 * (demand - supply) * (100 - elapsed) >= 100 * hours * demand
        const vibecoding = short ? 90 : 85
        const projected = used === 100 ? -2
          : 100 * supply <= 67 * demand ? (lockout(24) ? -2 : lockout(8) ? -1 : points)
          : 100 * supply <= vibecoding * demand && lockout(8) ? -1 : points
        assert.equal(actual, Math.min(points, projected), where)
        previous = actual
      }
    }
  })
  // Weekly Hoarding can start straight from On pace: late in the week 7 points is already 1.5 times time left.
  test(`pace at ${duration / hour}h crosses at most one step per tenth of a point elapsed, except into weekly Hoarding`, () => {
    for (let used = 0; used <= 100; used++) {
      let previous = step(used, 0)
      for (let i = 1; i <= 1000; i++) {
        const actual = step(used, i / 10)
        const hoardingJump = duration > 5 * hour && previous === 0 && actual === 2
        assert.ok(Math.abs(actual - previous) <= 1 || hoardingJump, `used ${used}, elapsed ${i / 10}`)
        previous = actual
      }
    }
  })
}

test('failed, old, unknown age and expired readings retain balances but never pace', () => {
  for (const fields of [{ limitsStale: true }, { limitsFetchedAt: now - hour - 1 }, { limitsFetchedAt: null }, { limits: [{ ...weekly, resetsAt: after(-1) }] }]) {
    const data = read(fields)
    assert.equal(data.status, 'stale')
    assert.equal(data.stale, true)
    assert.equal(data.weeklyPace, null)
    assert.equal(data.windows[0].left, 65)
  }
})

test('idle, setup, paused and unsupported schema are distinct', () => {
  assert.equal(usage.snapshot('muse', null, now).status, 'setup')
  assert.equal(read({ limits: [] }, 'muse').status, 'idle')
  assert.equal(read({ ready: false }).status, 'setup')
  assert.equal(read({ limits: [], authHelpText: 'Login' }).status, 'setup')
  const paused = read({ limits: [], usageStatusText: 'Limits paused', authHelpText: 'Renew' }, 'grok')
  assert.equal(paused.status, 'paused')
  assert.match(paused.tooltip, /paused/)
  assert.equal(read({ schemaVersion: 2 }).status, 'error')
})

test('available credits from any provider show, with expiry below fifteen days', () => {
  const resetCredits = { available: 2, nextExpiresAt: after(120) }
  const credits = read({ resetCredits }).resetCredits
  assert.equal(credits.count, 2)
  assert.equal(credits.expiryText, '5d')
  assert.equal(credits.expiryColor, '')
  assert.equal(read({ resetCredits }, 'claude').resetCredits.count, 2)
  assert.equal(read({ resetCredits: { available: 0 } }).resetCredits, null)
  assert.equal(read({ resetCredits: { ...resetCredits, nextExpiresAt: after(360) } }).resetCredits.expiryText, "")
})

test('Codex model titles never replace account windows or pace', () => {
  for (const [limit, title] of [[session, 'Session'], [weekly, 'Weekly']]) {
    const account = { ...limit, title }
    const model = { ...limit, title: 'Spark ' + title, percent: 1 }
    const expected = read({ limits: [limit] })
    for (const limits of [[account, model], [model, account]]) {
      const data = read({ limits })
      assert.deepEqual(data.windows, expected.windows)
      assert.deepEqual(data.sessionPace, expected.sessionPace)
      assert.deepEqual(data.weeklyPace, expected.weeklyPace)
      assert.ok(data.extraLines[0].startsWith(model.title + ' — 0% left'))
    }
  }
})

test('credit colour tracks a fortnight for Codex and thirty days otherwise', () => {
  for (const provider of ['codex', 'claude', 'gemini']) {
    const lifetime = (provider === 'codex' ? 14 : 30) * 24
    for (let hours = 1; hours < 360; hours++) {
      const resetCredits = { available: 1, nextExpiresAt: after(hours) }
      assert.equal(read({ resetCredits }, provider).resetCredits.expiryColor,
        usage.remainingColor(Math.round(100 * hours / lifetime)))
    }
  }
})

test('update age uses whole countdown minutes and rejects unknown or future timestamps', () => {
  for (const invalid of [undefined, null, 0, -1, 'bad', Infinity, now + 1]) {
    assert.equal(usage.updateAge(invalid, now), '')
  }
  for (let minute = 0; minute <= 2880; minute++) {
    for (const remainder of [0, 59999]) {
      const elapsed = minute * 60000 + remainder
      assert.equal(usage.updateAge(now - elapsed, now), minute ? usage.countdown(elapsed) : 'now')
    }
  }
})

test('snapshot distinguishes absent quota from zero and supplies status flags', () => {
  for (const [fields, flag] of [[{ ready: false }, 'setup'], [{ limits: [] }, 'idle'],
    [{ schemaVersion: 3 }, 'error'], [{ limitsStale: true }, 'stale']]) {
    const data = read(fields)
    for (const key of ['setup', 'idle', 'error', 'stale']) assert.equal(data[key], key === flag)
  }
  for (const percent of [null, undefined, '', -1, 1.01, NaN]) {
    const data = read({ limits: [{ ...weekly, percent }] })
    assert.equal(data.windows.length, 0)
    assert.equal(data.error, true)
  }
  const zero = read({ limits: [{ ...weekly, percent: 1, resetsAt: null }] })
  assert.equal(zero.error, false)
  assert.equal(zero.windows[0].left, 0)
  assert.equal(zero.windows[0].resetsInMs, 0)
  assert.equal(zero.windows[0].resetText, '')
})

test('window kinds and numeric resets drive only eligible last-hour nudges', () => {
  for (const minutes of [0, 1, 59, 60, 61]) for (const label of ['5-hour', '30m window'])
  for (const used of [0, .43, .44, .5, .6, 1, null]) for (const limitsStale of [true, false]) {
    const limits = [{ ...session, label, resetsAt: after(minutes / 60) }, { ...weekly, percent: used }]
    const data = read({ limits, limitsStale })
    const [short, week] = data.windows
    assert.equal(short.kind, 'session')
    assert.equal(short.resetsInMs, minutes * 60000)
    if (used !== null) {
      assert.equal(week.kind, 'weekly')
      assert.equal(week.resetsInMs, 84 * hour)
    }
    // Half the week gone: the week is behind (Slacking, +1) from 7 points, so at most 43% used.
    const nudge = !limitsStale && minutes > 0 && minutes < 60 && label === '5-hour' && used !== null && used <= .43
    assert.equal(short.nudge, nudge)
    assert.equal(data.sessionPace?.color === 'surplus', nudge)
  }
})

function series(limit, history = {}) {
  return (minute, percent, resetsAt = limit.resetsAt) => {
    const fetched = now + minute * 60000
    return usage.snapshot('codex', { ...record, limitsFetchedAt: fetched, limits: [{ ...limit, percent, resetsAt }] }, fetched, history)
  }
}

test('a session sprint after idle warns until two fresh unchanged samples', () => {
  const sample = series({ ...session, resetsAt: after(2.5) })
  for (let i = 0; i < 6; i++) sample(i * 5, .2 + i / 30)
  assert.ok(sample(30, .4).sessionPace.balanceStep < 0)
  sample(30, .4)
  sample(35, .4)
  assert.equal(sample(40, .4).sessionPace.balanceStep, 0)
})

test('weekly sprint needs ten minutes, clears on reset or restart', () => {
  const sample = series(weekly)
  sample(0, .30)
  assert.equal(sample(9, .44).weeklyPace.balanceStep, 0)
  assert.equal(sample(10, .45).weeklyPace.balanceStep, -2)
  sample(10, .45)
  assert.equal(sample(15, .45).weeklyPace.balanceStep, -2)
  assert.equal(sample(20, .45).weeklyPace.balanceStep, 0)
  assert.equal(sample(25, .6, after(70)).weeklyPace.balanceStep, 0)
  assert.equal(series(weekly)(10, .45).weeklyPace.balanceStep, 0)
})

test('hysteresis uses the previous alarm and the fetch time, not the current countdown', () => {
  const sample = series(weekly)
  sample(0, .65)
  assert.equal(sample(1, .61).weeklyPace.balanceStep, -2)
  assert.equal(sample(2, .54).weeklyPace.balanceStep, -1)
  assert.equal(sample(3, .53).weeklyPace.balanceStep, 0)
  const limits = [{ ...session, percent: .99, resetsAt: after(.05) }]
  assert.equal(read({ limits, limitsFetchedAt: now - 17 * 60000 }).sessionPace.balanceStep, -2)
})

test('stale begins at thirty minutes with any short window, an hour otherwise', () => {
  for (const [limits, age] of [[[weekly], hour], [[weekly, session], hour / 2]]) {
    assert.equal(read({ limits, limitsFetchedAt: now - age }).stale, true)
    assert.equal(read({ limits, limitsFetchedAt: now - age + 1 }).stale, false)
  }
})

test('a countdown nudge does not recolour cached pace when weekly headroom disappears', () => {
  const history = {}
  const poll = limits => usage.snapshot('codex', { ...record, limits }, now, history)
  const nearlyReset = { ...session, resetsAt: after(.5) }
  assert.equal(poll([nearlyReset, weekly]).sessionPace.color, 'surplus')
  const withoutWeekly = poll([nearlyReset])
  assert.equal(withoutWeekly.sessionPace.color, 'onPace')
  assert.equal(withoutWeekly.sessionPace.balanceStep, 0)
  const restored = poll([nearlyReset, weekly])
  assert.equal(restored.sessionPace.color, 'surplus')
  assert.equal(restored.sessionPace.balanceStep, 2)
})

test('one session gauge shows the worse of every pair of whole-percent readings', () => {
  const limits = [2, 5].map(hours => ({ label: `${hours}h window`, resetsAt: after(hours / 2) }))
  const steps = limits.map(limit => Array.from({ length: 101 }, (_, i) =>
    read({ limits: [{ ...limit, percent: i / 100 }] }).sessionPace.balanceStep))
  for (let a = 0; a <= 100; a++) for (let b = 0; b <= 100; b++) {
    const data = read({ limits: [{ ...limits[0], percent: a / 100 }, { ...limits[1], percent: b / 100 }] })
    assert.equal(data.sessionPace.balanceStep, Math.min(steps[0][a], steps[1][b]))
    for (const win of data.windows) assert.equal(win.pace.balanceStep, steps[win.index][win.index ? b : a])
  }
})

test('limits retain trimmed auth help for stale readings and later refresh failures', () => {
  const help = 'Open the provider app to renew access without signing in again.'
  for (const limitsStale of [false, true]) {
    const snapshot = authHelpText => read({ limitsStale, authHelpText })
    assert.equal(snapshot(`  ${help}  `).authHelpText, help)
    for (const unsafe of ['@', '<', '>', '\r', '\n']) {
      assert.equal(snapshot(help + unsafe).authHelpText, '')
    }
    for (const length of [0, 239, 240, 241]) {
      assert.equal(snapshot('a'.repeat(length)).authHelpText, 'a'.repeat(Math.min(length, 240)))
    }
  }
})

test('weekly Hoarding needs 7 points and 1.5 times time left; Slacking is plain', () => {
  for (const [hours, percent, expectedStep, expectedColor] of [
    [84, .35, 1, ''],
    [84, .25, 2, 'surplus'],
    [84, .26, 1, ''],
    [24, .72, 2, 'surplus'],
    [23, .72, 2, 'surplus'],
    [1, .86, 2, 'surplus'],
    [120, .05, 1, ''],
    [16.8, .83, 2, 'surplus'],
    [16.8, .84, 0, 'onPace'],
    [12, .92, 0, 'onPace'],
  ]) {
    const data = read({ limits: [{ ...weekly, percent, resetsAt: after(hours) }] })
    assert.equal(data.weeklyPace.balanceStep, expectedStep)
    assert.equal(data.weeklyPace.color, expectedColor)
  }
  // Zero use reaches 1.5 times time left only once a third of the week (about 2.33 days) has gone.
  for (const [elapsed, expectedStep] of [[11, 0], [12, 1], [55, 1], [56, 2]]) {
    assert.equal(read({ limits: [{ ...weekly, percent: 0, resetsAt: after(168 - elapsed) }] }).weeklyPace.balanceStep, expectedStep)
  }
  const earlySession = read({ limits: [{ ...session, percent: 0, resetsAt: after(3.5) }] })
  assert.deepEqual({ ...earlySession.sessionPace }, { balanceStep: 0, color: 'onPace' })
})
