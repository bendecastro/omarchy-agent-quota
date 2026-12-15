import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const card = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Card.js', import.meta.url), 'utf8'), card)
const english = JSON.parse(readFileSync(new URL('../../i18n/en.json', import.meta.url), 'utf8'))
const t = key => english[key]

test('empty cards use the final nonblank tooltip line or the empty message', () => {
  for (const tail of ['', ' ', '\n', '\n \n\t']) {
    assert.equal(card.statusSummary({ tooltip: `Provider\n  Setup needed${tail}` }, t), 'Setup needed')
    assert.equal(card.statusSummary({ tooltip: tail }, t), 'No quota data yet')
  }
  assert.equal(card.statusSummary(null, t), 'No quota data yet')
})

test('each window uses only its own pace, even when one or both are missing', () => {
  for (const sessionPace of [null, { balanceStep: -1 }]) {
    for (const weeklyPace of [null, { balanceStep: 2 }]) {
      const snap = { sessionPace, weeklyPace }
      assert.equal(card.paceForWindow(snap, 'session'), sessionPace)
      assert.equal(card.paceForWindow(snap, 'weekly'), weeklyPace)
    }
  }
  assert.equal(card.paceForWindow(null, 'weekly'), null)
})

test('card logos fit the provider header at their optical sizes', () => {
  for (const [provider, size] of Object.entries({ codex: 14, claude: 14, gemini: 17, grok: 14, muse: 16 })) {
    assert.equal(card.iconSize(provider), size)
  }
})

test('reset credit text includes expiry only when supplied and translates both phrases', () => {
  assert.equal(card.resetCreditsText(null, t).join(''), '')
  const credits = { count: 2, expiryText: '' }
  assert.equal(card.resetCreditsText(credits, t).join(''), '⟳2 available')
  credits.expiryText = '3d4h'
  assert.equal(card.resetCreditsText(credits, t).join(''), '⟳2 available · expires in 3d4h')
  assert.equal(card.resetCreditsText(credits, (_, fallback) => fallback).join(''), '⟳2 available · expires in 3d4h')
})

for (const [reason, expected] of Object.entries({
  mild: 'On course to run out a little before the reset. Ease off.',
  severe: 'On course to run out well before the reset. Slow down or switch.',
  cooked: 'Used up. Back at 15:55.',
  hoarding: 'Well ahead of even use. Spend more or it goes unused.',
  nudge: 'Resets within the hour with quota left, and the week can take it.',
  lastDay: 'Resets within a day with quota left. Use it before then.',
  stale: 'No fresh reading for 42m. Last known: 37% left. Middle-click to refresh.',
})) test(`why: ${reason}`, () => {
  const win = { label: 'Weekly', left: 37, resetAtText: '15:55' }
  const snap = { windows: [win], stale: reason === 'stale', pillLayout: { reason, driver: win } }
  assert.equal(card.why(snap, win, '42m', t), 'Weekly: ' + expected)
})

test('failed reading offers retry instead of a balance', () => {
  assert.equal(card.statusSummary({ failed: true }, t), 'Could not read usage. Middle-click to retry.')
})

test('failed refresh explains retry only under the first last-known window', () => {
  const windows = [{ label: '5-hour', kind: 'session' }, { label: 'Weekly', kind: 'weekly' }]
  const snap = { failed: true, windows }
  assert.equal(card.why(snap, windows[0], '5m', t), '5-hour: Could not read usage. Middle-click to retry.')
  assert.equal(card.why(snap, windows[1], '5m', t), '')
})

test('record errors retain the diagnostic rather than offering retry', () => {
  for (const tooltip of ['Invalid usage record', 'Unsupported usage record']) {
    assert.equal(card.statusSummary({ error: true, tooltip }, t), tooltip)
  }
})

test('stale and failed windows prefer collector advice, keeping the last reading when dated', () => {
  const win = { label: 'Weekly', left: 37 }
  for (const failed of [false, true]) {
    for (const age of ['42m', '']) {
      for (const authHelpText of ['Open the provider app.', '']) {
        const snap = { windows: [win], stale: !failed, failed, authHelpText }
        const dated = 'No fresh reading for 42m. Last known: 37% left. '
        const expected = failed && !authHelpText ? 'Could not read usage. Middle-click to retry.'
          : (age ? dated : '') + (authHelpText || 'Middle-click to refresh.')
        assert.equal(card.why(snap, win, age, t), 'Weekly: ' + expected)
      }
    }
  }
})
