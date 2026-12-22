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

test('BarWidget wiring lint: browser commands come from sign-in effects', () => {
  assert.match(barWidget, /"openUrl"/)
  assert.match(barWidget, /"focusBrowser"/)
  assert.match(barWidget, /Util\.execArgv\(effect\.cmd\)/)
  assert.match(barWidget, /RefreshState\.publishSignIn\(/)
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
