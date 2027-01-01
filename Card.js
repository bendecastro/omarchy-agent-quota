// Auto pills show because of one window; pinned pills show because the user chose On.
const driverReasons = ['hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']

function iconPath(provider, light, omarchyPath) {
  if (provider === 'gemini') return 'assets/gemini.svg'
  if (!omarchyPath || !['claude', 'codex', 'grok', 'muse'].includes(provider)) return ''
  const suffix = light && provider !== 'claude' ? '-light.svg' : '.svg'
  return omarchyPath + '/shell/plugins/agents/assets/' + provider + suffix
}

function iconSize(provider) {
  return provider === 'gemini' ? 17 : provider === 'muse' ? 16 : 14
}

// The font squeezes icons into a text cell, so they are drawn ICON_GROW px above the text size.
const ICON_GROW = 4

// Nerd Font md-piggy_bank_outline: reads as "saved up" beside the count, on the bar and the cards.
const CREDITS_ICON = '\u{F1679}'

// Nerd Font md-fire and cod-flame, its outline. md-fire is drawn smaller in its cell, so on the bar it
// needs barGrow to match the logo's height.
function drainBadge(drain) {
  return drain.state === 'running' ? { glyph: '\u{F0238}', colorRole: 'drain', opacity: 1, barGrow: 6 } : { glyph: '\u{EAF2}', colorRole: '', opacity: 0.65, barGrow: ICON_GROW }
}

function setupAction(snap) {
  if (!snap || snap.error) return ''
  if (snap.reauth) return 'reauth'
  if (snap.setup) return 'setup'
  return ''
}

