import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const card = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Card.js', import.meta.url), 'utf8'), card)
const pace = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Pace.js', import.meta.url), 'utf8'), pace)
const usage = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../Usage.js', import.meta.url), 'utf8'), usage)
const english = JSON.parse(readFileSync(new URL('../../i18n/en.json', import.meta.url), 'utf8'))
const t = (key, fallback) => english[key] ?? fallback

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
        const expected = failed
          ? (authHelpText ? 'Could not read usage. ' + authHelpText : 'Could not read usage. Refresh to retry.')
          : (age ? dated : '') + (authHelpText || 'Refresh to update.')
        assert.equal(card.why(snap, win, age, t), 'Weekly: ' + expected)
      }
    }
  }
})

test('blocker returns empty for healthy readings, primaryWindow why with windows, and statusSummary without', () => {
  const win = { label: 'Weekly', left: 37 }
  const session = { label: '5-hour', kind: 'session', left: 83 }
  const cookedWeek = { label: 'Weekly', kind: 'weekly', left: 0 }
  assert.equal(card.blocker(null, '3m', t), '')
  assert.equal(card.blocker({ windows: [win] }, '3m', t), '')
  assert.equal(card.blocker({ windows: [win], stale: true }, '42m', t),
    'Weekly: No fresh reading for 42m. Last known: 37% left. Refresh to update.')
  assert.equal(card.blocker({ windows: [win], failed: true, authHelpText: 'Open the provider app.' }, '12m', t),
    'Weekly: Could not read usage. Open the provider app.')
  assert.equal(card.blocker({ windows: [session, cookedWeek], failed: true }, '5m', t),
    'Weekly: Could not read usage. Refresh to retry.')
  assert.equal(card.blocker({ windows: [session, cookedWeek], stale: true }, '42m', t),
    'Weekly: No fresh reading for 42m. Last known: 0% left. Refresh to update.')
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

test('isCalmPercent softens only fresh, non-driver, plain-colour calm windows', () => {
  const fresh = { stale: false, failed: false }
  const baseWin = { kind: 'weekly', index: 0, left: 73, color: '', nudge: false, blockedByWeekly: false, pace: { balanceStep: 0 } }

  // Calm cases: On pace (0), Slacking (1), Grounded (blockedByWeekly), or pace: null.
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, pace: { balanceStep: 0 } }, true), true)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, pace: { balanceStep: 1 } }, true), true)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, left: 15, blockedByWeekly: true, pace: null }, true), true)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, pace: null }, false), true)

  // Non-calm cases: null snap/win, stale, failed, 0% left, alert colours, nudge, Auto driver, actionable steps (-2, -1, 2).
  assert.equal(card.isCalmPercent(null, baseWin, true), false)
  assert.equal(card.isCalmPercent(fresh, null, true), false)
  assert.equal(card.isCalmPercent({ stale: true, failed: false }, baseWin, true), false)
  assert.equal(card.isCalmPercent({ stale: false, failed: true }, baseWin, true), false)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, left: 0 }, true), false)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, color: 'warning' }, true), false)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, color: 'urgent' }, true), false)
  assert.equal(card.isCalmPercent(fresh, { ...baseWin, nudge: true }, true), false)
  for (const step of [-2, -1, 2]) {
    assert.equal(card.isCalmPercent(fresh, { ...baseWin, pace: { balanceStep: step } }, true), false, `step ${step}`)
  }
  const driverSnap = { ...fresh, pillLayout: { reason: 'low', driver: { kind: 'weekly', index: 0 }, shown: true } }
  assert.equal(card.isCalmPercent(driverSnap, baseWin, true), false)
  // Pinned (not Auto) is not a driver.
  assert.equal(card.isCalmPercent(driverSnap, baseWin, false), true)
})

test('setupAction distinguishes lapsed sign-in from first-time setup', () => {
  assert.equal(card.setupAction(null), '')
  assert.equal(card.setupAction({ setup: false, reauth: false }), '')
  assert.equal(card.setupAction({ setup: true, reauth: false }), 'setup')
  assert.equal(card.setupAction({ setup: true, reauth: true }), 'reauth')
  assert.equal(card.setupAction({ setup: false, reauth: true }), 'reauth')
  assert.equal(card.setupAction({ error: true, setup: true, reauth: true }), '')
})

