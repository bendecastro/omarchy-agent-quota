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
