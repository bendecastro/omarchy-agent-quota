const priority = ['', 'hoarding', 'lastDay', 'nudge', 'mild', 'severe', 'cooked']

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
  let compact = settings.autoMode
  for (const win of snapshot.windows) {
    const isWeek = win.kind === 'weekly'
    if (!isWeek && !monitorsSession(settings)) continue
    const pace = win.pace === undefined ? (isWeek ? snapshot.weeklyPace : snapshot.sessionPace) : win.pace
    const lastDay = isWeek && win.resetsInMs > 0 && win.resetsInMs < 86400000
    const attention = win.left === 0 || pace?.balanceStep === -2 || lastDay
    const urgent = attention || win.nudge === true
    const details = isWeek || settings.sessionMode === 'full'
    const showNumber = details && enabled(settings.numberMode, urgent)
    const showCountdown = details && win.resetsInMs > 0 && enabled(settings.countdownMode, urgent)
    const cause = win.left === 0 ? 'cooked' : pace?.balanceStep === -2 ? 'severe'
      : pace?.balanceStep === -1 ? 'mild' : win.nudge && (showNumber || showCountdown) ? 'nudge'
      : lastDay ? 'lastDay' : isWeek && pace?.balanceStep === 2 ? 'hoarding' : ''
    if (lastDay || (cause && cause !== 'mild') || showNumber || showCountdown) compact = false
    if (priority.indexOf(cause) > priority.indexOf(reason)) {
      reason = cause
      driver = win
    }
    const side = isWeek ? weekly : sessions
    side.push({ window: win, showNumber, showCountdown })
  }
  const autoNeeded = snapshot.idle ? snapshot.provider !== 'muse' : !!reason
  const shown = !settings.autoMode || (!snapshot.setup && autoNeeded)
  compact = compact && reason === 'mild'
  const showSessionPace = settings.showPace && sessions.length > 0 && snapshot.sessionPace !== null
    && (!compact || snapshot.sessionPace.balanceStep === -1)
  const showWeeklyPace = settings.showPace && weekly.length > 0 && snapshot.weeklyPace !== null
    && (!compact || snapshot.weeklyPace.balanceStep === -1)
  const hasDetails = win => win.showNumber || win.showCountdown
  return {
    question, compact, reason, driver, sessions, weekly, autoNeeded, shown, showSessionPace, showWeeklyPace,
    hasLeftSection: showSessionPace || sessions.some(hasDetails),
    hasRightSection: showWeeklyPace || weekly.some(hasDetails),
  }
}

function enabled(mode, urgent) {
  return mode === 'on' || (mode === 'auto' && urgent)
}
