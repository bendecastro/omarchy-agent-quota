const priority = ['', 'hoarding', 'nudge', 'mild', 'severe', 'cooked']

function monitorsSession(settings) {
  return settings.sessionMode !== 'off' && (settings.sessionMode !== 'bar' || settings.showPace)
}

const hour = 3600000

// Only a reading that is not stale, failed or error says whether Auto needed the pill.
function rememberFresh(memory, provider, usage, layout) {
  if (!usage.stale && !usage.failed && !usage.error) memory[provider] = layout.autoNeeded
}

// A stale reading whose last fresh layout needed nothing usually means a 5-hour
// window reset after the last fetch; the next poll repairs it. A failing refresh
// shows at once and anything else after the hour Usage.js allows a reading.
function calmStale(snapshot, now, lastFreshAutoNeeded, refreshFailed) {
  const age = now - snapshot.limitsFetchedAt
  return !!snapshot.stale && !snapshot.failed && !snapshot.error && lastFreshAutoNeeded === false
    && age >= 0 && age < hour && !snapshot.windows.some(win => win.left === 0) && refreshFailed !== true
}

// Usage has already computed resetsInMs and nudges at now.
function layout(snapshot, settings, now, graceUntil = 0, lastFreshAutoNeeded, refreshFailed = false) {
  const question = !!(settings.autoMode && (snapshot.stale || snapshot.failed || snapshot.error))
  if (question) {
    const shown = !!(snapshot.failed || snapshot.error)
      || (now >= graceUntil && !calmStale(snapshot, now, lastFreshAutoNeeded, refreshFailed))
    return { question, shown, reason: snapshot.error ? 'error' : snapshot.failed ? 'failed' : 'stale', driver: snapshot.windows[0],
      autoNeeded: shown, sessions: [], weekly: [], showSessionPace: false,
      showWeeklyPace: false, hasLeftSection: false, hasRightSection: false }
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
    const hoarding = isWeek && pace?.balanceStep === 2 && weekStep === 2
    const hoardingLastDay = hoarding && win.resetsInMs > 0 && win.resetsInMs < 86400000
    const urgent = win.left === 0 || severe || win.nudge === true || hoardingLastDay
    const details = isWeek || settings.sessionMode === 'full'
    const showNumber = details && enabled(settings.numberMode, urgent)
    const showCountdown = details && win.resetsInMs > 0 && enabled(settings.countdownMode, urgent)
    const cause = win.left === 0 ? 'cooked' : severe ? 'severe' : mild ? 'mild'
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
  const showSessionPace = settings.showPace && sessions.length > 0 && snapshot.sessionPace !== null
  const showWeeklyPace = settings.showPace && weekly.length > 0 && snapshot.weeklyPace !== null
  const hasDetails = win => win.showNumber || win.showCountdown
  return {
    question, reason, driver, sessions, weekly, autoNeeded, shown, showSessionPace, showWeeklyPace,
    hasLeftSection: showSessionPace || sessions.some(hasDetails),
    hasRightSection: showWeeklyPace || weekly.some(hasDetails),
  }
}

function enabled(mode, urgent) {
  return mode === 'on' || (mode === 'auto' && urgent)
}