test('Card.present hides windows and extraLines on error snapshots including scoped-only errors', () => {
  const baseOpts = { isAuto: false, age: '', t, paceLabel: pace.label }
  const scopedOnly = {
    error: true,
    tooltip: 'Invalid usage record',
    windows: [],
    extraLines: [{ text: 'Fable Weekly — 0% left', exhausted: true }],
  }
  const withWindows = {
    error: true,
    tooltip: 'Unsupported usage record',
    windows: [{ kind: 'weekly', index: 0, label: 'Weekly', left: 50, color: '', resetText: '3d', resetAtText: 'Mon, 12:00', pace: null }],
    extraLines: [{ text: 'Spark Weekly — 0% left', exhausted: true }],
  }
  for (const overview of [false, true]) {
    for (const snap of [scopedOnly, withWindows]) {
      const view = card.present(snap, { ...baseOpts, overview })
      assert.equal(view.degraded, false)
      assert.equal(view.setupAction, '')
      assert.equal(view.windows.length, 0)
      assert.equal(view.extraLines.length, 0)
      assert.equal(view.summaryText, snap.tooltip)
    }
  }
})

test('Card.present maps structured extraLines with urgency and degradation opacity', () => {
  const extraLines = [
    { text: 'Fable Weekly — 0% left', exhausted: true },
    { text: 'Spark Weekly — 65% left, resets in 3d12h', exhausted: false },
  ]
  const healthy = card.present({ stale: false, failed: false, error: false, windows: [], extraLines }, {
    isAuto: false, overview: false, age: '', t, paceLabel: pace.label,
  })
  assert.deepEqual(
    healthy.extraLines.map(l => ({ ...l })),
    [
      { text: extraLines[0].text, exhausted: true, colorRole: 'urgent', opacity: 1.0 },
      { text: extraLines[1].text, exhausted: false, colorRole: '', opacity: 0.65 },
    ],
  )
  for (const flags of [{ stale: true, failed: false }, { stale: false, failed: true }]) {
    const degraded = card.present({ ...flags, error: false, windows: [], extraLines }, {
      isAuto: false, overview: true, age: '20m', t, paceLabel: pace.label,
    })
    assert.equal(degraded.degraded, true)
    assert.deepEqual(
      degraded.extraLines.map(l => ({ ...l })),
      [
        { text: extraLines[0].text, exhausted: true, colorRole: 'urgent', opacity: 0.6 },
        { text: extraLines[1].text, exhausted: false, colorRole: '', opacity: 0.6 },
      ],
    )
  }
})

