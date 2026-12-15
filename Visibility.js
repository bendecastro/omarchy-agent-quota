// Usage has already computed resetsInMs and nudges at now.
function layout(snapshot, settings, now) {
  const sessions = []
  const weekly = []
  const barOnlyWithoutPace = settings.sessionMode === 'bar' && !settings.showPace
  let autoNeeded = snapshot.weeklyPace !== null && snapshot.weeklyPace.balanceStep === 2
  for (const win of snapshot.windows) {
    const isWeek = win.kind === 'weekly'
    if (!isWeek && (settings.sessionMode === 'off' || barOnlyWithoutPace)) continue
    const pace = isWeek ? snapshot.weeklyPace : snapshot.sessionPace
    const attention = win.left === 0 || (pace !== null && pace.balanceStep === -2)
      || (isWeek && win.resetsInMs > 0 && win.resetsInMs < 86400000)
    const urgent = attention || win.nudge === true
    const details = isWeek || settings.sessionMode === 'full'
    const showNumber = details && enabled(settings.numberMode, urgent)
    const showCountdown = details && win.resetsInMs > 0 && enabled(settings.countdownMode, urgent)
    if (attention || (urgent && (showNumber || showCountdown))) autoNeeded = true
    const side = isWeek ? weekly : sessions
    side.push({ window: win, showNumber, showCountdown })
  }
  if (snapshot.idle) autoNeeded = snapshot.provider !== 'muse'
  const shown = !settings.autoMode || (!snapshot.setup && autoNeeded)
  const showSessionPace = settings.showPace && sessions.length > 0 && snapshot.sessionPace !== null
  const showWeeklyPace = settings.showPace && weekly.length > 0 && snapshot.weeklyPace !== null
  const hasDetails = win => win.showNumber || win.showCountdown
  return {
    sessions, weekly, autoNeeded, shown, showSessionPace, showWeeklyPace,
    hasLeftSection: showSessionPace || sessions.some(hasDetails),
    hasRightSection: showWeeklyPace || weekly.some(hasDetails),
  }
}

function enabled(mode, urgent) {
  return mode === 'on' || (mode === 'auto' && urgent)
}
