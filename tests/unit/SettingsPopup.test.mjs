import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../../SettingsPopup.qml', import.meta.url), 'utf8')
const english = JSON.parse(readFileSync(new URL('../../i18n/en.json', import.meta.url), 'utf8'))

const Pace = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Pace.js', import.meta.url), 'utf8'), Pace)
const hover = readFileSync(new URL('../../HoverCard.qml', import.meta.url), 'utf8')
const barWidget = readFileSync(new URL('../../BarWidget.qml', import.meta.url), 'utf8')
const updateLabel = readFileSync(new URL('../../UpdateLabel.qml', import.meta.url), 'utf8')
const providerItem = readFileSync(new URL('../../ProviderItem.qml', import.meta.url), 'utf8')

test('Overview and hover omit numeric pace and hourly rates', () => {
  assert.doesNotMatch(hover + source, /deltaPercent|affordablePerHour|fairSharePerHour|%\/h/)
})

test('Overview and hover labels follow measured balance steps unless quota is exhausted', () => {
  for (const strings of [null, { t: key => english[key] }]) {
    const popup = vm.createContext({ strings, Pace })
    popup.root = popup
    vm.runInContext(source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm).join('\n'), popup)
    const binding = hover.match(/text: (Pace\.label\(.*\))/)[1]
    function hoverLabel(left, winPace, blocked = false) {
      popup.winCard = { modelData: { left }, winPace, blocked }
      return vm.runInContext(binding, popup)
    }
    const overviewBinding = source.match(/text: (Pace\.label\(.*\))/)[1]
    function overviewLabel(left, winPace, blocked = false) {
      popup.winRow = { modelData: { left }, winPace, blocked }
      return vm.runInContext(overviewBinding, popup)
    }
    const labels = ['Tokenmaxxing', 'Vibecoding', 'On pace', 'Slacking', 'Hoarding']
    for (const [index, label] of labels.entries()) {
      const pace = { balanceStep: index - 2 }
      assert.equal(hoverLabel(50, pace), label)
      assert.equal(hoverLabel(0, pace), 'Cooked')
      assert.equal(overviewLabel(50, pace), label)
      assert.equal(overviewLabel(0, pace), 'Cooked')
    }
    assert.equal(hoverLabel(0, null), 'Cooked')
    assert.equal(hoverLabel(50, null), '')
    assert.equal(hoverLabel(83, null, true), 'Grounded')
    assert.equal(hoverLabel(0, null, true), 'Cooked')
    assert.equal(overviewLabel(0, null), 'Cooked')
    assert.equal(overviewLabel(50, null), '')
    assert.equal(overviewLabel(83, null, true), 'Grounded')
    assert.equal(overviewLabel(0, null, true), 'Cooked')
    assert.equal(overviewLabel(50, { affordablePerHour: 1.234 }), '')
  }
})

