const priority = ['', 'hoarding', 'nudge', 'severe', 'cooked']

function monitorsSession(settings) {
  return settings.sessionMode !== 'off' && (settings.sessionMode !== 'bar' || settings.showPace)
}

// Usage has already computed resetsInMs and nudges at now.
function layout(snapshot, settings, now, graceUntil = 0) {
  const question = !!(settings.autoMode && (snapshot.stale || snapshot.failed || snapshot.error))
  if (question) {
    const shown = !!(snapshot.failed || snapshot.error) || now >= graceUntil
    return { question, shown, reason: snapshot.error ? 'error' : snapshot.failed ? 'failed' : 'stale', driver: snapshot.windows[0],
      autoNeeded: shown, sessions: [], weekly: [], showSessionPace: false,
      showWeeklyPace: false, hasLeftSection: false, hasRightSection: false }
  }
  const sessions = []
  const weekly = []
  let reason = ''
  let driver = null
  // With the week behind, hitting the 5-hour cap is the goal, not a deficit (ADR 0002).
  const weekStep = snapshot.weeklyPace?.balanceStep
  const weekNotBehind = weekStep === undefined || weekStep <= 0
  for (const win of snapshot.windows) {
    const isWeek = win.kind === 'weekly'
    if (!isWeek && !monitorsSession(settings)) continue
    const pace = win.pace === undefined ? (isWeek ? snapshot.weeklyPace : snapshot.sessionPace) : win.pace
    const severe = pace?.balanceStep === -2 && (isWeek || weekNotBehind)
    const hoarding = isWeek && pace?.balanceStep === 2 && weekStep === 2
    const hoardingLastDay = hoarding && win.resetsInMs > 0 && win.resetsInMs < 86400000
    const urgent = win.left === 0 || severe || win.nudge === true || hoardingLastDay
    const details = isWeek || settings.sessionMode === 'full'
    const showNumber = details && enabled(settings.numberMode, urgent)
    const showCountdown = details && win.resetsInMs > 0 && enabled(settings.countdownMode, urgent)
    const cause = win.left === 0 ? 'cooked' : severe ? 'severe'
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
