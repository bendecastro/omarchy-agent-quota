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
