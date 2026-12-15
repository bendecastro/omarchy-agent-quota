import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const cursor = vm.createContext({})
vm.runInContext(readFileSync(new URL('./PanelCursor.js', import.meta.url), 'utf8'), cursor)

test('navigation wraps within a row and clamps the column on changing rows', () => {
  for (let width = 1; width <= 5; width++) {
    for (let next = 1; next <= 5; next++) {
      const rows = [Array.from({ length: width }, (_, i) => i), Array.from({ length: next }, (_, i) => i + 10)]
      for (let i = 0; i < width; i++) {
        assert.equal(cursor.move(rows, i, 1, 0), i === width - 1 ? 0 : i + 1)
        assert.equal(cursor.move(rows, i, -1, 0), i === 0 ? width - 1 : i - 1)
        for (const dy of [-1, 1]) assert.equal(cursor.move(rows, i, 0, dy), rows[1][Math.min(i, next - 1)])
      }
    }
  }
})

test('ChoiceRow and ChoiceButtons forward cursorRow to the actual targets', () => {
  const row = { cursorRow: 'mode', visible: true, enabled: true }
  const buttons = ['on', 'auto', 'off'].map(action => ({ ...row, action }))
  const choices = { ...row, children: buttons }
  for (const group of [choices, { ...row, children: [choices] }]) {
    assert.deepEqual(Array.from(cursor.rows([group]).flat()), buttons)
  }
})

test('only visible, enabled ordinary controls participate, in layout order without empty rows', () => {
  for (let mask = 0; mask < 256; mask++) {
    const buttons = Array.from({ length: 4 }, (_, i) => ({
      action: String(i), cursorRow: i < 2 ? 'header' : 'provider',
      visible: !!(mask & (1 << i)), enabled: !!(mask & (16 << i)),
    }))
    const rows = cursor.rows([{ children: buttons }])
    const expected = buttons.filter(b => b.visible && b.enabled)
    assert.deepEqual(Array.from(rows.flat()), expected)
    assert.equal(rows.length, new Set(expected.map(b => b.cursorRow)).size)
  }
})

test('provider identity survives a reorder; a missing action falls back within its row', () => {
  const on = { cursorRow: 'a', action: 'on' }
  const down = { cursorRow: 'a', action: 'down' }
  const other = { cursorRow: 'b', action: 'on' }
  for (const rows of [[[on, down], [other]], [[other], [on, down]]]) {
    assert.equal(cursor.target(rows, 'a', 'down'), down)
    assert.equal(cursor.target(rows, 'a', 'up'), on)
    assert.equal(cursor.target(rows, 'gone', 'on'), rows[0][0])
  }
  assert.equal(cursor.target([], 'a', 'on'), null)
})

test('moving up from the Settings tab wraps to Edit settings file', () => {
  const popup = readFileSync(new URL('./SettingsPopup.qml', import.meta.url), 'utf8')
  const settings = popup.split('id: settingsTab')[1]
  const controls = Array.from(settings.matchAll(/cursorRow: "([^"]+)"/g), ([, cursorRow]) =>
    ({ cursorRow, action: 'choice', visible: true, enabled: true }))
  const tab = { action: 'settings', cursorRow: 'header', visible: true, enabled: true }
  const rows = cursor.rows([tab, { children: controls }])
  assert.equal(cursor.move(rows, tab, 0, -1).cursorRow, 'editSettingsFile')
})

test('visible reorder arrows stay targeted at both limits but disabled arrows never activate', () => {
  const popup = readFileSync(new URL('./SettingsPopup.qml', import.meta.url), 'utf8')
  const activate = popup.match(/onActivateRequested: (.*)/)[1]
  for (const action of ['up', 'down']) for (const enabled of [false, true]) for (const visible of [false, true]) {
    let moves = 0
    const arrow = { cursorRow: 'a', action, visible, enabled, clicked: () => moves++ }
    const rows = cursor.rows([arrow])
    const cursorTarget = cursor.target(rows, 'a', action)
    assert.equal(cursorTarget, visible ? arrow : null)
    vm.runInNewContext(activate, { root: { cursorTarget } })
    assert.equal(moves, Number(visible && enabled))
  }
})

test('vertical moves keep common actions even when a provider lacks arrows', () => {
  const codex = ['up', 'down', 'on', 'auto', 'off'].map((action, x) => ({ action, x }))
  const grok = ['on', 'auto', 'off'].map((action, x) => ({ action, x }))
  for (const [from, to] of [[codex, grok], [grok, codex]]) {
    for (const button of from.filter(b => to.some(t => t.action === b.action))) {
      for (const dy of [-1, 1]) {
        assert.equal(cursor.move([from, to], button, 0, dy, button, item => item.x).action, button.action)
      }
    }
  }
})

