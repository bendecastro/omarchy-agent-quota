import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Run the QML JavaScript without starting Quickshell or polling live providers.
const source = readFileSync(new URL('./ProviderItem.qml', import.meta.url), 'utf8')
function provider() {
  const root = vm.createContext({ provider: 'codex', sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto', snapshotChanged() {} })
  root.root = root
  const methods = source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm)
  const auto = source.match(/readonly property bool autoNeeded: (\{[^]*?\n  })/)[1]
  vm.runInContext(methods.join('\n') + '\nfunction needed() ' + auto, root)
  return root
}

const steps = [null, -2, -1, 0, 1, 2]
const pace = balanceStep => balanceStep === null ? null : { balanceStep, color: '#a6e3a1' }

test('Auto details follow deficit and reset rules; weekly surplus independently shows the provider', () => {
  const item = provider()
  for (const session of steps) for (const week of steps)
  for (const left of [0, 1, 25, 26, 80]) for (const resetText of ['59m', '1h00', '23h59', '1d0h', '']) {
    const short = { label: '5-hour', left, resetText }
    const weekly = { label: 'Weekly', left, resetText }
    item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [short, weekly], sessionPace: pace(session), weeklyPace: pace(week) }))
    const sessionDetails = !left || session === -2 || (resetText === '59m' && session > 0 && [0, 1, 2].includes(week))
    const weekDetails = !left || week === -2 || ['59m', '1h00', '23h59'].includes(resetText)
    for (const [win, details] of [[short, sessionDetails], [weekly, weekDetails]]) {
      assert.equal(item.shouldShowNumber(win), details, JSON.stringify({win, session, week}))
      assert.equal(item.shouldShowCountdown(win), !!resetText && details)
    }
    assert.equal(item.needed(), sessionDetails || weekDetails || week === 2)
  }
})

test('only actionable session surplus turns mauve; missing or exhausted weekly quota vetoes it', () => {
  const item = provider()
  const short = { label: '5-hour', left: 40, resetText: '59m' }
  const weekly = { label: 'Weekly', left: 50, resetText: '2d0h' }
  for (const week of steps) for (const win of [weekly, { ...weekly, left: 0 }, null]) {
    item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [short, win], sessionPace: pace(1), weeklyPace: pace(week) }))
    const nudge = win === weekly && [0, 1, 2].includes(week)
    assert.equal(item.sessionPaceData.color, nudge ? '#cba6f7' : '#a6e3a1')
    assert.equal(item.shouldShowNumber(short), nudge)
    assert.equal(item.shouldShowCountdown(short), nudge)
    assert.equal(item.needed(), nudge || win?.left === 0 || week === -2 && !!win || week === 2)
  }
  item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [short, weekly], sessionPace: pace(1), weeklyPace: { segments: 6, color: '#a6e3a1' } }))
  assert.equal(item.shouldShowNumber(short), false)
})

test('purple alone does not reveal a provider below significant weekly surplus', () => {
  const item = provider()
  const weekly = { label: 'Weekly', left: 80, resetText: '5d0h' }
  for (const balanceStep of [1, 2]) {
    item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [weekly], weeklyPace: { balanceStep, color: '#cba6f7' } }))
    assert.equal(item.needed(), balanceStep === 2)
    assert.equal(item.shouldShowNumber(weekly), false)
    assert.equal(item.shouldShowCountdown(weekly), false)
  }
})

test('unknown usage and unrelated windows do not inherit a warning', () => {
  const item = provider()
  const daily = { label: 'Daily', left: 10, resetText: '3h00' }
  const weekly = { label: 'Weekly', left: null, resetText: '' }
  item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [daily, weekly], weeklyPace: pace(-2) }))
  assert.equal(item.shouldShowNumber(daily), false)
  assert.equal(item.needed(), false)
})

test('manual controls gate the session nudge and idle Muse stays hidden', () => {
  const item = provider()
  const short = { label: '5-hour', left: 40, resetText: '59m' }
  const weekly = { label: 'Weekly', left: 50, resetText: '2d0h' }
  item.parsePayload(JSON.stringify({ tooltip: 'test', windows: [short, weekly], sessionPace: pace(2), weeklyPace: pace(0) }))
  for (const mode of ['bar', 'off', 'full']) {
    item.sessionMode = mode
    item.numberMode = 'on'
    item.countdownMode = 'off'
    assert.equal(item.shouldShowNumber(weekly), true)
    assert.equal(item.shouldShowCountdown(short), false)
    assert.equal(item.needed(), mode === 'full')
    item.numberMode = 'off'
    assert.equal(item.needed(), false)
  }
  item.isIdleStatus = true
  assert.equal(item.needed(), true)
  item.provider = 'muse'
  assert.equal(item.needed(), false)
})

test('setup indicator follows On or Auto regardless of legacy settings and quota alerts', () => {
  const item = provider()
  const shown = source.match(/readonly property bool shown: (\{[^]*?\n  })/)[1]
  vm.runInContext('function visible() ' + shown, item)
  for (const hideSetup of [undefined, false, true]) for (const autoMode of [false, true])
  for (const windows of [[], [{ label: 'Weekly', left: 0 }]]) {
    item.parsePayload(JSON.stringify({ status: 'setup', tooltip: 'Configure', windows }))
    Object.assign(item, { hideSetup, autoMode, autoNeeded: item.needed() })
    assert.equal(item.visible(), !autoMode, JSON.stringify({ hideSetup, autoMode, windows }))
  }
})

test('poll uses update time, manual refresh bypasses age, and updates never overlap', () => {
  const item = provider()
  Object.assign(item, { agentId: 'agy', pollIntervalSeconds: 30, refreshProcess: { running: false } })
  for (const age of [0, 29999, 30001, NaN]) for (const force of [false, true]) {
    item.updatedAt = 100000 - age
    item.refreshProcess.running = false
    item.requestUpdate(force, 100000)
    assert.equal(item.refreshProcess.running, force || !(age <= 30000))
    if (!item.refreshProcess.running) continue
    assert.equal(item.refreshProcess.command.join(' '), 'omarchy-agent-usage-update --limits-only agy')
    item.refreshProcess.command = null
    item.requestUpdate(true, 100000)
    assert.equal(item.refreshProcess.command, null)
  }
})
