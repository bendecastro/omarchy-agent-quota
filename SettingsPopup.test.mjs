import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('./SettingsPopup.qml', import.meta.url), 'utf8')
const english = JSON.parse(readFileSync(new URL('./i18n/en.json', import.meta.url), 'utf8'))

const Pace = vm.createContext({})
vm.runInContext(readFileSync(new URL('./Pace.js', import.meta.url), 'utf8'), Pace)
const hover = readFileSync(new URL('./HoverCard.qml', import.meta.url), 'utf8')

test('Hover omits numeric pace and hourly rates', () => {
  assert.doesNotMatch(hover, /deltaPercent|affordablePerHour|fairSharePerHour|%\/h/)
})

test('Overview and hover labels follow measured balance steps unless quota is exhausted', () => {
  for (const strings of [null, { t: key => english[key] }]) {
    const popup = vm.createContext({ strings, Pace })
    popup.root = popup
    vm.runInContext(source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm).join('\n'), popup)
    const binding = hover.match(/text: (Pace\.label\(.*\))/)[1]
    function hoverLabel(left, winPace) {
      popup.winCard = { modelData: { left }, winPace }
      return vm.runInContext(binding, popup)
    }
    const labels = ['Tokenmaxxing', 'Vibecoding', 'On pace', 'Slacking', 'Hoarding']
    for (const [index, label] of labels.entries()) {
      const pace = { balanceStep: index - 2, hasBalanceStep: true, deltaPercent: 0.1 }
      assert.equal(hoverLabel(50, pace), label)
      assert.equal(hoverLabel(0, pace), 'Cooked')
      assert.equal(popup.paceLabel(50, pace, false), label)
      assert.equal(popup.paceLabel(0, pace, false), 'Cooked')
    }
    assert.equal(hoverLabel(0, null), 'Cooked')
    assert.equal(hoverLabel(50, null), '')
    assert.equal(popup.paceLabel(0, null, false), 'Cooked')
    assert.equal(popup.paceLabel(50, null, false), '')
    const legacy = { balanceStep: 0, hasBalanceStep: false, affordablePerHour: 1.234 }
    assert.equal(hoverLabel(50, legacy), '')
    assert.equal(popup.paceLabel(50, legacy, true), '1.23%/h')
    assert.equal(popup.paceLabel(50, legacy, false), '1.2%/h')
    assert.equal(popup.paceLabel(50, { ...legacy, affordablePerHour: null }, false), '')
  }
})

test('Settings ends with a cursor button that opens shell.json and closes the panel', () => {
  const settings = source.split('id: settingsTab')[1]
  const button = settings.match(/CursorButton \{\s+cursorRow: "editSettingsFile"[^]*?onClicked: \{([^]*?)\}/)
  assert.ok(button, 'missing Edit settings file cursor row')
  assert.ok(button.index > settings.indexOf('cursorRow: "iconPosition"'))
  assert.equal(english[button[0].match(/text: root.t\("([^"]+)"/)[1]], 'Edit settings file')
  const calls = []
  vm.runInNewContext(button[1], {
    Quickshell: { env: key => ({ HOME: '/home/example user' })[key] },
    Util: { execArgv: args => calls.push([...args]) },
    root: { close: () => calls.push('close') },
  })
  assert.deepEqual(calls, [['omarchy-launch-editor', '/home/example user/.config/omarchy/shell.json'], 'close'])
})

test('hover and click both move the cursor; leaving keeps it in place', () => {
  const button = source.split('component CursorButton: Button {')[1].split('Rectangle {')[0]
  const root = vm.createContext({})
  const control = { cursorRow: 'mode', action: 'auto' }
  const context = Object.assign(root, { root, control })
  const move = source.match(/^  function pointCursor[^]*?^  }/m)
  assert.ok(move)
  vm.runInContext(move[0], context)
  const hover = vm.runInContext(button.match(/onHovered: (.*)/)[1], context)
  hover(false)
  assert.deepEqual(root.cursorRow, undefined)
  hover(true)
  assert.equal(root.cursorRow, 'mode')
  assert.equal(root.cursorAction, 'auto')
  control.action = 'off'
  vm.runInContext(button.match(/onClicked: (.*)/)[1], context)
  assert.equal(root.cursorAction, 'off')
})
