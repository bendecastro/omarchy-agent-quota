const priority = ['', 'hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']

function monitorsSession(settings) {
  return settings.sessionMode !== 'off'
}

const halfHour = 1800000
const hour = 3600000
const resetGraceMs = 90000

function hasZeroLeft(snapshot) {
  return Array.isArray(snapshot.windows) && snapshot.windows.some(win => win.left === 0)
}

function staleLimit(snapshot, settings) {
  const hasSession = Array.isArray(snapshot.windows) && snapshot.windows.some(win => win.kind === 'session')
  return monitorsSession(settings) && hasSession ? halfHour : hour
}

function holdResetGrace(reading, cachedFresh, settings, now, lastRefresh) {
  if (!reading || !reading.stale || reading.limitsStale || reading.error || reading.failed) return false
  if (!cachedFresh || cachedFresh.stale || cachedFresh.failed || cachedFresh.error) return false
  const expiredAt = reading.expiredAt
  if (!Number.isFinite(expiredAt) || expiredAt <= 0 || now < expiredAt || now - expiredAt >= resetGraceMs) return false
  const age = now - cachedFresh.limitsFetchedAt
  if (!(age >= 0 && age < staleLimit(reading, settings))) return false
  if (lastRefresh && lastRefresh.failed
      && (lastRefresh.at >= expiredAt || lastRefresh.fetchedAt === cachedFresh.limitsFetchedAt || lastRefresh.fetchedAt === reading.limitsFetchedAt)) {
    return false
  }
  if (lastRefresh && lastRefresh.at >= expiredAt) {
    return !lastRefresh.failed && lastRefresh.resetExpiredAt === expiredAt
      && (lastRefresh.resetAttempts || 0) < 2
      && reading.limitsFetchedAt >= expiredAt
  }
  return cachedFresh.limitsFetchedAt === reading.limitsFetchedAt
}

// Only a reading that is not stale, failed or error says whether Auto needed the pill.
function rememberFresh(memory, provider, usage, layout) {
  if (!usage.stale && !usage.failed && !usage.error) memory[provider] = layout.autoNeeded
}

// A stale reading whose last fresh layout needed nothing usually means a 5-hour
// window reset after the last fetch; the next poll repairs it. A second failed
// refresh shows at once, and a single failure stays bounded by the staleness limit.
function calmStale(snapshot, settings, now, lastFreshAutoNeeded, refreshFailures) {
  const age = now - snapshot.limitsFetchedAt
  const maxAge = refreshFailures > 0 ? staleLimit(snapshot, settings) : hour
  return !!snapshot.stale && !snapshot.failed && !snapshot.error && lastFreshAutoNeeded === false
    && age >= 0 && age < maxAge && !hasZeroLeft(snapshot) && refreshFailures < 2
}

// Usage has already computed resetsInMs and nudges at now.
function layout(snapshot, settings, now, graceUntil = 0, lastFreshAutoNeeded, refreshFailures) {
  const failures = typeof refreshFailures === 'number' ? refreshFailures : (refreshFailures || snapshot.failed ? 2 : 0)
  const age = now - snapshot.limitsFetchedAt
  const failedQuestion = !!snapshot.failed
    && (failures >= 2 || hasZeroLeft(snapshot) || !(age >= 0 && age < staleLimit(snapshot, settings)))
  const question = !!(settings.autoMode && (snapshot.stale || failedQuestion || snapshot.error))
  if (question) {
    const shown = !!(failedQuestion || snapshot.error)
      || (now >= graceUntil && !calmStale(snapshot, settings, now, lastFreshAutoNeeded, failures))
    return { question, shown, reason: snapshot.error ? 'error' : failedQuestion ? 'failed' : 'stale', driver: snapshot.windows[0],
      autoNeeded: shown, sessions: [], weekly: [], showSessionPace: false,
      showWeeklyPace: false }
  }
  const sessions = []
  const weekly = []
  let reason = ''
  let driver = null
  const weekStep = snapshot.weeklyPace?.balanceStep
  for (const win of snapshot.windows) {
    const isWeek = win.kind === 'weekly'
    if (!isWeek && !monitorsSession(settings)) continue
    const pace = win.pace === undefined ? (isWeek ? snapshot.weeklyPace : snapshot.sessionPace) : win.pace
    // Any monitored deficit about to stop agents reveals, whatever the week's pace (ADR 0002).
    const severe = pace?.balanceStep === -2
    const mild = !isWeek && pace?.balanceStep === -1
    const weeklyLow = isWeek && win.left > 0 && win.left < 10
    const hoarding = isWeek && pace?.balanceStep === 2 && weekStep === 2
    const hoardingLastDay = hoarding && win.resetsInMs > 0 && win.resetsInMs < 86400000
    const urgent = win.left === 0 || severe || weeklyLow || win.nudge === true || hoardingLastDay
    const details = isWeek || settings.sessionMode === 'full'
    const showNumber = details && enabled(settings.numberMode, urgent)
    const showCountdown = details && win.resetsInMs > 0 && enabled(settings.countdownMode, urgent)
    const cause = win.left === 0 ? 'cooked' : severe ? 'severe'
      : weeklyLow && (showNumber || showCountdown) ? 'low' : mild ? 'mild'
      : win.nudge && (showNumber || showCountdown) ? 'nudge' : hoarding ? 'hoarding' : ''
    if (priority.indexOf(cause) > priority.indexOf(reason)) {
      reason = cause
      driver = win
    }
    const side = isWeek ? weekly : sessions
    side.push({ window: win, showNumber, showCountdown })
  }
  const autoNeeded = snapshot.idle ? snapshot.provider !== 'muse' : !!reason
  const shown = !settings.autoMode || (!snapshot.setup && autoNeeded)
  const showSessionPace = sessions.length > 0 && snapshot.sessionPace !== null
  const showWeeklyPace = weekly.length > 0 && snapshot.weeklyPace !== null
  return { question, reason, driver, sessions, weekly, autoNeeded, shown, showSessionPace, showWeeklyPace }
}

function enabled(mode, urgent) {
  return mode === 'on' || (mode === 'auto' && urgent)
}