test('Card.present matches HoverCard and Overview per-surface parity across driver, calm, Grounded, and Cooked', () => {
  const sessionBlocked = {
    kind: 'session', index: 0, label: '5-hour', left: 83, color: '',
    resetText: '3h30', resetAtText: '15:30', pace: null, blockedByWeekly: true, nudge: false,
  }
  const weeklyCooked = {
    kind: 'weekly', index: 0, label: 'Weekly', left: 0, color: 'urgent',
    resetText: '7h22', resetAtText: '19:22', pace: { balanceStep: -2, color: 'urgent' }, blockedByWeekly: false, nudge: false,
  }
  const blockedSnap = {
    stale: false, failed: false, error: false,
    windows: [sessionBlocked, weeklyCooked],
    pillLayout: { shown: true, reason: 'cooked', driver: { kind: 'weekly', index: 0 } },
    resetCredits: { count: 2, expiryText: '3d', expiryColor: 'warning' },
  }

  const hoverBlocked = card.present(blockedSnap, { isAuto: true, overview: false, age: '', t, paceLabel: pace.label })
  assert.equal(hoverBlocked.degraded, false)
  assert.equal(hoverBlocked.summaryText, '')
  assert.deepEqual({ ...hoverBlocked.credits }, {
    visible: true, prefix: '⟳2 available', separator: ' · expires in ', expiry: '3d',
    expiryColorRole: 'warning', fullText: '⟳2 available · expires in 3d',
  })
  assert.equal(hoverBlocked.windows[0].paceLabel, 'Grounded')
  assert.equal(hoverBlocked.windows[0].blocked, true)
  assert.equal(hoverBlocked.windows[0].dimmed, true)
  assert.equal(hoverBlocked.windows[0].labelOpacity, 1.0)
  assert.equal(hoverBlocked.windows[0].labelBold, false)
  assert.equal(hoverBlocked.windows[0].percentOpacity, 1.0)
  assert.equal(hoverBlocked.windows[0].percentBold, true)
  assert.equal(hoverBlocked.windows[0].paceVisible, false)
  assert.equal(hoverBlocked.windows[0].paceGaugeOpacity, 1.0)
  assert.equal(hoverBlocked.windows[0].paceLabelOpacity, 1.0)
  assert.equal(hoverBlocked.windows[0].paceLabelVisible, true)
  assert.equal(hoverBlocked.windows[0].resetOpacity, 0.85)
  assert.equal(hoverBlocked.windows[1].driver, true)
  assert.equal(hoverBlocked.windows[1].labelBold, true)
  assert.equal(hoverBlocked.windows[1].labelOpacity, 1.0)
  assert.equal(hoverBlocked.windows[1].dimmed, false)
  assert.equal(hoverBlocked.windows[1].resetOpacity, 0.65)

  const overBlocked = card.present(blockedSnap, { isAuto: true, overview: true, age: '', t, paceLabel: pace.label })
  assert.equal(overBlocked.windows[0].paceLabel, 'Grounded')
  assert.equal(overBlocked.windows[0].blocked, true)
  assert.equal(overBlocked.windows[0].dimmed, true)
  assert.equal(overBlocked.windows[0].labelOpacity, 1.0)
  assert.equal(overBlocked.windows[0].labelBold, false)
  assert.equal(overBlocked.windows[0].percentOpacity, 1.0)
  assert.equal(overBlocked.windows[0].percentBold, false)
  assert.equal(overBlocked.windows[0].paceVisible, true)
  assert.equal(overBlocked.windows[0].paceGaugeOpacity, 0)
  assert.equal(overBlocked.windows[0].paceLabelOpacity, 1.0)
  assert.equal(overBlocked.windows[0].paceLabelVisible, true)
  assert.equal(overBlocked.windows[0].resetOpacity, 0.85)
  assert.equal(overBlocked.windows[1].driver, true)
  assert.equal(overBlocked.windows[1].labelBold, true)
  assert.equal(overBlocked.windows[1].labelOpacity, 1.0)
  assert.equal(overBlocked.windows[1].percentOpacity, 1.0)
  assert.equal(overBlocked.windows[1].percentBold, true)
  assert.equal(overBlocked.windows[1].resetOpacity, 0.7)

  // With a non-blocked driver, Hover dims only the non-driver label to 0.65; Overview dims to 0.72.
  const driverSnap = {
    stale: false, failed: false, error: false,
    windows: [
      { kind: 'session', index: 0, label: '5-hour', left: 55, color: '', resetText: '2h', resetAtText: '14:00', pace: { balanceStep: -1, color: 'warning' }, blockedByWeekly: false, nudge: false },
      { kind: 'weekly', index: 0, label: 'Weekly', left: 65, color: '', resetText: '3d12h', resetAtText: 'Mon, 12:00', pace: { balanceStep: 1, color: '' }, blockedByWeekly: false, nudge: false },
    ],
    pillLayout: { shown: true, reason: 'mild', driver: { kind: 'session', index: 0 } },
  }
  const hoverDriver = card.present(driverSnap, { isAuto: true, overview: false, age: '', t, paceLabel: pace.label })
  assert.equal(hoverDriver.windows[0].labelBold, true)
  assert.equal(hoverDriver.windows[0].labelOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].labelBold, false)
  assert.equal(hoverDriver.windows[1].labelOpacity, 0.65)
  assert.equal(hoverDriver.windows[1].percentOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].percentBold, true)
  assert.equal(hoverDriver.windows[1].paceGaugeOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].paceLabelOpacity, 1.0)

  const overDriver = card.present(driverSnap, { isAuto: true, overview: true, age: '', t, paceLabel: pace.label })
  assert.equal(overDriver.windows[1].calmPercent, true)
  assert.equal(overDriver.windows[1].labelOpacity, 0.72)
  assert.equal(overDriver.windows[1].labelBold, false)
  assert.equal(overDriver.windows[1].percentOpacity, 0.72)
  assert.equal(overDriver.windows[1].percentBold, false)
  assert.equal(overDriver.windows[1].paceGaugeOpacity, 0.72)
  assert.equal(overDriver.windows[1].paceLabelOpacity, 0.72)

  // With no driver, Hover keeps all non-blocked labels bold at 1.0.
  const hoverPinned = card.present(driverSnap, { isAuto: false, overview: false, age: '', t, paceLabel: pace.label })
  assert.equal(hoverPinned.windows[0].labelBold, true)
  assert.equal(hoverPinned.windows[1].labelBold, true)
  assert.equal(hoverPinned.windows[1].labelOpacity, 1.0)

  // Stale/Cooked card falls back to window color when pace is null, and aligns Overview paceLabelVisible.
  const staleCooked = {
    stale: true, failed: false, error: false,
    windows: [
      { kind: 'session', index: 0, label: '5-hour', left: 50, color: '', resetText: '2h', resetAtText: '14:00', pace: null },
      { kind: 'weekly', index: 0, label: 'Weekly', left: 0, color: 'urgent', resetText: '1d', resetAtText: 'Fri, 12:00', pace: null },
    ],
  }
  const hoverStale = card.present(staleCooked, { isAuto: false, overview: false, age: '42m', t, paceLabel: pace.label })
  assert.equal(hoverStale.degraded, true)
  assert.equal(hoverStale.summaryText, 'Weekly: No fresh reading for 42m. Last known: 0% left. Refresh to update.')
  assert.equal(hoverStale.windows[0].paceLabelVisible, false)
  assert.equal(hoverStale.windows[1].paceLabel, 'Cooked')
  assert.equal(hoverStale.windows[1].paceColorRole, 'urgent')
  assert.equal(hoverStale.windows[1].dimmed, true)

  const overStale = card.present(staleCooked, { isAuto: false, overview: true, age: '42m', t, paceLabel: pace.label })
  assert.equal(overStale.windows[0].paceLabelVisible, true)
  assert.equal(overStale.windows[0].labelOpacity, 1.0)
  assert.equal(overStale.windows[0].resetOpacity, 0.85)
  assert.equal(overStale.windows[1].paceLabel, 'Cooked')
  assert.equal(overStale.windows[1].paceColorRole, 'urgent')
  assert.equal(overStale.windows[1].paceLabelVisible, true)
})

