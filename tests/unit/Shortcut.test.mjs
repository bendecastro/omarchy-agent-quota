import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const shortcut = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Shortcut.js', import.meta.url), 'utf8'), shortcut)
const command = 'omarchy-shell shell toggle bc.agent-quota'
const row = (keys, arg) => `${keys}     → Sample action\texec\t${arg}\n`

test('finds only panel toggles, including quoted targets and grouped alternatives', () => {
  const records = row('F3', `echo ${command}`) + row('F4', command + '-other') +
    row('SUPER CTRL + Q', command) + row('ALT + R / F8', "omarchy-shell shell toggle 'bc.agent-quota'")
  const result = shortcut.parse(records)
  assert.deepEqual([...result.chords], ['SUPER + CTRL + Q', 'ALT + R', 'F8'])
  assert.equal(result.line, '')
})

test('every occupied subset leaves the first free suggestion or no safe setup', () => {
  const choices = ['SUPER + CTRL + Q', 'SUPER + SHIFT + Q', 'SUPER + CTRL + ALT + Q']
  for (let mask = 0; mask < 8; mask++) {
    let records = 'LEFT MOUSE BUTTON   → Drag\t\t\n'
    if (mask & 1) records += row('F5 / ctrl super + q', 'first')
    if (mask & 2) records += row('SHIFT + SUPER + Q', 'second')
    if (mask & 4) records += row('SUPER CTRL ALT + Q', 'third')
    const free = choices.find((_, i) => !(mask & (1 << i)))
    const result = shortcut.parse(records)
    if (!free) assert.equal(result, null)
    else {
      assert.equal(result.chords.length, 0)
      assert.equal(result.line, `o.bind("${free}", "Agent quota", "${command}")`)
    }
  }
})

test('unknown records invalidate the whole result, even after a match', () => {
  for (const bad of ['', 'bad', 'F3\texec\tother', 'F3 → Missing\texec',
    row('META + Q', command), row('SUPER CTRL Q', command), row('SUPER + ', command),
    row('F3', 'extra\tfield')]) {
    assert.equal(shortcut.parse(bad), null)
    if (bad) assert.equal(shortcut.parse(row('F2', command) + bad), null)
  }
})

test('all modifier subsets and permutations have one display order', () => {
  const order = ['SUPER', 'SHIFT', 'CTRL', 'ALT']
  function check(mods) {
    const keys = [...mods, 'Z'].join(' + ')
    const expected = [...order.filter(mod => mods.includes(mod)), 'Z'].join(' + ')
    assert.deepEqual([...shortcut.parse(row(keys, command)).chords], [expected])
    for (const mod of order) if (!mods.includes(mod)) check([...mods, mod])
  }
  check([])
})
