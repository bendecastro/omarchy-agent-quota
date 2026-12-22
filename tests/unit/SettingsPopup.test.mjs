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

test('Overview and hover omit numeric pace and hourly rates', () => {
  assert.doesNotMatch(hover + source, /deltaPercent|affordablePerHour|fairSharePerHour|%\/h/)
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

test('HoverCard omits permanent click-hint tutorial and renders summaryText before cardWindows', () => {
  assert.equal(english['hover.hint'], undefined)
  assert.doesNotMatch(hover, /hover\.hint/)
  assert.doesNotMatch(hover, /Card\.blocker/)
  const summaryIndex = hover.indexOf('root.card.summaryText')
  const repeaterIndex = hover.indexOf('model: root.card.windows')
  assert.ok(summaryIndex > 0, 'missing root.card.summaryText in HoverCard')
  assert.ok(summaryIndex < repeaterIndex, 'summaryText must render above cardWindows')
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
