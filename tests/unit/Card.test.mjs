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
const t = key => english[key]

test('Card.js exports only iconPath, iconSize, setupAction, drainBadge, present, and updateLine', () => {
  for (const retired of ['statusSummary', 'paceForWindow', 'isDriver', 'isBlocked', 'isCalmPercent', 'primaryWindow', 'why', 'blocker', 'resetCreditsText', 'resetCreditsBadge']) {
    assert.equal(card[retired], undefined, `retired shim ${retired} should not be exported`)
  }
  for (const kept of ['iconPath', 'iconSize', 'setupAction', 'drainBadge', 'present', 'updateLine']) {
    assert.equal(typeof card[kept], 'function', `expected ${kept} to be exported`)
  }
})

test('empty cards use the final nonblank tooltip line or the empty message', () => {
  const opts = { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label }
  for (const tail of ['', ' ', '\n', '\n \n\t']) {
    assert.equal(card.present({ tooltip: `Provider\n  Setup needed${tail}` }, opts).summaryText, 'Setup needed')
    assert.equal(card.present({ tooltip: tail }, opts).summaryText, 'No quota data yet. Run the agent or refresh to start tracking.')
  }
  assert.equal(card.present(null, opts).summaryText, 'No quota data yet. Run the agent or refresh to start tracking.')
})

test('each window uses only its own pace, even when one or both are missing', () => {
  const opts = { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label }
  for (const sessionPace of [null, { balanceStep: -1, color: 'warning' }]) {
    for (const weeklyPace of [null, { balanceStep: 2, color: 'surplus' }]) {
      const snap = {
        windows: [
          { kind: 'session', index: 0, label: '5-hour', left: 50, color: '', pace: sessionPace },
          { kind: 'weekly', index: 0, label: 'Weekly', left: 50, color: '', pace: weeklyPace },
        ],
      }
      const view = card.present(snap, opts)
      assert.equal(view.windows[0].pace, sessionPace)
      assert.equal(view.windows[1].pace, weeklyPace)
    }
  }
  assert.equal(card.present(null, opts).windows.length, 0)
})

test('card logos fit the provider header at their optical sizes', () => {
  for (const [provider, size] of Object.entries({ codex: 14, claude: 14, gemini: 17, grok: 14, muse: 16 })) {
    assert.equal(card.iconSize(provider), size)
  }
})

const fableWeek = { kind: 'weekly', index: 0, label: 'Weekly', left: 60, color: '', resetText: '6d17h', resetAtText: 'Tue, 29 Dec, 03:00', pace: { balanceStep: 1, color: '' } }
const presentRows = (snap, overview) => card.present(snap, { providerMode: 'on', overview, age: '', t, paceLabel: pace.label }).rows

test('Fable sits under Weekly with its percentage only, sharing the weekly reset line', () => {
  const fable = { label: 'Fable', left: 74, color: '', resetText: '6d17h', resetAtText: 'Tue, 29 Dec, 03:00' }
  const hover = presentRows({ windows: [fableWeek], fable }, false)
  assert.deepEqual(hover.map(row => row.label), ['Weekly', 'Fable'])
  const [week, fab] = hover
  assert.equal(week.resetText, '')
  assert.equal(week.resetAtText, '')
  assert.equal(week.joinNext, true)
  assert.equal(fab.leftText, '74%')
  assert.equal(fab.resetPrefix, 'Resets in ')
  assert.equal(fab.resetText, '6d17h')
  assert.equal(fab.resetAtText, 'Tue, 29 Dec, 03:00')
  // Fable has no pace: the gauge and label only hold Weekly's width so the percentages line up.
  assert.equal(fab.paceVisible, week.paceVisible)
  assert.equal(fab.paceGaugeOpacity, 0)
  assert.equal(fab.paceLabel, week.paceLabel)
  assert.equal(fab.paceLabelOpacity, 0)

  const overview = presentRows({ windows: [fableWeek], fable }, true)
  assert.equal(overview[0].resetText, '6d17h')
  assert.equal(overview[1].resetText, '6d17h')
  assert.equal(overview[1].resetOpacity, overview[0].resetOpacity)
  assert.equal(overview[0].joinNext, undefined)

  const ownReset = presentRows({ windows: [fableWeek], fable: { ...fable, left: 0, color: 'urgent', resetText: '2h', resetAtText: '14:00' } }, false)
  assert.equal(ownReset[0].resetText, '6d17h')
  assert.equal(ownReset[1].resetText, '2h')
  assert.equal(ownReset[0].joinNext, undefined)
  assert.equal(ownReset[1].percentColorRole, 'urgent')
  assert.equal(presentRows({ windows: [], fable }, false)[0].paceVisible, false)

  // The Weekly driver's emphasis stays on Weekly.
  const driven = { windows: [{ ...fableWeek, left: 0, color: 'urgent' }], fable, pillLayout: { shown: true, reason: 'cooked', driver: { kind: 'weekly', index: 0 } } }
  const drivenOverview = card.present(driven, { providerMode: 'auto', overview: true, age: '', t, paceLabel: pace.label }).rows
  assert.equal(drivenOverview[0].labelBold, true)
  assert.equal(drivenOverview[1].labelBold, false)
  assert.equal(drivenOverview[1].labelOpacity, 0.72)
  const drivenHover = card.present(driven, { providerMode: 'auto', overview: false, age: '', t, paceLabel: pace.label }).rows
  assert.equal(drivenHover[1].labelBold, false)
})

