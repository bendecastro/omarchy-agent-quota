import { test } from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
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
  const host = barWidget.match(/function becomeHost\(\)\s*\{([^]*?)\n  \}/)?.[1] ?? ''
  assert.match(host, /pollTimer\.start\(\)/)
  assert.match(host, /reader\.active = true\s+readRecords\(Settings\.supportedProviders, ""\)/)
  assert.match(host, /scheduleResetWake\(\)/)
  assert.match(barWidget, /function noteTick\(now\)\s*\{[^}]*graceUntil = Refresh\.wakeUntil\(lastTick, now, graceUntil, ShellState\.shared\.completed\)/)
  assert.match(barWidget, /ShellState\.tick\(now\)\s+root\.refreshUsage\(false, "", false, wake\)/)
})

test('a running drain takes the theme orange, or plain text in a theme without one', () => {
  const theme = { popups: { text: 'popup' }, warning: 'warning', urgent: 'urgent', accent: 'accent' }
  assert.equal(Pace.color('drain', theme, 'pill', Pace.parsePalette('orange = "#f29f6d"')), '#f29f6d')
  assert.equal(Pace.color('drain', theme, 'pill', Pace.parsePalette('')), 'pill')
})

test('quota colours reach 4.5:1 on light cards and pills without changing passing colours or dark themes', () => {
  const rgb = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16))
  function luminance(hex) {
    const [r, g, b] = rgb(hex).map(n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b
  }
  function contrast(a, b) {
    const ratio = (luminance(a) + .05) / (luminance(b) + .05)
    return Math.max(ratio, 1 / ratio)
  }
  const themes = globSync('/usr/share/omarchy/themes/*/colors.toml').map(path => {
    const text = readFileSync(path, 'utf8')
    return Object.fromEntries([...text.matchAll(/^(\w+)\s*=\s*"([^"]+)"/gm)].map(([, key, value]) => [key, value]))
  })
  // Also exercise both modes on CI without an Omarchy installation.
  for (const mode of ['light', 'dark']) themes.push({ mode, background: mode === 'light' ? '#ffffff' : '#101010',
    foreground: '#666666', yellow: '#ffc000', green: '#008000', magenta: '#F088FF', red: '#fe0000', orange: '#ff8000' })
  for (const palette of themes) for (const alpha of [0, .07, .13]) {
    const { background, foreground, mode, green, magenta, yellow, red, orange } = palette
    const fill = rgb(background).map((n, i) => Math.round(n * (1 - alpha) + rgb(foreground)[i] * alpha))
    const surface = '#' + fill.map(n => n.toString(16).padStart(2, '0')).join('')
    const theme = { warning: yellow, urgent: red, accent: palette.accent, popups: { background, text: foreground } }
    for (const [role, original] of Object.entries({ warning: yellow, onPace: green, surplus: magenta === red ? palette.accent : magenta, urgent: red, drain: orange || foreground })) {
      const color = Pace.color(role, theme, foreground, palette, alpha ? surface : undefined)
      if (mode === 'dark' || ['urgent', 'drain'].includes(role) || contrast(original, surface) >= 4.5) {
        assert.equal(color, original)
      } else {
        assert.ok(contrast(color, surface) >= 4.5, `${role}: ${color} against ${surface}`)
        const scale = Math.max(...rgb(color)) / Math.max(...rgb(original))
        assert.ok(scale > 0 && scale < 1)
        rgb(color).forEach((value, i) => assert.ok(Math.abs(value - rgb(original)[i] * scale) <= 1))
      }
    }
  }
})
