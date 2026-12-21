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

const accountAgentIds = { claude: 'claude', codex: 'codex', gemini: 'agy', grok: 'grok', muse: 'muse' }

function setupAction(snap) {
  if (!snap || snap.error) return ''
  if (snap.reauth) return 'reauth'
  if (snap.setup) return 'setup'
  return ''
}

function setupCommand(provider, snap) {
  const action = setupAction(snap)
  const agent = accountAgentIds[provider]
  if (!action || !agent) return null
  const cmd = action === 'reauth'
    ? 'omarchy-agent-account-add --reauth :primary ' + agent
    : 'omarchy-agent-account-add ' + agent
  return ['omarchy-launch-floating-terminal-with-presentation', cmd]
}