test('Card.present suppresses setup/reauth prose only on fresh Overview cards', () => {
  for (const flags of [
    { setup: true, reauth: false, tooltip: 'Set up Muse in Omarchy' },
    { setup: true, reauth: true, tooltip: "Grok's saved sign-in expired." },
  ]) {
    const freshHover = card.present({ ...flags, stale: false, failed: false, error: false, windows: [] }, {
      isAuto: false, overview: false, age: '', t, paceLabel: pace.label,
    })
    assert.equal(freshHover.summaryText, flags.tooltip)
    assert.equal(freshHover.setupAction, flags.reauth ? 'reauth' : 'setup')

    const freshOver = card.present({ ...flags, stale: false, failed: false, error: false, windows: [] }, {
      isAuto: false, overview: true, age: '', t, paceLabel: pace.label,
    })
    assert.equal(freshOver.summaryText, '')
    assert.equal(freshOver.setupAction, flags.reauth ? 'reauth' : 'setup')

    const degradedOver = card.present({ ...flags, stale: true, failed: false, error: false, windows: [], authHelpText: 'expired' }, {
      isAuto: false, overview: true, age: '2m', t, paceLabel: pace.label,
    })
    assert.equal(degradedOver.summaryText, 'expired')
  }

  const noCredits = card.present({ windows: [], resetCredits: null }, {
    isAuto: false, overview: false, age: '', t, paceLabel: pace.label,
  })
  assert.deepEqual({ ...noCredits.credits }, {
    visible: false, prefix: '', separator: '', expiry: '', expiryColorRole: '', fullText: '',
  })
})

