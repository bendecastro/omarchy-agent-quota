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
  assert.equal(data.sessionPace.color, '#a6e3a1')
  assert.equal(data.weeklyPace.color, '#cba6f7')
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
    // Half the week gone: out for a third of the time left at 40% left or less, 5% early at 47% or less.
    const step = left <= 40 ? -2 : left <= 47 ? -1 : left < 57 ? 0 : left < 70 ? 1 : 2
    assert.equal(data.windows[0].left, left)
    assert.equal(data.windows[0].color, left >= 20 ? '' : left >= 10 ? 'warning' : 'urgent')
    assert.equal(data.status, left <= 10 ? 'critical' : left <= 25 ? 'warning' : 'normal')
    assert.equal(data.weeklyPace.balanceStep, step)
    assert.equal(data.weeklyPace.color, ['urgent','warning','#a6e3a1','#cba6f7','#cba6f7'][step + 2])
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
  // 10% left with a day to go: out for 8 of the last 24 hours.
  const week = read({ limits: [{ ...weekly, percent: .9, resetsAt: after(24) }] })
  assert.equal(week.weeklyPace.balanceStep, -2)
})

test('after a tenth of the window, deficits follow the projected run-out and never lag the point rule', () => {
  // Invariant over every whole percent used and every whole percent of a 5-hour window elapsed:
  // at the average rate so far the quota runs out at elapsed * 100 / used percent of the window.
  // The deficit step is the more alarming of two measures of that run-out: how early it comes in
  // percent of the window (20+ Tokenmaxxing, 5+ Vibecoding) and how much of the time left would
  // pass with no quota (33+ Tokenmaxxing, 10+ Vibecoding). Surpluses and the first tenth keep points.
  const pointStep = d => d <= -20 ? -2 : d <= -7 ? -1 : d >= 20 ? 2 : d >= 7 ? 1 : 0
  for (let elapsed = 0; elapsed < 100; elapsed++) {
    for (let used = 0; used <= 100; used++) {
      const left = 100 - used
      const data = read({ limits: [{ ...session, percent: used / 100, resetsAt: after(5 * (100 - elapsed) / 100) }] })
      const step = data.sessionPace.balanceStep
      const delta = left - (100 - elapsed)
      const points = pointStep(delta)
      const early = used ? 100 - elapsed * 100 / used : 0
      const without = used ? 100 * early / (100 - elapsed) : 0
      const expected = left === 0 ? -2 : elapsed < 10 || delta >= 0 ? points
        : early >= 20 - 1e-9 || without >= 33 - 1e-9 ? -2 : early >= 5 - 1e-9 || without >= 10 - 1e-9 ? -1 : 0
      assert.equal(step, expected, `elapsed ${elapsed}%, used ${used}%`)
      assert.ok(step <= points || left === 0, `less alarming than points at elapsed ${elapsed}%, used ${used}%`)
      // Relax guarantee: past the first tenth, On pace or better means the average rate lasts
      // until at least 90% of the time left has passed.
      if (elapsed >= 10 && step >= 0 && used) assert.ok(without < 10 + 1e-9, `calm but out early at elapsed ${elapsed}%, used ${used}%`)
    }
  }
})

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
  for (const used of [0, .5, .6, 1, null]) for (const limitsStale of [true, false]) {
    const limits = [{ ...session, label, resetsAt: after(minutes / 60) }, { ...weekly, percent: used }]
    const data = read({ limits, limitsStale })
    const [short, week] = data.windows
    assert.equal(short.kind, 'session')
    assert.equal(short.resetsInMs, minutes * 60000)
    if (used !== null) {
      assert.equal(week.kind, 'weekly')
      assert.equal(week.resetsInMs, 84 * hour)
    }
    const nudge = !limitsStale && minutes > 0 && minutes < 60 && label === '5-hour' && used !== null && used <= .5
    assert.equal(short.nudge, nudge)
    assert.equal(data.sessionPace?.color === '#cba6f7', nudge)
  }
})