function present(snapshot, options) {
  const { providerMode = "on", overview = false, age = '', t, paceLabel } = options || {}
  const degraded = !!(snapshot && (snapshot.stale || snapshot.failed))
  const action = setupAction(snapshot)
  const rawWindows = snapshot && !snapshot.error && Array.isArray(snapshot.windows) ? snapshot.windows : []
  const rawExtraLines = snapshot && !snapshot.error && Array.isArray(snapshot.extraLines) ? snapshot.extraLines : []

  function statusSummary() {
    if (snapshot?.failed) return snapshot.authHelpText || t('why.failed', 'Could not read usage. Refresh to retry.')
    if (snapshot?.stale) return snapshot.authHelpText || t('why.refresh', 'Refresh to update.')
    const tooltip = snapshot && snapshot.tooltip ? snapshot.tooltip.trim() : ''
    return tooltip ? tooltip.slice(tooltip.lastIndexOf('\n') + 1).trim() : t('overview.empty', 'No quota data yet. Run the agent or refresh to start tracking.')
  }

  function paceForWindow(win) {
    if (!snapshot || snapshot.failed || snapshot.stale) return null
    return win.pace
  }

  function isDriver(win) {
    const layout = snapshot && snapshot.pillLayout
    const reasonWindow = layout && layout.driver
    return !!(providerMode === "auto" && reasonWindow && layout.shown && driverReasons.includes(layout.reason)
      && reasonWindow.kind === win.kind && reasonWindow.index === win.index)
  }

  function isBlocked(win) {
    return !!(snapshot && !snapshot.failed && !snapshot.stale && win && win.blockedByWeekly)
  }

  function isCalmPercent(win) {
    if (!snapshot || snapshot.failed || snapshot.stale || !win || win.left === 0 || win.color || win.nudge) return false
    if (isDriver(win)) return false
    if (isBlocked(win)) return true
    const pace = paceForWindow(win)
    return !pace || pace.balanceStep === 0 || pace.balanceStep === 1
  }

  function primaryWindow() {
    const windows = snapshot && Array.isArray(snapshot.windows) ? snapshot.windows : []
    if (!windows.length) return null
    let best = windows[0]
    for (let i = 1; i < windows.length; i++) {
      const win = windows[i]
      const bestLeft = typeof best.left === 'number' ? best.left : Infinity
      const winLeft = typeof win.left === 'number' ? win.left : Infinity
      if (winLeft < bestLeft || (winLeft === 0 && bestLeft === 0 && win.kind === 'weekly' && best.kind !== 'weekly')) {
        best = win
      }
    }
    return best
  }

  function blocker() {
    if (snapshot.paused) {
      const app = snapshot.provider === 'claude' ? 'Claude Code' : 'Grok'
      if (snapshot.renewal === 'due') return t('why.renewing', 'Renewing login')
      return (snapshot.renewal === 'failed' ? t('why.renewFailed', 'Login renewal failed. Start %1.')
        : t('why.paused', 'Start %1 to refresh')).replace('%1', app)
    }
    if (!degraded) return ''
    const driver = primaryWindow()
    if (!driver) return statusSummary()
    let line = ''
    if (snapshot.failed && !snapshot.stale) {
      line = snapshot.authHelpText
        ? t('why.failedWithAdvice', 'Could not read usage. ') + snapshot.authHelpText
        : t('why.failed', 'Could not read usage. Refresh to retry.')
    } else {
      const advice = snapshot.authHelpText || t('why.refresh', 'Refresh to update.')
      line = age ? t('why.stale', '').replace('%1', age).replace('%2', driver.left + '%') + ' ' + advice : advice
    }
    return line ? driver.label + ': ' + line : ''
  }

  const hasDriver = rawWindows.some(win => isDriver(win))
  const hasCookedWindow = rawWindows.some(win => win.left === 0)

  const windows = rawWindows.map(win => {
    const winPace = paceForWindow(win)
    const driver = isDriver(win)
    const blocked = isBlocked(win)
    const calmPercent = isCalmPercent(win)
    const quiet = hasDriver && !driver
    const calmPace = !!(winPace && !winPace.color && !driver && !blocked)
    const paceLabelText = paceLabel(win.left, winPace, t, blocked)
    return {
      kind: win.kind,
      label: win.label,
      left: win.left,
      leftText: win.left + '%',
      percentColorRole: win.color || '',
      percentOpacity: overview ? (calmPercent && !blocked && !degraded ? 0.72 : 1.0) : 1.0,
      percentBold: overview ? !calmPercent : true,
      labelOpacity: overview ? (driver || blocked || degraded ? 1.0 : 0.72) : (quiet && !blocked ? 0.65 : 1.0),
      labelBold: overview ? driver : (!quiet && !blocked),
      driver,
      calmPercent,
      pace: winPace,
      paceLabel: paceLabelText,
      paceColorRole: winPace ? winPace.color : (win.color || ''),
      paceGaugeOpacity: overview ? (winPace !== null ? (calmPace ? 0.72 : 1.0) : 0) : 1.0,
      paceLabelOpacity: overview ? (calmPace ? 0.72 : 1.0) : 1.0,
      paceVisible: overview ? (winPace !== null || blocked) : (winPace !== null),
      paceLabelVisible: overview ? (paceLabelText !== '' || (degraded && hasCookedWindow)) : (paceLabelText !== ''),
      resetText: win.resetText || '',
      resetAtText: win.resetAtText || '',
      resetOpacity: overview ? (blocked || degraded ? 0.85 : 0.7) : (blocked ? 0.85 : 0.65),
      blocked,
      dimmed: degraded || blocked,
    }
  })

  const extraLines = rawExtraLines.map(line => {
    const exhausted = !!line.exhausted
    return {
      text: line.text,
      exhausted,
      colorRole: exhausted ? 'urgent' : '',
      opacity: degraded ? 0.6 : exhausted ? 1.0 : 0.65,
    }
  })

  const summaryText = degraded
    ? blocker()
    : (overview && action !== '')
      ? ''
      : rawWindows.length === 0
        ? statusSummary()
        : ''

  // Fable and banked resets render as extra rows shaped like windows. Fable shows its percentage only:
  // never using it is fine, so it has no pace. A zero-opacity gauge and pace label copied from the Weekly
  // row hold that row's width, so values line up under Weekly's percentage.
  const weekIndex = windows.map(row => row.kind).lastIndexOf('weekly')
  const anchor = weekIndex >= 0 ? windows[weekIndex] : null
  const placeholder = {
    pace: anchor ? anchor.pace : null,
    paceVisible: anchor ? anchor.paceVisible : false,
    paceGaugeOpacity: 0,
    paceLabel: anchor ? anchor.paceLabel : '',
    paceLabelVisible: anchor ? anchor.paceLabelVisible : false,
    paceLabelOpacity: 0,
    paceColorRole: '',
  }
  const rows = windows.map(row => Object.assign({ resetPrefix: t('hover.resetsIn', 'Resets in '), resetColorRole: '' }, row))
  const rawFable = snapshot && !snapshot.error ? snapshot.fable : null
  if (rawFable) {
    const shared = !!anchor && anchor.resetText !== '' && anchor.resetText === rawFable.resetText && anchor.resetAtText === rawFable.resetAtText
    const calm = !rawFable.color
    const fableRow = Object.assign({}, placeholder, {
      kind: 'fable',
      label: rawFable.label,
      left: rawFable.left,
      leftText: rawFable.left + '%',
      percentColorRole: rawFable.color || '',
      percentOpacity: overview && calm && !degraded ? 0.72 : 1.0,
      percentBold: overview ? !calm : true,
      // Fable is never the window that made the pill appear, so it takes a non-driver label.
      labelOpacity: overview ? (degraded ? 1.0 : 0.72) : (hasDriver ? 0.65 : 1.0),
      labelBold: !overview && !hasDriver,
      resetPrefix: t('hover.resetsIn', 'Resets in '),
      resetText: rawFable.resetText || '',
      resetAtText: rawFable.resetAtText || '',
      resetColorRole: '',
      resetOpacity: anchor ? anchor.resetOpacity : (overview ? 0.7 : 0.65),
      blocked: false,
      dimmed: degraded,
    })
    const at = weekIndex >= 0 ? weekIndex + 1 : rows.length
    // Hover: Weekly and Fable share one reset line, drawn under Fable, and sit together like one
    // window. Overview repeats Fable's own `(…)` so its columns line up.
    if (shared && !overview) rows[weekIndex] = Object.assign({}, rows[weekIndex], { resetText: '', resetAtText: '', joinNext: true })
    rows.splice(at, 0, fableRow)
  }

  // Weight and colour only, no advice: banked resets turn bold when the expiry is urgent or a weekly
  // window is out; Fable resets never do.
  const weeklyOut = rawWindows.some(win => win.kind === 'weekly' && win.left === 0)
  function creditRow(credits, label, canStandOut) {
    const bold = canStandOut && !degraded && (credits.expiryColor === 'urgent' || weeklyOut)
    return Object.assign({}, placeholder, {
      kind: 'credits',
      label,
      left: credits.count,
      leftIcon: CREDITS_ICON,
      leftText: String(credits.count),
      percentColorRole: '',
      percentOpacity: 1.0,
      percentBold: bold,
      labelOpacity: 1.0,
      labelBold: bold,
      resetPrefix: t('credits.expiresIn', 'Expires in '),
      resetText: credits.expiryText || '',
      resetAtText: '',
      resetColorRole: credits.expiryColor || '',
      resetOpacity: overview ? 1.0 : 0.65,
      blocked: false,
      dimmed: degraded,
    })
  }
  const banked = snapshot && !snapshot.error ? snapshot.resetCredits : null
  const fableBanked = snapshot && !snapshot.error ? snapshot.fableResetCredits : null
  if (banked) rows.push(creditRow(banked, t('credits.label', 'Banked resets'), true))
  if (fableBanked) rows.push(creditRow(fableBanked, t('credits.fableLabel', 'Fable resets'), false))

  const drain = snapshot?.drain
  if (drain) {
    const badge = drainBadge(drain)
    const unknown = overview ? '' : t('drain.unknown', 'time unknown')
    rows.push(Object.assign({}, placeholder, {
      kind: 'drain',
      label: drain.state === 'running' ? t('drain.label', 'Drain') : t('drain.offer', 'Drain offer'),
      leftIcon: badge.glyph,
      leftText: '',
      percentColorRole: badge.colorRole,
      percentOpacity: badge.opacity,
      percentBold: false,
      labelOpacity: 1,
      labelBold: false,
      resetPrefix: drain.resetText ? t('hover.resetsIn', 'Resets in ') : t('drain.reset', 'Reset '),
      resetText: drain.resetText || (drain.reset === null ? unknown : t('drain.due', 'due')),
      resetAtText: drain.resetAtText,
      resetColorRole: '',
      resetOpacity: overview ? 0.7 : 0.65,
      dimmed: false,
    }))
  }

  return { degraded, setupAction: action, summaryText, windows, rows, extraLines }
}

