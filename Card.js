function statusSummary(snap, t) {
  const tooltip = snap && snap.tooltip ? snap.tooltip.trim() : ''
  return tooltip ? tooltip.slice(tooltip.lastIndexOf('\n') + 1).trim() : t('overview.empty', 'No quota data yet')
}

function paceForWindow(snap, kind) {
  if (!snap) return null
  return kind === 'weekly' ? snap.weeklyPace : snap.sessionPace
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