test('without a matching action, vertical moves minimize distance to the preferred centre', () => {
  const logo = [{ action: 'left', x: 120 }, { action: 'center', x: 180 }]
  for (let x = 0; x <= 240; x++) {
    const auto = { action: 'auto', x }
    const next = cursor.move([[auto], logo], auto, 0, 1, auto, item => item.x)
    assert.equal(Math.abs(next.x - x), Math.min(...logo.map(item => Math.abs(item.x - x))))
  }
})

test('crossing a toggle keeps the original action and centre for later rows', () => {
  const popup = readFileSync(new URL('./SettingsPopup.qml', import.meta.url), 'utf8')
  const handler = popup.match(/onMoveRequested: ([\s\S]*?\n    })/)[1]
  const provider = ['up', 'down', 'on', 'auto', 'off'].map((action, i) => ({ action, x: i * 50 }))
  const toggle = { action: 'toggle', x: 40 }
  const session = ['full', 'bar', 'off'].map((action, i) => ({ action, x: 100 + i * 50 }))
  const root = {
    cursorRows: [provider, [toggle], session], cursorTarget: provider[3], cursorGoal: null,
    centerX: item => item.x,
    pointCursor(item, goal) { this.cursorTarget = item; this.cursorGoal = goal },
  }
  const move = vm.runInNewContext(`(${handler})`, { root, PanelCursor: cursor })
  move(0, 1)
  assert.equal(root.cursorTarget, toggle)
  move(0, 1)
  assert.equal(root.cursorTarget, session[1])
  move(0, -1)
  move(0, -1)
  assert.equal(root.cursorTarget, provider[3])
  move(1, 0)
  move(0, 1)
  move(0, 1)
  assert.equal(root.cursorTarget, session[2])
})

test('toggling Pace bars keeps the Banked reset credits delegate next in the same model', () => {
  const popup = readFileSync(new URL('./SettingsPopup.qml', import.meta.url), 'utf8')
  const model = popup.match(/readonly property var displayOptions: (\[[^]*?\n  \])/)[1]
  for (const showPace of [true, false]) for (const showResetCredits of [true, false]) {
    const root = { showPace, showResetCredits }
    const context = vm.createContext({ root })
    const options = () => vm.runInContext(model, context)
    const before = options()
    root.showPace = !showPace
    const after = options()
    assert.deepEqual(after, before,
      'changing a switch must not rebuild the Repeater model')
    const rows = after.map(({ key }) => [{ cursorRow: key, action: 'toggle' }])
    const pace = cursor.target(rows, 'showPace', 'toggle')
    assert.equal(cursor.move(rows, pace, 0, 1).cursorRow, 'showResetCredits')
  }
})

const panel = {
  activeTab: 'settings', orderedProviders: ['b', 'a', 'c'], enabledProviders: ['b', 'a'],
  modeChoices: ['on', 'auto', 'off'].map(value => ({ value })),
  displayOptions: [{ key: 'showPace' }, { key: 'showResetCredits' }],
  settings: [{ row: 'sessionMode', choices: [{ value: 'full' }, { value: 'bar' }] }],
}

test('layout follows nested provider and setting choices and current display options', () => {
  for (const displayOptions of [panel.displayOptions, panel.displayOptions.slice(1), []]) {
    const rows = cursor.layout({ ...panel, displayOptions })
    assert.deepEqual(Array.from(rows, line => line[0].row), [
      'header', 'b', 'a', 'c', ...displayOptions.map(option => option.key), 'sessionMode', 'editSettingsFile',
    ])
    assert.equal(rows[3].map(item => item.action).join(), 'on,auto,off')
    assert.equal(rows.at(-2).map(item => item.action).join(), 'full,bar')
  }
})

test('only reorder arrows remain navigable when disabled, at either limit', () => {
  for (let count = 0; count <= panel.orderedProviders.length; count++) {
    const enabledProviders = panel.orderedProviders.slice(0, count)
    const [header, ...rows] = cursor.layout({ ...panel, enabledProviders })
    assert.equal(header.some(item => item.action === 'refresh'), count > 0)
    panel.orderedProviders.forEach((id, i) => {
      const arrows = rows[i].slice(0, -3)
      assert.deepEqual(Array.from(arrows, a => [a.action, a.enabled, a.keepWhenDisabled]),
        count > 1 && i < count ? [['up', i > 0, true], ['down', i < count - 1, true]] : [])
    })
  }
})

test('Overview has only header controls', () => {
  const rows = cursor.layout({ ...panel, activeTab: 'overview' })
  assert.deepEqual(Array.from(rows.flat(), item => item.action), ['overview', 'settings', 'refresh'])
})