function updateLine(snapshot, feedback, provider, options) {
  const { now, t, agentId, updateAge, hasStrings = true } = options || {}
  const status = (feedback && feedback[agentId(provider)]) || ''
  const age = updateAge(snapshot?.limitsFetchedAt, now)
  const fetchedAt = Number(snapshot?.limitsFetchedAt)
  const isOld = Number.isFinite(fetchedAt) && fetchedAt > 0 && (now - fetchedAt) >= 15 * 60000
  const blockerShowsAge = !!(snapshot && snapshot.stale === true && !snapshot.paused
    && Array.isArray(snapshot.windows) && snapshot.windows.length > 0 && age !== '')
  const shouldShow = status !== '' || (!blockerShowsAge && (snapshot?.stale === true || snapshot?.failed === true || isOld))
  let text = ''
  if (hasStrings && shouldShow) {
    if (status === 'running') text = t('refresh.running', 'Refreshing…')
    else if (status === 'busy') text = t('refresh.busy', 'Another refresh is running')
    else if (status === 'failed' && !snapshot?.failed) text = t('refresh.failed', 'Refresh failed')
    else if (status === 'skipped' || age === 'now') text = t('refresh.justNow', 'Updated just now')
    else text = age ? t('refresh.age', 'Updated %1 ago').replace('%1', age) : ''
  }
  return {
    visible: text !== '',
    text,
    age,
    colorRole: status === 'failed' ? 'urgent' : status ? 'accent' : '',
    opacity: status ? 1 : 0.65,
    blockerShowsAge,
  }
}
