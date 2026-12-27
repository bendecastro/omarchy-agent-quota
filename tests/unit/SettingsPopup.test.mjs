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

test('Settings labels the editSettingsFile button and uses Settings.editSettingsCommand', () => {
  assert.equal(english.editSettingsFile, 'Edit settings file')
  assert.match(source, /Settings\.editSettingsCommand\(/)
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
  assert.equal(Pace.color('surplus', theme, 'popup', { green: '', magenta: '', orange: '' }), '#e68e0d')
  assert.equal(Pace.color('surplus', theme, 'popup', { green: '', magenta: '#D35F5F' }), '#e68e0d')
})

test('parsePalette extracts green/color2 and magenta/color5 from colors.toml', () => {
  assert.deepEqual({ ...Pace.parsePalette('green = "#40a02b"\nmagenta = \'#ea76cb\' # comment\n') }, {
    green: '#40a02b',
    magenta: '#ea76cb',
    orange: '',
  })
  assert.deepEqual({ ...Pace.parsePalette('color2 = #8fa67a\ncolor5 = "#8f8fc4"\n') }, {
    green: '#8fa67a',
    magenta: '#8f8fc4',
    orange: '',
  })
  assert.deepEqual({ ...Pace.parsePalette('') }, { green: '', magenta: '', orange: '' })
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
  const repeaterIndex = hover.indexOf('model: root.card.rows')
  assert.ok(summaryIndex > 0, 'missing root.card.summaryText in HoverCard')
  assert.ok(summaryIndex < repeaterIndex, 'summaryText must render above cardWindows')
})

test('BarWidget wiring lint: browser commands come from sign-in effects', () => {
  const shell = readFileSync(new URL('../../ShellState.js', import.meta.url), 'utf8')
  assert.match(shell, /effect\.type === "openUrl" \|\| effect\.type === "focusBrowser"\) from\.runCommand\(effect\.cmd\)/)
  assert.match(barWidget, /function runCommand\(cmd\)\s*\{\s*Util\.execArgv\(cmd\)/)
  assert.match(barWidget, /onSignInAction: .*ShellState\.dispatchSignIn\(root, kind, payload\)/)
  assert.doesNotMatch(barWidget, /signIn(Host|Session)/)
  assert.match(barWidget, /Refresh\.clearAgent\(/)
  assert.match(barWidget, /postSignInRefreshTimer/)
  assert.match(barWidget, /resetWakeTimer/)
  assert.match(barWidget, /Refresh\.nextResetWakeMs\(/)
  assert.doesNotMatch(source, /"omarchy-launch-browser"/)
  assert.doesNotMatch(barWidget, /"omarchy-launch-browser"/)
})

test('SettingsPopup has an opening-page label', () => {
  assert.equal(english['signin.openingPage'], 'Opening sign-in page…')
})

test('BarWidget wiring lint: sign-in exit reports a translated interruption', () => {
  assert.equal(english['signin.interrupted'], 'Sign-in was interrupted. Try again.')
  assert.match(barWidget, /property string interruptedError: translations\.t\("signin\.interrupted",/)
  assert.match(barWidget, /onExited: ShellState\.dispatchSignIn\(root, "exited", \{[^}]*interruptedError: root\.interruptedError\b/)
})

test('BarWidget wiring lint: only the current host handles a save stop', () => {
  assert.match(barWidget, /id: saveProcess\s+onRunningChanged:\s*\{\s*if \(running \|\| !ShellState\.isHost\(root\)\) return/)
})

test('BarWidget wiring lint: ShellState owns widget lifetime and polling', () => {
  assert.doesNotMatch(barWidget, /Refresh(State|\.detach)/)
  assert.match(barWidget, /Component\.onCompleted: ShellState\.register\(root\)/)
  assert.match(barWidget, /Component\.onDestruction: ShellState\.detach\(root, Date\.now\(\), \{[^}]*interruptedError: root\.interruptedError\b/)
  assert.doesNotMatch(barWidget, /dispatchSignIn\((root, )?"cancel"/)
  assert.match(barWidget, /function scheduleResetWake\(\)\s*\{[^}]*!ShellState\.isHost\(root\)/)
  assert.match(barWidget, /id: reader\s+active: false/)
  assert.deepEqual(barWidget.match(/reader\.(reloadUsage|readUsage|snapshots|active = )/g), ['reader.snapshots', 'reader.active = ', 'reader.reloadUsage'],
    'only becomeHost and readRecords may touch the reader')
  assert.match(barWidget, /function readRecords\(providers, onlyAgent\)\s*\{\s*return reader\.reloadUsage\(providers, onlyAgent\)\s*\}/)
  assert.match(barWidget, /interval: 30000\s+running: false/)
  const host = barWidget.match(/function becomeHost\(\)\s*\{([^}]*)\}/)?.[1] ?? ''
  assert.match(host, /pollTimer\.start\(\)/)
  assert.match(host, /reader\.active = true\s+readRecords\(Settings\.supportedProviders, ""\)/)
  assert.match(host, /scheduleResetWake\(\)/)
  assert.match(barWidget, /function noteTick\(now\)\s*\{[^}]*graceUntil = Refresh\.wakeUntil\(lastTick, now, graceUntil, ShellState\.shared\.completed\)/)
  assert.match(barWidget, /ShellState\.tick\(Date\.now\(\)\)\s+root\.refreshUsage\(false, ""\)/)
})

test('a running drain takes the theme orange, or plain text in a theme without one', () => {
  const theme = { popups: { text: 'popup' }, warning: 'warning', urgent: 'urgent', accent: 'accent' }
  assert.equal(Pace.color('drain', theme, 'pill', Pace.parsePalette('orange = "#f29f6d"')), '#f29f6d')
  assert.equal(Pace.color('drain', theme, 'pill', Pace.parsePalette('')), 'pill')
})