test('banked and Fable resets get window-like rows with the badge as value and expiry under it', () => {
  const credits = (expiryColor, expiryText = '20d0h') => ({ count: 2, expiryText, expiryColor })
  const rows = (snap, overview = false) => presentRows({ windows: [fableWeek], ...snap }, overview).slice(1)

  assert.deepEqual(rows({}), [])
  for (const overview of [false, true]) {
    const [calm] = rows({ resetCredits: credits('') }, overview)
    assert.equal(calm.label, 'Banked resets')
    assert.deepEqual([calm.leftIcon, calm.leftText], ['\u{F1679}', '2'])
    assert.equal(calm.resetPrefix, 'Expires in ')
    assert.equal(calm.resetText, '20d0h')
    assert.equal(calm.resetColorRole, '')
    assert.equal(calm.labelBold, false)
    assert.equal(calm.percentBold, false)
    assert.equal(calm.paceGaugeOpacity, 0)
    assert.equal(calm.paceLabelOpacity, 0)
  }
  const [warning] = rows({ resetCredits: credits('warning', '5d7h') })
  assert.equal(warning.resetColorRole, 'warning')
  assert.equal(warning.labelBold, false)
  const [urgent] = rows({ resetCredits: credits('urgent', '2d4h') })
  assert.equal(urgent.labelBold, true)
  assert.equal(urgent.percentBold, true)
  const [weeklyOut] = presentRows({ windows: [{ ...fableWeek, left: 0, color: 'urgent' }], resetCredits: credits('') }, false).slice(1)
  assert.equal(weeklyOut.labelBold, true)

  const both = rows({ resetCredits: credits(''), fableResetCredits: credits('urgent', '1d6h') })
  assert.deepEqual(both.map(row => row.label), ['Banked resets', 'Fable resets'])
  assert.equal(both[1].labelBold, false)
  assert.equal(both[1].resetColorRole, 'urgent')
  assert.deepEqual(rows({ fableResetCredits: credits('') }).map(row => row.label), ['Fable resets'])

  const [stale] = rows({ stale: true, resetCredits: credits('urgent', '2d4h') })
  assert.equal(stale.dimmed, true)
  assert.equal(stale.labelBold, false)
})

test('healthy windows omit pace-advice lines while stale readings explain refresh', () => {
  const win = { label: 'Weekly', kind: 'weekly', index: 0, left: 37, resetAtText: '15:55' }
  for (const reason of ['', 'severe', 'mild', 'cooked', 'hoarding', 'nudge']) {
    const snap = { windows: [win], pillLayout: { reason, driver: win } }
    assert.equal(card.present(snap, { providerMode: 'auto', overview: false, age: '42m', t, paceLabel: pace.label }).summaryText, '')
  }
  const staleSnap = { windows: [win], stale: true, pillLayout: { reason: 'stale', driver: win } }
  assert.equal(
    card.present(staleSnap, { providerMode: 'auto', overview: false, age: '42m', t, paceLabel: pace.label }).summaryText,
    'Weekly: No fresh reading for 42m. Last known: 37% left. Refresh to update.',
  )
})

