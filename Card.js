function statusSummary(snap, t) {
  if (snap?.failed) return t('why.failed', 'Could not read usage. Middle-click to retry.')
  if (snap?.stale) return t('why.refresh', 'Middle-click to refresh.')
  const tooltip = snap && snap.tooltip ? snap.tooltip.trim() : ''
  return tooltip ? tooltip.slice(tooltip.lastIndexOf('\n') + 1).trim() : t('overview.empty', 'No quota data yet')
}

function paceForWindow(snap, win) {
  if (!snap || snap.failed || snap.stale) return null
  if (typeof win !== 'string') return win.pace
  return win === 'weekly' ? snap.weeklyPace : snap.sessionPace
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

function why(snap, win, age, t) {
  const layout = snap.pillLayout
  const driver = snap.failed || snap.stale ? snap.windows[0] : layout?.driver
  if (!driver || driver.kind !== win.kind || driver.index !== win.index) return ''
  const reason = snap.failed ? 'failed' : snap.stale ? 'stale' : layout.reason
  let line = t('why.' + reason, '')
  if (reason === 'cooked') line = win.resetAtText ? line.replace('%1', win.resetAtText) : t('why.usedUp', 'Used up.')
  if (reason === 'stale' || (reason === 'failed' && snap.authHelpText)) {
    const advice = snap.authHelpText || t('why.refresh', 'Middle-click to refresh.')
    line = age ? t('why.stale', '').replace('%1', age).replace('%2', win.left + '%') + ' ' + advice : advice
  }
  return line ? win.label + ': ' + line : ''
}