test('Card.present enforces surface and degradation invariants across state matrix', () => {
  const healths = [
    { name: 'fresh', stale: false, failed: false, error: false },
    { name: 'stale', stale: true, failed: false, error: false },
    { name: 'failed', stale: false, failed: true, error: false },
    { name: 'error', stale: false, failed: false, error: true },
  ]
  const winStates = [
    { kind: 'session', index: 0, label: '5-hour', left: 80, color: '', resetText: '3h', resetAtText: '15:00', pace: { balanceStep: 0, color: 'onPace' }, blockedByWeekly: false },
    { kind: 'session', index: 0, label: '5-hour', left: 80, color: '', resetText: '3h', resetAtText: '15:00', pace: null, blockedByWeekly: true },
    { kind: 'weekly', index: 0, label: 'Weekly', left: 0, color: 'urgent', resetText: '1d', resetAtText: 'Fri, 12:00', pace: null, blockedByWeekly: false },
  ]
  for (const health of healths) for (const win of winStates)
  for (const overview of [false, true]) for (const isAuto of [false, true]) {
    const snap = {
      ...health,
      tooltip: health.error ? 'Bad record' : '',
      windows: [win],
      extraLines: [{ text: 'Sub — 0% left', exhausted: true }],
      pillLayout: { shown: true, reason: win.left === 0 ? 'cooked' : '', driver: win },
    }
    const view = card.present(snap, { isAuto, overview, age: '10m', t, paceLabel: pace.label })
    if (health.error) {
      assert.equal(view.windows.length, 0)
      assert.equal(view.extraLines.length, 0)
      continue
    }
    const w = view.windows[0]
    assert.equal(w.dimmed, view.degraded || w.blocked)
    assert.equal(view.extraLines[0].opacity, view.degraded ? 0.6 : 1.0)
    assert.equal(w.paceColorRole, w.pace ? w.pace.color : win.color)
    if (!overview) {
      assert.equal(w.percentBold, true)
      assert.equal(w.percentOpacity, 1.0)
      assert.equal(w.paceGaugeOpacity, 1.0)
      assert.equal(w.paceLabelOpacity, 1.0)
    } else if (w.pace === null && w.blocked) {
      assert.equal(w.paceVisible, true)
      assert.equal(w.paceGaugeOpacity, 0)
      assert.equal(w.paceLabelOpacity, 1.0)
    }
  }
})