test('failed and stale summaries prefer collector advice over retry fallback', () => {
  const opts = { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label }
  assert.equal(card.present({ failed: true }, opts).summaryText, 'Could not read usage. Refresh to retry.')
  assert.equal(card.present({ stale: true }, opts).summaryText, 'Refresh to update.')
  assert.equal(card.present({ failed: true, authHelpText: 'Open the provider app.' }, opts).summaryText, 'Open the provider app.')
  assert.equal(card.present({ stale: true, authHelpText: 'Open the provider app.' }, opts).summaryText, 'Open the provider app.')
})

test('failed refresh explains retry once for the first last-known window', () => {
  const windows = [{ label: '5-hour', kind: 'session', index: 0, left: 50 }, { label: 'Weekly', kind: 'weekly', index: 0, left: 50 }]
  const snap = { failed: true, windows }
  const view = card.present(snap, { providerMode: 'on', overview: false, age: '5m', t, paceLabel: pace.label })
  assert.equal(view.summaryText, '5-hour: Could not read usage. Refresh to retry.')
})

test('record errors retain the diagnostic rather than offering retry', () => {
  const opts = { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label }
  for (const tooltip of ['Invalid usage record', 'Unsupported usage record']) {
    assert.equal(card.present({ error: true, tooltip }, opts).summaryText, tooltip)
  }
})

test('stale and failed windows prefer collector advice, keeping the last reading when dated', () => {
  const win = { label: 'Weekly', kind: 'weekly', index: 0, left: 37 }
  for (const failed of [false, true]) {
    for (const age of ['42m', '']) {
      for (const authHelpText of ['Open the provider app.', '']) {
        const snap = { windows: [win], stale: !failed, failed, authHelpText }
        const dated = 'No fresh reading for 42m. Last known: 37% left. '
        const expected = failed
          ? (authHelpText ? 'Could not read usage. ' + authHelpText : 'Could not read usage. Refresh to retry.')
          : (age ? dated : '') + (authHelpText || 'Refresh to update.')
        assert.equal(
          card.present(snap, { providerMode: 'on', overview: false, age, t, paceLabel: pace.label }).summaryText,
          'Weekly: ' + expected,
        )
      }
    }
  }
})

test('summaryText returns empty for healthy readings with windows, primaryWindow diagnosis when degraded, and statusSummary without windows', () => {
  const win = { label: 'Weekly', kind: 'weekly', index: 0, left: 37 }
  const session = { label: '5-hour', kind: 'session', index: 0, left: 83 }
  const cookedWeek = { label: 'Weekly', kind: 'weekly', index: 0, left: 0 }
  const summary = (snap, age = '3m') => card.present(snap, { providerMode: 'on', overview: false, age, t, paceLabel: pace.label }).summaryText
  assert.equal(summary({ windows: [win] }, '3m'), '')
  assert.equal(summary({ windows: [win], stale: true }, '42m'),
    'Weekly: No fresh reading for 42m. Last known: 37% left. Refresh to update.')
  assert.equal(summary({ windows: [win], failed: true, authHelpText: 'Open the provider app.' }, '12m'),
    'Weekly: Could not read usage. Open the provider app.')
  assert.equal(summary({ windows: [session, cookedWeek], failed: true }, '5m'),
    'Weekly: Could not read usage. Refresh to retry.')
  assert.equal(summary({ windows: [session, cookedWeek], stale: true }, '42m'),
    'Weekly: No fresh reading for 42m. Last known: 0% left. Refresh to update.')
  assert.equal(summary({ windows: [], failed: true }, '12m'), 'Could not read usage. Refresh to retry.')
  assert.equal(summary({ windows: [], stale: true, authHelpText: 'Sign in again.' }, '12m'), 'Sign in again.')
})

test('Card.present marks only the Auto window whose reason made the pill appear as driver', () => {
  const driverReasons = ['hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']
  const reasons = ['', ...driverReasons, 'stale', 'failed', 'error']
  const driver = { kind: 'session', index: 0 }
  const windowList = [
    { kind: 'session', index: 0, label: '5-hour', left: 50, matches: true },
    { kind: 'weekly', index: 0, label: 'Weekly', left: 50, matches: false },
    { kind: 'session', index: 1, label: '5-hour 2', left: 50, matches: false },
  ]
  for (const reason of reasons) {
    for (const isAuto of [true, false]) {
      for (const shown of [true, false]) {
        const snap = { windows: windowList, pillLayout: { reason, driver, shown } }
        const view = card.present(snap, { providerMode: isAuto ? 'auto' : 'on', overview: false, age: '', t, paceLabel: pace.label })
        for (let i = 0; i < windowList.length; i++) {
          const expected = driverReasons.includes(reason) && isAuto && shown && windowList[i].matches
          assert.equal(view.windows[i].driver, expected, JSON.stringify({ reason, isAuto, shown, win: windowList[i] }))
        }
      }
    }
  }
  const nullDriverSnap = { windows: windowList, pillLayout: { reason: 'cooked', driver: null, shown: true } }
  assert.equal(card.present(nullDriverSnap, { providerMode: 'auto', overview: false, age: '', t, paceLabel: pace.label }).windows[0].driver, false)
})