test('Settings ends with a cursor button that opens shell.json and closes the panel', () => {
  const settings = source.split('id: settingsTab')[1]
  const button = settings.match(/CursorButton \{\s+cursorRow: "editSettingsFile"[^]*?onClicked: \{([^]*?)\}/)
  assert.ok(button, 'missing Edit settings file cursor row')
  assert.ok(button.index > settings.indexOf('cursorRow: "detailMode"'))
  assert.equal(english[button[0].match(/text: root.t\("([^"]+)"/)[1]], 'Edit settings file')
  const calls = []
  vm.runInNewContext(button[1], {
    Quickshell: { env: key => ({ HOME: '/home/example user' })[key] },
    Util: { execArgv: args => calls.push([...args]) },
    root: { close: () => calls.push('close') },
  })
  assert.deepEqual(calls, [['omarchy-launch-editor', '/home/example user/.config/omarchy/shell.json'], 'close'])
})

test('quota roles use theme alerts, theme palette or surface fallbacks', () => {
  const theme = { warning: 'caution', urgent: '#d35f5f', accent: '#e68e0d', popups: { text: 'popup' } }
  const palette = { green: '#a6e3a1', magenta: '#f5c2e7' }
  for (const [role, expected] of [
    ['warning', 'caution'],
    ['urgent', '#d35f5f'],
    ['onPace', '#a6e3a1'],
    ['surplus', '#f5c2e7'],
    ['', ''],
  ]) {
    assert.equal(Pace.color(role, theme, undefined, palette), expected || 'popup')
    assert.equal(Pace.color(role, theme, 'pill', palette), expected || 'pill')
  }
  assert.equal(Pace.color('onPace', theme, 'popup', null), 'popup')
  assert.equal(Pace.color('surplus', theme, 'popup', { green: '', magenta: '' }), '#e68e0d')
  assert.equal(Pace.color('surplus', theme, 'popup', { green: '', magenta: '#D35F5F' }), '#e68e0d')
})

test('parsePalette extracts green/color2 and magenta/color5 from colors.toml', () => {
  assert.deepEqual({ ...Pace.parsePalette('green = "#40a02b"\nmagenta = \'#ea76cb\' # comment\n') }, {
    green: '#40a02b',
    magenta: '#ea76cb',
  })
  assert.deepEqual({ ...Pace.parsePalette('color2 = #8fa67a\ncolor5 = "#8f8fc4"\n') }, {
    green: '#8fa67a',
    magenta: '#8f8fc4',
  })
  assert.deepEqual({ ...Pace.parsePalette('') }, { green: '', magenta: '' })
})

test('Settings tab omits the Auto promise prose paragraph', () => {
  assert.equal(english['setting.autoPromise'], undefined)
  assert.doesNotMatch(source, /setting\.autoPromise/)
})

test('HoverCard omits permanent click-hint tutorial and renders blocker before windows', () => {
  assert.equal(english['hover.hint'], undefined)
  assert.doesNotMatch(hover, /hover\.hint/)
  const blockerIndex = hover.indexOf('Card.blocker(')
  const repeaterIndex = hover.indexOf('model: root.cardWindows')
  assert.ok(blockerIndex > 0, 'missing Card.blocker in HoverCard')
  assert.ok(blockerIndex < repeaterIndex, 'Card.blocker must render above cardWindows')
})

test('Overview suppresses summary prose for fresh setup and reauth cards while keeping degraded and plain summaries', () => {
  const overview = source.split('id: overviewTab')[1]
  const match = overview.match(/text: (overviewCard\.[^]*?)\n\s+color:/)
  assert.ok(match, 'missing overviewCard summary text binding')
  const expr = match[1]
  const evalSummary = overviewCard => vm.runInNewContext(expr, {
    overviewCard,
    overviewUpdate: { age: '2m ago' },
    root: { t: key => key },
    Card: {
      blocker: () => 'blocker-text',
      statusSummary: () => 'status-summary',
    },
  })
  assert.equal(evalSummary({
    isDegraded: false,
    setupKind: 'reauth',
    snap: { authHelpText: "Grok's saved sign-in expired. Start Grok to refresh it." },
    cardWindows: [],
  }), '')
  assert.equal(evalSummary({
    isDegraded: false,
    setupKind: 'setup',
    snap: { authHelpText: 'Set up Muse in Omarchy' },
    cardWindows: [],
  }), '')
  assert.equal(evalSummary({
    isDegraded: true,
    setupKind: 'reauth',
    snap: { stale: true, authHelpText: 'expired' },
    cardWindows: [],
  }), 'blocker-text')
  assert.equal(evalSummary({
    isDegraded: false,
    setupKind: '',
    snap: { usageStatusText: 'No active quota window' },
    cardWindows: [],
  }), 'status-summary')
  assert.equal(evalSummary({
    isDegraded: false,
    setupKind: '',
    snap: {},
    cardWindows: [{ left: 80 }],
  }), '')
})

test('SettingsPopup yields during browser sign-in and uses SignIn browser commands', () => {
  const yieldingMatch = source.match(/^\s*yielding:\s*([^]*?)\n\s*(?:readonly )?property\b/m)
  assert.ok(yieldingMatch, 'missing yielding binding on KeyboardPanel')
  const evalYielding = root => vm.runInNewContext(yieldingMatch[1], { root })
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'signin', url: '', code: '', needsPaste: false, checkingCode: false },
  }), false)
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'signin', url: 'https://accounts.x.ai/activate', code: '', needsPaste: false, checkingCode: false },
  }), true)
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'signin', url: '', code: '6B2N-EYT2', needsPaste: false, checkingCode: false },
  }), true)
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'signin', url: 'https://accounts.x.ai/activate', code: '6B2N-EYT2', needsPaste: true, checkingCode: false },
  }), false)
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'signin', url: 'https://accounts.x.ai/activate', code: '6B2N-EYT2', needsPaste: false, checkingCode: true },
  }), false)
  assert.equal(evalYielding({
    inSignIn: true,
    signIn: { stage: 'running', phase: 'get', url: '', code: '', needsPaste: false, checkingCode: false },
  }), false)
  assert.equal(evalYielding({
    inSignIn: false,
    signIn: { stage: '', phase: '', url: '', code: '', needsPaste: false, checkingCode: false },
  }), false)
  assert.match(barWidget, /SignIn\.openUrlCommand\(/)
  assert.match(barWidget, /SignIn\.focusBrowserCommand\(\)/)
  assert.match(barWidget, /stoppingSignIn/)
  assert.match(barWidget, /pendingSignIn/)
  assert.match(barWidget, /RefreshState\.publishSignIn\(/)
  assert.match(barWidget, /Refresh\.clearAgent\(/)
  assert.match(barWidget, /postSignInRefreshTimer/)
  assert.match(barWidget, /resetWakeTimer/)
  assert.match(barWidget, /Refresh\.nextResetWakeMs\(/)
  assert.doesNotMatch(source, /"omarchy-launch-browser"/)
  assert.doesNotMatch(barWidget, /"omarchy-launch-browser"/)
})

test('HoverCard falls back to window colour for Cooked labels when pace is null', () => {
  const match = hover.match(/text: Pace\.label\(winCard\.[\s\S]*?color: (Pace\.color\([^)]+\))/)
  assert.ok(match, 'missing HoverCard pace label color binding')
  const colorExpr = match[1]
  const theme = { warning: 'caution', urgent: '#d35f5f', accent: '#e68e0d', popups: { text: '#ffffff' } }
  const resolved = vm.runInNewContext(colorExpr, {
    Pace,
    Commons: { Color: theme },
    root: { palette: null },
    winCard: { winPace: null, modelData: { color: 'urgent' } },
  })
  assert.equal(resolved, '#d35f5f')
})

test('UpdateLabel hides age on stale cards with windows but keeps age on fresh failed cards', () => {
  const match = updateLabel.match(/readonly property bool blockerShowsAge:\s*([^]*?)\n\s*readonly property bool shouldShow:/)
  assert.ok(match, 'missing UpdateLabel blockerShowsAge binding')
  const evalBlocker = snapshot => vm.runInNewContext(match[1], { snapshot, age: '20m' })
  assert.equal(evalBlocker({ stale: true, failed: false, windows: [{ left: 50 }] }), true)
  assert.equal(evalBlocker({ stale: false, failed: true, windows: [{ left: 50 }] }), false)
  assert.equal(evalBlocker({ stale: true, failed: true, windows: [{ left: 50 }] }), true)
  assert.equal(evalBlocker({ stale: true, failed: false, windows: [] }), false)
})

test('ProviderItem colours reauth pills urgent like setup, error, and stale', () => {
  const match = providerItem.match(/readonly property color labelColor:\s*(.+)$/m)
  assert.ok(match, 'missing ProviderItem labelColor binding')
  const evalColor = usage => vm.runInNewContext(match[1], { usage, urgentTextColor: 'RED', normalTextColor: 'FG' })
  assert.equal(evalColor({ setup: true }), 'RED')
  assert.equal(evalColor({ reauth: true }), 'RED')
  assert.equal(evalColor({ error: true }), 'RED')
  assert.equal(evalColor({ stale: true }), 'RED')
  assert.equal(evalColor({ setup: false, reauth: false, error: false, stale: false }), 'FG')
})

test('SettingsPopup shows busy state until sign-in page, code, or paste prompt arrives', () => {
  assert.equal(english['signin.openingPage'], 'Opening sign-in page…')
  const readyMatch = source.match(/^\s*readonly property bool signInReady:\s*(.+)$/m)
  const busyMatch = source.match(/^\s*readonly property bool signInBusy:\s*([^]*?)\n\s*(?:readonly )?property\b/m)
  assert.ok(readyMatch, 'missing signInReady property')
  assert.ok(busyMatch, 'missing signInBusy property')
  const evalState = (signIn, inSignIn = true) => {
    const signInReady = vm.runInNewContext(readyMatch[1], { signIn })
    const signInBusy = vm.runInNewContext(busyMatch[1], { inSignIn, signIn, signInReady })
    return { signInReady, signInBusy }
  }
  assert.deepEqual(
    evalState({ stage: 'running', phase: '', code: '', url: '', needsPaste: false, checkingCode: false }),
    { signInReady: false, signInBusy: true },
  )
  assert.deepEqual(
    evalState({ stage: 'running', phase: 'signin', code: '', url: '', needsPaste: false, checkingCode: false }),
    { signInReady: false, signInBusy: true },
  )
  assert.deepEqual(
    evalState({ stage: 'running', phase: 'signin', code: '6B2N-EYT2', url: '', needsPaste: false, checkingCode: false }),
    { signInReady: true, signInBusy: false },
  )
  assert.deepEqual(
    evalState({ stage: 'running', phase: 'signin', code: '', url: 'https://accounts.x.ai/activate', needsPaste: false, checkingCode: true }),
    { signInReady: true, signInBusy: true },
  )
  assert.equal(
    evalState({ stage: 'running', phase: 'get', code: '', url: '', needsPaste: false, checkingCode: false }).signInBusy,
    false,
  )
})
