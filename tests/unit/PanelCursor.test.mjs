import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const cursor = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../PanelCursor.js', import.meta.url), 'utf8'), cursor)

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

test('provider identity survives a reorder; a missing action falls back within its row', () => {
  const on = { row: 'a', action: 'on' }
  const down = { row: 'a', action: 'down' }
  const other = { row: 'b', action: 'on' }
  for (const rows of [[[on, down], [other]], [[other], [on, down]]]) {
    assert.equal(cursor.target(rows, 'a', 'down'), down)
    assert.equal(cursor.target(rows, 'a', 'up'), on)
    assert.equal(cursor.target(rows, 'gone', 'on'), rows[0][0])
  }
  assert.equal(cursor.target([], 'a', 'on'), null)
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

const panel = {
  activeTab: 'settings', orderedProviders: ['b', 'a', 'c'], enabledProviders: ['b', 'a'],
  modeChoices: ['on', 'auto', 'off'].map(value => ({ value })),
  displayOptions: [{ key: 'firstOption' }, { key: 'showResetCredits' }],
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
    assert.equal(header.at(-1).action, 'overview')
    panel.orderedProviders.forEach((id, i) => {
      const arrows = rows[i].slice(0, -3)
      assert.deepEqual(Array.from(arrows, a => [a.action, a.enabled, a.keepWhenDisabled]),
        count > 1 && i < count ? [['up', i > 0, true], ['down', i < count - 1, true]] : [])
    })
  }
})

test('Overview has refresh/settings header and per-provider refresh rows, or emptySettings when none enabled', () => {
  const rows = cursor.layout({ ...panel, activeTab: 'overview' })
  assert.deepEqual(Array.from(rows, line => Array.from(line, item => `${item.row}/${item.action}`)), [
    ['header/refresh', 'header/settings'],
    ['b/refresh'],
    ['a/refresh'],
  ])
  const empty = cursor.layout({ ...panel, activeTab: 'overview', enabledProviders: [] })
  assert.deepEqual(Array.from(empty, line => Array.from(line, item => `${item.row}/${item.action}`)), [
    ['header/settings'],
    ['emptySettings/settings'],
  ])
  const withSetup = cursor.layout({ ...panel, activeTab: 'overview', setupProviders: ['a'] })
  assert.deepEqual(Array.from(withSetup, line => Array.from(line, item => `${item.row}/${item.action}`)), [
    ['header/refresh', 'header/settings'],
    ['b/refresh'],
    ['a/refresh'],
    ['a:setup/setup'],
  ])
  for (const dy of [-1, 1]) {
    let position = { row: 'header', action: 'settings' }
    for (let i = 0; i < withSetup.length; i++) {
      position = cursor.next({ rows: withSetup, cursor: position }, { dx: 0, dy })
    }
    assert.deepEqual([position.row, position.action], ['header', 'settings'])
  }
})

test('signin tab returns header cancel followed by active sign-in actions', () => {
  const rows = cursor.layout({ ...panel, activeTab: 'signin', signInActions: ['paste', 'reopen'] })
  assert.deepEqual(Array.from(rows, line => Array.from(line, item => `${item.row}/${item.action}`)), [
    ['header/cancel'],
    ['signin:paste/paste'],
    ['signin:reopen/reopen'],
  ])
  const empty = cursor.layout({ ...panel, activeTab: 'signin', signInActions: [] })
  assert.deepEqual(Array.from(empty, line => Array.from(line, item => `${item.row}/${item.action}`)), [
    ['header/cancel'],
  ])
})

test('vertical moves remember action and centre across toggles until a horizontal move', () => {
  const rows = cursor.layout(panel)
  const centerX = item => ({ auto: 150, toggle: 40, full: 100, bar: 150, off: 200 })[item.action]
  let position = { row: 'c', action: 'auto' }
  function step(dx, dy) {
    position = cursor.next({ rows, cursor: position, centerX }, { dx, dy })
    return [position.row, position.action]
  }
  assert.deepEqual(step(0, 1), ['firstOption', 'toggle'])
  step(0, 1)
  assert.deepEqual(step(0, 1), ['sessionMode', 'bar'])
  step(0, -1)
  step(0, -1)
  assert.deepEqual(step(0, -1), ['c', 'auto'])
  step(1, 0)
  assert.deepEqual(step(0, -1), ['a', 'off'])
})

test('pointing at the Overview button clears the goal and Up wraps to Edit settings file', () => {
  const rows = cursor.layout(panel)
  const state = { rows, cursor: { row: 'a', action: 'down', goal: { action: 'auto' } } }
  const cursorAtTab = cursor.next(state, { row: 'header', action: 'overview' })
  assert.deepEqual({ ...cursorAtTab }, { row: 'header', action: 'overview', goal: null })
  const edit = cursor.next({ rows, cursor: cursorAtTab }, { dx: 0, dy: -1 })
  assert.equal(edit.row, 'editSettingsFile')
})

test('a full vertical circuit returns to every starting control in either direction', () => {
  const rows = cursor.layout(panel)
  for (const { row, action } of rows.flat()) {
    for (const dy of [-1, 1]) {
      let position = { row, action }
      for (let i = 0; i < rows.length; i++) {
        position = cursor.next({ rows, cursor: position }, { dx: 0, dy })
      }
      assert.deepEqual([position.row, position.action], [row, action])
    }
  }
})