test('Card.present marks only non-stale, non-failed windows flagged blockedByWeekly as blocked', () => {
  for (const snapFlags of [{}, { stale: true }, { failed: true }, { stale: false, failed: false }]) {
    for (const blockedByWeekly of [undefined, false, true]) {
      const win = blockedByWeekly === undefined ? { label: '5-hour', left: 50 } : { label: '5-hour', left: 50, blockedByWeekly }
      const snap = { ...snapFlags, windows: [win] }
      const expected = !!(!snapFlags.stale && !snapFlags.failed && blockedByWeekly)
      const view = card.present(snap, { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label })
      assert.equal(view.windows[0].blocked, expected, JSON.stringify({ snapFlags, win }))
    }
  }
})

test('Card.present marks calmPercent only for fresh, non-driver, plain-colour calm windows', () => {
  const fresh = { stale: false, failed: false }
  const baseWin = { kind: 'weekly', index: 0, label: 'Weekly', left: 73, color: '', nudge: false, blockedByWeekly: false, pace: { balanceStep: 0 } }
  const calm = (snap, win, isAuto = true) =>
    card.present({ ...snap, windows: [win] }, { providerMode: isAuto ? 'auto' : 'on', overview: true, age: '', t, paceLabel: pace.label }).windows[0].calmPercent

  // Calm cases: On pace (0), Slacking (1), Grounded (blockedByWeekly), or pace: null.
  assert.equal(calm(fresh, { ...baseWin, pace: { balanceStep: 0 } }, true), true)
  assert.equal(calm(fresh, { ...baseWin, pace: { balanceStep: 1 } }, true), true)
  assert.equal(calm(fresh, { ...baseWin, left: 15, blockedByWeekly: true, pace: null }, true), true)
  assert.equal(calm(fresh, { ...baseWin, pace: null }, false), true)

  // Non-calm cases: stale, failed, 0% left, alert colours, nudge, Auto driver, actionable steps (-2, -1, 2).
  assert.equal(calm({ stale: true, failed: false }, baseWin, true), false)
  assert.equal(calm({ stale: false, failed: true }, baseWin, true), false)
  assert.equal(calm(fresh, { ...baseWin, left: 0 }, true), false)
  assert.equal(calm(fresh, { ...baseWin, color: 'warning' }, true), false)
  assert.equal(calm(fresh, { ...baseWin, color: 'urgent' }, true), false)
  assert.equal(calm(fresh, { ...baseWin, nudge: true }, true), false)
  for (const step of [-2, -1, 2]) {
    assert.equal(calm(fresh, { ...baseWin, pace: { balanceStep: step } }, true), false, `step ${step}`)
  }
  const driverSnap = { ...fresh, pillLayout: { reason: 'low', driver: { kind: 'weekly', index: 0 }, shown: true } }
  assert.equal(calm(driverSnap, baseWin, true), false)
  // Pinned (not Auto) is not a driver.
  assert.equal(calm(driverSnap, baseWin, false), true)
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
  const baseOpts = { providerMode: 'on', age: '', t, paceLabel: pace.label }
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
    providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label,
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
      providerMode: 'on', overview: true, age: '20m', t, paceLabel: pace.label,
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

  const hoverBlocked = card.present(blockedSnap, { providerMode: 'auto', overview: false, age: '', t, paceLabel: pace.label })
  assert.equal(hoverBlocked.degraded, false)
  assert.equal(hoverBlocked.summaryText, '')
  assert.deepEqual([hoverBlocked.rows[2].leftIcon, hoverBlocked.rows[2].leftText], ['\u{F1679}', '2'])
  assert.equal(hoverBlocked.rows[2].labelBold, true)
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

  const overBlocked = card.present(blockedSnap, { providerMode: 'auto', overview: true, age: '', t, paceLabel: pace.label })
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
  const hoverDriver = card.present(driverSnap, { providerMode: 'auto', overview: false, age: '', t, paceLabel: pace.label })
  assert.equal(hoverDriver.windows[0].labelBold, true)
  assert.equal(hoverDriver.windows[0].labelOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].labelBold, false)
  assert.equal(hoverDriver.windows[1].labelOpacity, 0.65)
  assert.equal(hoverDriver.windows[1].percentOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].percentBold, true)
  assert.equal(hoverDriver.windows[1].paceGaugeOpacity, 1.0)
  assert.equal(hoverDriver.windows[1].paceLabelOpacity, 1.0)

  const overDriver = card.present(driverSnap, { providerMode: 'auto', overview: true, age: '', t, paceLabel: pace.label })
  assert.equal(overDriver.windows[1].calmPercent, true)
  assert.equal(overDriver.windows[1].labelOpacity, 0.72)
  assert.equal(overDriver.windows[1].labelBold, false)
  assert.equal(overDriver.windows[1].percentOpacity, 0.72)
  assert.equal(overDriver.windows[1].percentBold, false)
  assert.equal(overDriver.windows[1].paceGaugeOpacity, 0.72)
  assert.equal(overDriver.windows[1].paceLabelOpacity, 0.72)

  // With no driver, Hover keeps all non-blocked labels bold at 1.0.
  const hoverPinned = card.present(driverSnap, { providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label })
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
  const hoverStale = card.present(staleCooked, { providerMode: 'on', overview: false, age: '42m', t, paceLabel: pace.label })
  assert.equal(hoverStale.degraded, true)
  assert.equal(hoverStale.summaryText, 'Weekly: No fresh reading for 42m. Last known: 0% left. Refresh to update.')
  assert.equal(hoverStale.windows[0].paceLabelVisible, false)
  assert.equal(hoverStale.windows[1].paceLabel, 'Cooked')
  assert.equal(hoverStale.windows[1].paceColorRole, 'urgent')
  assert.equal(hoverStale.windows[1].dimmed, true)

  const overStale = card.present(staleCooked, { providerMode: 'on', overview: true, age: '42m', t, paceLabel: pace.label })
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
      providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label,
    })
    assert.equal(freshHover.summaryText, flags.tooltip)
    assert.equal(freshHover.setupAction, flags.reauth ? 'reauth' : 'setup')

    const freshOver = card.present({ ...flags, stale: false, failed: false, error: false, windows: [] }, {
      providerMode: 'on', overview: true, age: '', t, paceLabel: pace.label,
    })
    assert.equal(freshOver.summaryText, '')
    assert.equal(freshOver.setupAction, flags.reauth ? 'reauth' : 'setup')

    const degradedOver = card.present({ ...flags, stale: true, failed: false, error: false, windows: [], authHelpText: 'expired' }, {
      providerMode: 'on', overview: true, age: '2m', t, paceLabel: pace.label,
    })
    assert.equal(degradedOver.summaryText, 'expired')
  }

  const noCredits = card.present({ windows: [], resetCredits: null }, {
    providerMode: 'on', overview: false, age: '', t, paceLabel: pace.label,
  })
  assert.equal(noCredits.rows.length, noCredits.windows.length)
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
    const view = card.present(snap, { providerMode: isAuto ? 'auto' : 'on', overview, age: '10m', t, paceLabel: pace.label })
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

