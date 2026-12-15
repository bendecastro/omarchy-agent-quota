import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const usage = vm.createContext({})
vm.runInContext(readFileSync(new URL('./Usage.js', import.meta.url), 'utf8'), usage)
const now = Date.UTC(2026, 0, 1, 12)
const hour = 3600000
const after = hours => new Date(now + hours * hour).toISOString()
const weekly = { label: 'Weekly (7-day)', percent: .3484, resetsAt: after(84) }
const session = { label: 'Session (5-hour)', percent: .1, resetsAt: after(1.05) }
const record = { schemaVersion: 1, ready: true, tierLabel: 'Pro', limitsFetchedAt: now, limits: [weekly] }
const read = (fields, provider = 'codex') => usage.payload(provider, { ...record, ...fields }, now)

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
  assert.equal(week.color, '#89dceb')
  assert.equal(week.resetText, '3d12h')
  assert.equal(week.resetColor, '#89dceb')
  assert.match(week.resetAtText, /\w{3}.*\d\d:\d\d/)
  assert.match(data.extraLines[0], /Fable Weekly.*65%/)
  assert.equal(data.sessionPace.color, '#a6e3a1')
  assert.equal(data.weeklyPace.color, '#cba6f7')
})

test('every whole percent left at half time maps to its balance step, colour and severity', () => {
  for (let used = 0; used <= 100; used++) {
    const data = read({ limits: [{ ...weekly, percent: used / 100 }] })
    const left = 100 - used
    const step = left <= 30 ? -2 : left <= 43 ? -1 : left < 57 ? 0 : left < 70 ? 1 : 2
    assert.equal(data.windows[0].left, left)
    assert.equal(data.status, left <= 10 ? 'critical' : left <= 25 ? 'warning' : 'normal')
    assert.equal(data.weeklyPace.balanceStep, step)
    assert.equal(data.weeklyPace.color, ['#f38ba8','#fab387','#a6e3a1','#cba6f7','#cba6f7'][step + 2])
    assert.equal(data.sessionPace, null)
  }
  const exhausted = read({ limits: [{ ...session, label: '5h window', percent: 1, resetsAt: after(.25) }] })
  assert.equal(exhausted.sessionPace.balanceStep, -2)
  assert.equal(exhausted.windows[0].resetText, '15m')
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
  assert.equal(usage.payload('muse', null, now).status, 'setup')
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
  assert.equal(credits.expiryColor, '#74c7ec')
  assert.equal(read({ resetCredits }, 'claude').resetCredits.count, 2)
  assert.equal(read({ resetCredits: { available: 0 } }).resetCredits, undefined)
  assert.equal(read({ resetCredits: { ...resetCredits, nextExpiresAt: after(360) } }).resetCredits.expiryText, undefined)
})