test('Card.updateLine handles strings, freshness threshold, blockerShowsAge, feedback, and gemini agentId', () => {
  const now = Date.UTC(2026, 0, 1, 12)
  const opts = (overrides = {}) => ({
    now, t, agentId: usage.agentId, updateAge: usage.updateAge, hasStrings: true, ...overrides,
  })
  const freshSnap = (ageMs, extra = {}) => ({
    stale: false, failed: false, limitsFetchedAt: now - ageMs, windows: [{ left: 50 }], ...extra,
  })

  // Missing strings hides text/visible while keeping age and blockerShowsAge accurate.
  assert.deepEqual({ ...card.updateLine(freshSnap(20 * 60000), {}, 'codex', opts({ hasStrings: false })) }, {
    visible: false, text: '', age: '20m', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })
  assert.equal(card.updateLine(freshSnap(20 * 60000, { stale: true }), {}, 'codex', opts({ hasStrings: false })).blockerShowsAge, true)

  // Fresh < 15m is quiet; >= 15m shows age.
  assert.deepEqual({ ...card.updateLine(freshSnap(14 * 60000 + 59999), {}, 'codex', opts()) }, {
    visible: false, text: '', age: '14m', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(15 * 60000), {}, 'codex', opts()) }, {
    visible: true, text: 'Updated 15m ago', age: '15m', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })

  // Stale with windows hides age; stale without windows shows age; stale+failed with windows hides age.
  assert.deepEqual({ ...card.updateLine(freshSnap(20 * 60000, { stale: true }), {}, 'codex', opts()) }, {
    visible: false, text: '', age: '20m', colorRole: '', opacity: 0.65, blockerShowsAge: true,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(20 * 60000, { stale: true, windows: [] }), {}, 'codex', opts()) }, {
    visible: true, text: 'Updated 20m ago', age: '20m', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(20 * 60000, { stale: true, failed: true }), {}, 'codex', opts()) }, {
    visible: false, text: '', age: '20m', colorRole: '', opacity: 0.65, blockerShowsAge: true,
  })
  // Stale with unknown age does not count as blockerShowsAge.
  assert.equal(card.updateLine({ stale: true, failed: false, windows: [{ left: 50 }] }, {}, 'codex', opts()).blockerShowsAge, false)

  // Fresh failed keeps age, and suppresses duplicate refresh.failed while keeping colorRole 'urgent'.
  assert.deepEqual({ ...card.updateLine(freshSnap(5 * 60000, { failed: true }), {}, 'codex', opts()) }, {
    visible: true, text: 'Updated 5m ago', age: '5m', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(5 * 60000, { failed: true }), { codex: 'failed' }, 'codex', opts()) }, {
    visible: true, text: 'Updated 5m ago', age: '5m', colorRole: 'urgent', opacity: 1, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine({ stale: false, failed: true, windows: [{ left: 50 }] }, { codex: 'failed' }, 'codex', opts()) }, {
    visible: false, text: '', age: '', colorRole: 'urgent', opacity: 1, blockerShowsAge: false,
  })
  // Failed feedback on healthy card shows refresh.failed with urgent role.
  assert.deepEqual({ ...card.updateLine(freshSnap(5 * 60000), { codex: 'failed' }, 'codex', opts()) }, {
    visible: true, text: 'Refresh failed', age: '5m', colorRole: 'urgent', opacity: 1, blockerShowsAge: false,
  })

  // Running, busy, skipped, and now use gemini -> agy via injected agentId.
  assert.deepEqual({ ...card.updateLine(freshSnap(2 * 60000), { agy: 'running' }, 'gemini', opts()) }, {
    visible: true, text: 'Refreshing…', age: '2m', colorRole: 'accent', opacity: 1, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(2 * 60000), { agy: 'busy' }, 'gemini', opts()) }, {
    visible: true, text: 'Another refresh is running', age: '2m', colorRole: 'accent', opacity: 1, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(2 * 60000), { agy: 'skipped' }, 'gemini', opts()) }, {
    visible: true, text: 'Updated just now', age: '2m', colorRole: 'accent', opacity: 1, blockerShowsAge: false,
  })
  assert.deepEqual({ ...card.updateLine(freshSnap(10000, { failed: true }), {}, 'codex', opts()) }, {
    visible: true, text: 'Updated just now', age: 'now', colorRole: '', opacity: 0.65, blockerShowsAge: false,
  })
})

test('Card.updateLine enforces visibility, colorRole, opacity, and no-duplicate-failed invariants across state matrix', () => {
  const now = Date.UTC(2026, 0, 1, 12)
  const statuses = ['', 'running', 'busy', 'failed', 'skipped']
  const ages = [undefined, 10000, 5 * 60000, 15 * 60000]
  for (const hasStrings of [false, true])
  for (const status of statuses)
  for (const stale of [false, true])
  for (const failed of [false, true])
  for (const hasWindows of [false, true])
  for (const ageMs of ages) {
    const snapshot = {
      stale,
      failed,
      limitsFetchedAt: ageMs === undefined ? undefined : now - ageMs,
      windows: hasWindows ? [{ left: 50 }] : [],
    }
    const feedback = status ? { codex: status } : {}
    const line = card.updateLine(snapshot, feedback, 'codex', {
      now, t, agentId: usage.agentId, updateAge: usage.updateAge, hasStrings,
    })
    assert.equal(line.visible, line.text !== '')
    assert.equal(line.blockerShowsAge, stale && hasWindows && line.age !== '')
    assert.equal(line.colorRole, status === 'failed' ? 'urgent' : status ? 'accent' : '')
    assert.equal(line.opacity, status ? 1 : 0.65)
    if (!hasStrings) assert.equal(line.visible, false)
    if (failed && status === 'failed') assert.notEqual(line.text, 'Refresh failed')
  }
})