test('Card.present and Pace.label resolve balance steps, Cooked, Grounded, non-step pace, and fallback strings', () => {
  const labels = ['Tokenmaxxing', 'Vibecoding', 'On pace', 'Slacking', 'Hoarding']
  const presentLabel = (overview, left, winPace, blockedByWeekly = false, translate = t) => {
    const snap = {
      stale: false, failed: false, error: false,
      windows: [{ kind: 'weekly', index: 0, label: 'Weekly', left, color: '', resetText: '3d', resetAtText: 'Mon, 12:00', pace: winPace, blockedByWeekly }],
    }
    return card.present(snap, { providerMode: 'on', overview, age: '', t: translate, paceLabel: pace.label }).windows[0].paceLabel
  }

  for (const overview of [false, true]) {
    for (const [index, expected] of labels.entries()) {
      const winPace = { balanceStep: index - 2 }
      assert.equal(presentLabel(overview, 50, winPace), expected, `overview=${overview} step=${index - 2}`)
      assert.equal(presentLabel(overview, 0, winPace), 'Cooked', `overview=${overview} cooked step=${index - 2}`)
      assert.equal(presentLabel(overview, 0, winPace, true), 'Cooked', `overview=${overview} cooked+blocked step=${index - 2}`)
    }
    assert.equal(presentLabel(overview, 50, null), '')
    assert.equal(presentLabel(overview, 0, null), 'Cooked')
    assert.equal(presentLabel(overview, 83, null, true), 'Grounded')
    assert.equal(presentLabel(overview, 0, null, true), 'Cooked')
    assert.equal(presentLabel(overview, 50, { affordablePerHour: 1.234 }), '')
  }

  const fallbackT = (_, fallback) => fallback
  for (const [index, expected] of labels.entries()) {
    assert.equal(pace.label(50, { balanceStep: index - 2 }, fallbackT, false), expected)
    assert.equal(pace.label(0, { balanceStep: index - 2 }, fallbackT, true), 'Cooked')
  }
  assert.equal(pace.label(0, null, fallbackT, false), 'Cooked')
  assert.equal(pace.label(50, null, fallbackT, false), '')
  assert.equal(pace.label(83, null, fallbackT, true), 'Grounded')
  assert.equal(pace.label(0, null, fallbackT, true), 'Cooked')
  assert.equal(pace.label(50, { affordablePerHour: 1.234 }, fallbackT, false), '')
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

test('provider logos use installed marks and only available light variants', () => {
  const base = '/custom/shell/plugins/agents/assets/'
  for (const light of [false, true]) {
    assert.equal(card.iconPath('gemini', light, ''), 'assets/gemini.svg')
    assert.equal(card.iconPath('unknown', light, '/custom'), '')
    assert.equal(card.iconPath('claude', light, '/custom'), base + 'claude.svg')
    for (const id of ['codex', 'grok', 'muse']) {
      assert.equal(card.iconPath(id, light, '/custom'), base + id + (light ? '-light.svg' : '.svg'))
      assert.equal(card.iconPath(id, light, ''), '')
    }
  }
})

test('Drain follows banked resets, with the same mark and just the reset detail for each surface', () => {
  const now = new Date(2026, 11, 27, 7).getTime()
  const until = new Date(now + 86400000).toISOString()
  const future = new Date(now + 17 * 3600000).toISOString()
  const actual = [], expected = []
  for (const [state, label, glyph, role, opacity] of [['running', 'Drain', '\u{F0238}', 'drain', 1], ['offered', 'Drain offer', '\u{EAF2}', '', 0.65]]) {
    for (const [reset, hover, overview] of [[future, 'Resets in 17h · 00:00', '17h'],
      [new Date(now).toISOString(), 'Reset due', 'due'], [null, 'Reset time unknown', '']]) {
      const { codex: drain } = usage.drainsFromText(JSON.stringify({ codex: { state, until, reset } }), now)
      const snap = { drain, resetCredits: { count: 2 } }
      for (const compact of [false, true]) {
        const { rows } = card.present(snap, { t, overview: compact })
        const row = rows.at(-1)
        const detail = compact ? row.resetText : row.resetPrefix + row.resetText + (row.resetAtText ? ' · ' + row.resetAtText : '')
        actual.push([rows.length, row.label, row.leftIcon, row.leftText, row.percentColorRole, row.percentOpacity, detail])
        expected.push([2, label, glyph, '', role, opacity, compact ? overview : hover])
      }
    }
  }
  assert.deepEqual(actual, expected)
})

test('paused cards explain how to restore limits in hover and Overview', () => {
  for (const overview of [true, false]) for (const renewal of ['failed', 'due', ''])
    for (const [provider, name] of [['claude', 'Claude Code'], ['grok', 'Grok']]) {
      const snap = { provider, paused: true, stale: true, renewal, windows: [{ kind: 'weekly', left: 50, label: 'Weekly' }] }
      const line = card.updateLine({ ...snap, limitsFetchedAt: 1 }, {}, provider,
        { now: 5400001, t, agentId: usage.agentId, updateAge: usage.updateAge, hasStrings: true })
      assert.ok(line.visible && line.text, 'old numbers show their age')
      assert.equal(card.present(snap, { overview, t, paceLabel: pace.label }).summaryText,
        { failed: `Login renewal failed. Start ${name}.`, due: 'Renewing login' }[renewal] || `Start ${name} to refresh`)
    }
})
