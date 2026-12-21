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
    assert.equal(card.statusSummary({ tooltip: tail }, t), 'No quota data yet. Run the agent or refresh to start tracking.')
  }
  assert.equal(card.statusSummary(null, t), 'No quota data yet. Run the agent or refresh to start tracking.')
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

test('healthy windows omit pace-advice lines while stale readings explain refresh', () => {
  const win = { label: 'Weekly', left: 37, resetAtText: '15:55' }
  for (const reason of ['', 'severe', 'mild', 'cooked', 'hoarding', 'nudge']) {
    const snap = { windows: [win], pillLayout: { reason, driver: win } }
    assert.equal(card.why(snap, win, '42m', t), '')
  }
  const staleSnap = { windows: [win], stale: true, pillLayout: { reason: 'stale', driver: win } }
  assert.equal(card.why(staleSnap, win, '42m', t), 'Weekly: No fresh reading for 42m. Last known: 37% left. Refresh to update.')
})

test('failed and stale summaries prefer collector advice over retry fallback', () => {
  assert.equal(card.statusSummary({ failed: true }, t), 'Could not read usage. Refresh to retry.')
  assert.equal(card.statusSummary({ stale: true }, t), 'Refresh to update.')
  assert.equal(card.statusSummary({ failed: true, authHelpText: 'Open the provider app.' }, t), 'Open the provider app.')
  assert.equal(card.statusSummary({ stale: true, authHelpText: 'Open the provider app.' }, t), 'Open the provider app.')
})

test('failed refresh explains retry only under the first last-known window', () => {
  const windows = [{ label: '5-hour', kind: 'session' }, { label: 'Weekly', kind: 'weekly' }]
  const snap = { failed: true, windows }
  assert.equal(card.why(snap, windows[0], '5m', t), '5-hour: Could not read usage. Refresh to retry.')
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
        const expected = failed && !authHelpText ? 'Could not read usage. Refresh to retry.'
          : (age ? dated : '') + (authHelpText || 'Refresh to update.')
        assert.equal(card.why(snap, win, age, t), 'Weekly: ' + expected)
      }
    }
  }
})

test('blocker returns empty for healthy readings, driver why with windows, and statusSummary without', () => {
  const win = { label: 'Weekly', left: 37 }
  assert.equal(card.blocker(null, '3m', t), '')
  assert.equal(card.blocker({ windows: [win] }, '3m', t), '')
  assert.equal(card.blocker({ windows: [win], stale: true }, '42m', t),
    'Weekly: No fresh reading for 42m. Last known: 37% left. Refresh to update.')
  assert.equal(card.blocker({ windows: [win], failed: true, authHelpText: 'Open the provider app.' }, '12m', t),
    'Weekly: No fresh reading for 12m. Last known: 37% left. Open the provider app.')
  assert.equal(card.blocker({ windows: [], failed: true }, '12m', t), 'Could not read usage. Refresh to retry.')
  assert.equal(card.blocker({ windows: [], stale: true, authHelpText: 'Sign in again.' }, '12m', t), 'Sign in again.')
})

test('isDriver marks only the Auto window whose reason made the pill appear', () => {
  const driverReasons = ['hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']
  const reasons = ['', ...driverReasons, 'stale', 'failed', 'error']
  const driver = { kind: 'session', index: 0 }
  const windows = [
    { win: { kind: 'session', index: 0 }, matches: true },
    { win: { kind: 'weekly', index: 0 }, matches: false },
    { win: { kind: 'session', index: 1 }, matches: false },
  ]
  for (const reason of reasons) {
    for (const isAuto of [true, false]) {
      for (const shown of [true, false]) {
        for (const { win, matches } of windows) {
          const snap = { pillLayout: { reason, driver, shown } }
          const expected = driverReasons.includes(reason) && isAuto && shown && matches
          assert.equal(card.isDriver(snap, win, isAuto), expected, JSON.stringify({ reason, isAuto, shown, win }))
        }
      }
    }
  }
  const win = { kind: 'session', index: 0 }
  assert.equal(card.isDriver(null, win, true), false)
  assert.equal(card.isDriver({}, win, true), false)
  assert.equal(card.isDriver({ pillLayout: { reason: 'cooked', driver: null, shown: true } }, win, true), false)
})

test('isBlocked marks only non-stale, non-failed windows flagged blockedByWeekly', () => {
  for (const snap of [null, {}, { stale: true }, { failed: true }, { stale: false, failed: false }]) {
    for (const blockedByWeekly of [undefined, false, true]) {
      const win = blockedByWeekly === undefined ? {} : { blockedByWeekly }
      const expected = !!(snap && !snap.stale && !snap.failed && blockedByWeekly)
      assert.equal(card.isBlocked(snap, win), expected, JSON.stringify({ snap, win }))
    }
  }
  assert.equal(card.isBlocked({}, null), false)
})
