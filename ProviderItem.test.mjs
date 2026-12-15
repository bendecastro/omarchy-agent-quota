import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Run the QML JavaScript without starting Quickshell or polling live providers.
const source = readFileSync(new URL('./ProviderItem.qml', import.meta.url), 'utf8')
function provider() {
  const root = vm.createContext({ provider: 'codex', shown: true, sessionMode: 'full', numberMode: 'auto', countdownMode: 'auto', snapshotChanged() {} })
  root.root = root
  root.Usage = vm.createContext({})
  vm.runInContext(readFileSync(new URL('./Usage.js', import.meta.url), 'utf8'), root.Usage)
  const methods = source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm)
  const auto = source.match(/readonly property bool autoNeeded: (\{[^]*?\n  })/)[1]
  vm.runInContext(methods.join('\n') + '\nfunction needed() ' + auto, root)
  return root
}

const steps = [null, -2, -1, 0, 1, 2]
const pace = balanceStep => balanceStep === null ? null : { balanceStep, color: '#a6e3a1' }

test('Auto details follow deficit and reset rules; weekly surplus independently shows the provider', () => {
  const item = provider()
  const resets = { '59m': 3540000, '1h00': 3600000, '23h59': 86340000, '1d0h': 86400000, '': 0 }
  for (const session of steps) for (const week of steps)
  for (const left of [0, 1, 25, 26, 80]) for (const [resetText, resetsInMs] of Object.entries(resets)) {
    const short = { kind: 'session', durationMs: 18000000, left, resetText, resetsInMs }
    const weekly = { kind: 'weekly', left, resetText, resetsInMs }
    item.usage = { windows: [short, weekly], sessionPace: pace(session), weeklyPace: pace(week) }
    short.nudge = item.Usage.sessionNudge(short, item.usage)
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
  const now = Date.now()
  const after = minutes => new Date(now + minutes * 60000).toISOString()
  for (const percent of [0, .4, .5, .6, .8, 1, null]) {
    item.usage = item.Usage.snapshot('codex', { schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [
      { label: '5-hour', percent: .6, resetsAt: after(59) },
      { label: 'Weekly', percent, resetsAt: after(84 * 60) },
    ] }, now)
    const short = item.usage.windows[0]
    const nudge = percent !== null && percent <= .5
    assert.equal(item.usage.sessionPace.color, nudge ? '#cba6f7' : '#a6e3a1')
    assert.equal(item.shouldShowNumber(short), nudge)
    assert.equal(item.shouldShowCountdown(short), nudge)
    assert.equal(item.needed(), nudge || percent >= .8)
  }
})

test('purple alone does not reveal a provider below significant weekly surplus', () => {
  const item = provider()
  const weekly = { kind: 'weekly', left: 80, resetText: '5d0h' }
  for (const balanceStep of [1, 2]) {
    item.usage = { tooltip: 'test', windows: [weekly], sessionPace: null, weeklyPace: { balanceStep, color: '#cba6f7' } }
    assert.equal(item.needed(), balanceStep === 2)
    assert.equal(item.shouldShowNumber(weekly), false)
    assert.equal(item.shouldShowCountdown(weekly), false)
  }
})

test('unknown usage and unrelated windows do not inherit a warning', () => {
  const item = provider()
  item.readUsage(JSON.stringify({ schemaVersion: 1, ready: true, limits: [
    { label: 'Daily', percent: .9 }, { label: 'Weekly', percent: null },
  ] }))
  assert.equal(item.usage.windows.length, 0)
  assert.equal(item.needed(), false)
})

test('manual controls gate the session nudge and idle Muse stays hidden', () => {
  const item = provider()
  const short = { kind: 'session', nudge: true, left: 40, resetText: '59m' }
  const weekly = { kind: 'weekly', left: 50, resetText: '2d0h' }
  item.usage = { tooltip: 'test', windows: [short, weekly], sessionPace: pace(2), weeklyPace: pace(0) }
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
  item.usage.idle = true
  assert.equal(item.needed(), true)
  item.provider = 'muse'
  assert.equal(item.needed(), false)
})

test('setup indicator follows On or Auto regardless of legacy settings and quota alerts', () => {
  const item = provider()
  const shown = source.match(/readonly property bool shown: (\{[^]*?\n  })/)[1]
  vm.runInContext('function visible() ' + shown, item)
  for (const hideSetup of [undefined, false, true]) for (const autoMode of [false, true])
  for (const windows of [[], [{ kind: 'weekly', left: 0 }]]) {
    item.usage = { setup: true, sessionPace: null, weeklyPace: null, tooltip: 'Configure', windows }
    Object.assign(item, { hideSetup, autoMode, autoNeeded: item.needed() })
    assert.equal(item.visible(), !autoMode, JSON.stringify({ hideSetup, autoMode, windows }))
  }
})

test('pill reads limitsFetchedAt independently of updatedAt and clears it on read failures', () => {
  const item = provider()
  for (const text of ['', '{', '{"updatedAt":"bad"}']) {
    item.readUsage('{"limitsFetchedAt":1234,"limitsStale":true,"updatedAt":"bad"}')
    assert.equal(item.usage.limitsFetchedAt, 1234)
    assert.equal(item.usage.limitsStale, true)
    item.readUsage(text)
    assert.equal(item.usage.limitsFetchedAt, undefined)
    if (text === '{') assert.equal(item.usage.tooltip, 'Invalid usage record')
  }
})

test('forwarded pill presses toggle Overview, switch tabs and refresh without closing', () => {
  const item = provider()
  const widget = readFileSync(new URL('./BarWidget.qml', import.meta.url), 'utf8')
  const popup = vm.createContext({ popupOpen: true, popupTab: 'overview', closeHoverCard() {} })
  vm.runInContext(widget.match(/^  function handleOpenPopup[^]*?^  }/m)[0], popup)
  let refreshes = 0
  Object.assign(item, {
    Qt: { LeftButton: 1, RightButton: 2, MiddleButton: 4 }, hoverChanged() {},
    overviewRequested: () => popup.handleOpenPopup('overview'),
    settingsRequested: () => popup.handleOpenPopup('settings'),
    refreshRequested: () => refreshes++,
  })
  item.triggerPress(2)
  assert.equal(popup.popupTab, 'settings')
  item.triggerPress(4)
  assert.equal(refreshes, 1)
  assert.equal(popup.popupOpen, true)
  item.triggerPress(1)
  assert.equal(popup.popupTab, 'overview')
  assert.equal(popup.popupOpen, true)
  item.triggerPress(1)
  assert.equal(popup.popupOpen, false)
})
