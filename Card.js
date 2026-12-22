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

// Nerd Font md-piggy_bank_outline: reads as "saved up" beside the count, on the bar and the cards.
function resetCreditsBadge(count) {
  return '\u{F1679} ' + count
}

function setupAction(snap) {
  if (!snap || snap.error) return ''
  if (snap.reauth) return 'reauth'
  if (snap.setup) return 'setup'
  return ''
}

function present(snapshot, options) {
  const { isAuto = false, overview = false, age = '', t, paceLabel } = options || {}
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
    return !!(isAuto && reasonWindow && layout.shown && driverReasons.includes(layout.reason)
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

  // Banked resets are a row like a window's. They stand out, with advice, only when acting
  // on them matters: before they lapse unused, or when a window is nearly out.
  const rawCredits = snapshot && !snapshot.error ? snapshot.resetCredits : null
  const expiresSoon = !!(rawCredits && rawCredits.expiresSoon)
  const lowWindow = rawWindows.some(win => win.left === 0 || win.color === 'urgent')
  const actionable = !!rawCredits && !degraded && (expiresSoon || lowWindow)
  const credits = {
    visible: !!rawCredits,
    label: t('credits.label', 'Banked resets'),
    value: rawCredits ? resetCreditsBadge(rawCredits.count) : '',
    expiryPrefix: t('credits.expiresIn', 'Expires in '),
    expiry: (rawCredits && rawCredits.expiryText) || '',
    expiryColorRole: (rawCredits && rawCredits.expiryColor) || '',
    actionable,
    bold: actionable,
    dimmed: degraded,
    nudge: !actionable ? ''
      : expiresSoon ? t('credits.useBeforeExpiry', 'Use it before it expires')
        : t('credits.useWhenLow', 'Limits low: a banked reset restores them'),
    nudgeColorRole: !actionable ? '' : expiresSoon ? (rawCredits.expiryColor || 'warning') : 'warning',
  }

  return { degraded, setupAction: action, summaryText, windows, extraLines, credits }
}

function updateLine(snapshot, feedback, provider, options) {
  const { now, t, agentId, updateAge, hasStrings = true } = options || {}
  const status = (feedback && feedback[agentId(provider)]) || ''
  const age = updateAge(snapshot?.limitsFetchedAt, now)
  const fetchedAt = Number(snapshot?.limitsFetchedAt)
  const isOld = Number.isFinite(fetchedAt) && fetchedAt > 0 && (now - fetchedAt) >= 15 * 60000
  const blockerShowsAge = !!(snapshot && snapshot.stale === true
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
