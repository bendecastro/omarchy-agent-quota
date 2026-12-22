function statusSummary(snap, t) {
  if (snap?.failed) return snap.authHelpText || t('why.failed', 'Could not read usage. Refresh to retry.')
  if (snap?.stale) return snap.authHelpText || t('why.refresh', 'Refresh to update.')
  const tooltip = snap && snap.tooltip ? snap.tooltip.trim() : ''
  return tooltip ? tooltip.slice(tooltip.lastIndexOf('\n') + 1).trim() : t('overview.empty', 'No quota data yet. Run the agent or refresh to start tracking.')
}

function paceForWindow(snap, win) {
  if (!snap || snap.failed || snap.stale) return null
  if (typeof win !== 'string') return win.pace
  return win === 'weekly' ? snap.weeklyPace : snap.sessionPace
}

// Auto pills show because of one window; pinned pills show because the user chose On.
const driverReasons = ['hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']

function isDriver(snap, win, isAuto) {
  const layout = snap && snap.pillLayout
  const reasonWindow = layout && layout.driver
  return !!(isAuto && reasonWindow && layout.shown && driverReasons.includes(layout.reason)
    && reasonWindow.kind === win.kind && reasonWindow.index === win.index)
}

function isBlocked(snap, win) {
  return !!(snap && !snap.failed && !snap.stale && win && win.blockedByWeekly)
}

function isCalmPercent(snap, win, isAuto) {
  if (!snap || snap.failed || snap.stale || !win || win.left === 0 || win.color || win.nudge) return false
  if (isDriver(snap, win, isAuto)) return false
  if (isBlocked(snap, win)) return true
  const pace = paceForWindow(snap, win)
  return !pace || pace.balanceStep === 0 || pace.balanceStep === 1
}

function iconSize(provider) {
  return provider === 'gemini' ? 17 : provider === 'muse' ? 16 : 14
}

// Separate runs let the hover card colour the expiry without using rich text.
function resetCreditsText(credits, t) {
  if (!credits) return ['', '', '']
  const available = t('credits.available', '⟳%1 available').replace('%1', credits.count)
  const expiry = credits.expiryText
  return [available, expiry ? t('credits.expiresIn', ' · expires in ') : '', expiry]
}

function primaryWindow(snap) {
  const windows = snap && Array.isArray(snap.windows) ? snap.windows : []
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

function why(snap, win, age, t) {
  if (!snap || (!snap.failed && !snap.stale)) return ''
  const driver = primaryWindow(snap)
  if (!driver || driver.kind !== win.kind || driver.index !== win.index) return ''
  let line = ''
  if (snap.failed && !snap.stale) {
    line = snap.authHelpText
      ? t('why.failedWithAdvice', 'Could not read usage. ') + snap.authHelpText
      : t('why.failed', 'Could not read usage. Refresh to retry.')
  } else {
    const advice = snap.authHelpText || t('why.refresh', 'Refresh to update.')
    line = age ? t('why.stale', '').replace('%1', age).replace('%2', win.left + '%') + ' ' + advice : advice
  }
  return line ? win.label + ': ' + line : ''
}

function blocker(snap, age, t) {
  if (!snap || (!snap.failed && !snap.stale)) return ''
  const driver = primaryWindow(snap)
  if (!driver) return statusSummary(snap, t)
  return why(snap, driver, age, t)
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
  const hasDriver = rawWindows.some(win => isDriver(snapshot, win, isAuto))
  const hasCookedWindow = rawWindows.some(win => win.left === 0)

  const windows = rawWindows.map(win => {
    const winPace = paceForWindow(snapshot, win)
    const driver = isDriver(snapshot, win, isAuto)
    const blocked = isBlocked(snapshot, win)
    const calmPercent = isCalmPercent(snapshot, win, isAuto)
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
    ? blocker(snapshot, age, t)
    : (overview && action !== '')
      ? ''
      : rawWindows.length === 0
        ? statusSummary(snapshot, t)
        : ''

  const parts = resetCreditsText(snapshot && snapshot.resetCredits, t)
  const credits = {
    visible: parts[0] !== '',
    prefix: parts[0],
    separator: parts[1],
    expiry: parts[2],
    expiryColorRole: (snapshot && snapshot.resetCredits && snapshot.resetCredits.expiryColor) || '',
    fullText: parts.join(''),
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
