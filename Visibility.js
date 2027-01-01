const priority = ['', 'credits', 'hoarding', 'nudge', 'mild', 'low', 'severe', 'cooked']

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
  const labelRole = (snapshot.setup || snapshot.reauth || snapshot.error || snapshot.stale) ? 'urgent' : ''
  const failedQuestion = !!snapshot.failed
    && (failures >= 2 || hasZeroLeft(snapshot) || !(age >= 0 && age < staleLimit(snapshot, settings)))
  if (!settings.quietMode && (snapshot.stale || failedQuestion || snapshot.error)) {
    const question = !!(failedQuestion || snapshot.error)
      || (now >= graceUntil && !calmStale(snapshot, settings, now, lastFreshAutoNeeded, failures))
    return { question, shown: !settings.autoMode || question, reason: snapshot.error ? 'error' : failedQuestion ? 'failed' : 'stale', driver: snapshot.windows[0],
      autoNeeded: question, sessions: [], weekly: [], showSessionPace: false,
      showWeeklyPace: false, labelRole, credits: { shown: false, expiry: false } }
  }
  let lastDaySurplus = false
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
    const hoardingLastDay = hoarding && (win.lastWorkingDay ?? (win.resetsInMs > 0 && win.resetsInMs < 86400000))
    if (hoardingLastDay) lastDaySurplus = true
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
  // Banked resets (not Fable ones) show from a warning expiry or a weekly window at 0%, and an
  // urgent expiry reveals the pill with logo and gauges only (ADR 0002, 2026-12-22).
  const banked = settings.showResetCredits !== false ? snapshot.resetCredits : null
  const weeklyOut = Array.isArray(snapshot.windows) && snapshot.windows.some(win => win.kind === 'weekly' && win.left === 0)
  const creditsExpiry = !!banked && banked.expiryColor !== ''
  const credits = { shown: !!banked && (creditsExpiry || weeklyOut), expiry: creditsExpiry }
  if (!reason && banked && banked.expiryColor === 'urgent') reason = 'credits'
  const autoNeeded = !!reason
  if (settings.quietMode) {
    const trusted = !snapshot.stale && !snapshot.error && !snapshot.failed && !snapshot.setup && !snapshot.idle
      && age >= 0 && age < staleLimit(snapshot, settings)
    const redDue = trusted && settings.recentUse
    const showSessionPace = redDue && monitorsSession(settings) && snapshot.sessionPace?.balanceStep === -2
    const showWeeklyPace = (redDue && weekStep === -2) || (trusted && lastDaySurplus)
    return { quiet: true, question: false, shown: showSessionPace || showWeeklyPace, autoNeeded,
      sessions: [], weekly: [], showSessionPace, showWeeklyPace, labelRole, credits: { shown: false, expiry: false } }
  }
  const shown = !settings.autoMode || (!snapshot.setup && autoNeeded)
  const showSessionPace = sessions.length > 0 && snapshot.sessionPace !== null
  const showWeeklyPace = weekly.length > 0 && snapshot.weeklyPace !== null
  return { question: false, reason, driver, sessions, weekly, autoNeeded, shown, showSessionPace, showWeeklyPace, labelRole, credits }
}

function enabled(mode, urgent) {
  return mode === 'on' || (mode === 'auto' && urgent)
}

function ensureMemory(memory) {
  if (!memory.autoNeeded) memory.autoNeeded = {}
  if (!memory.lastDrop) memory.lastDrop = {}
  if (!memory.snapshots) memory.snapshots = {}
  return memory
}

function clearProvider(memory, provider) {
  if (!memory || !provider) return
  if (memory.autoNeeded) delete memory.autoNeeded[provider]
  if (memory.lastDrop) delete memory.lastDrop[provider]
  if (memory.snapshots) delete memory.snapshots[provider]
}

function publish(provider, reading, settings, state, now) {
  const pubState = state || {}
  const refreshHistory = pubState.refreshHistory || {}
  const graceUntil = pubState.graceUntil ?? 0
  const agentId = pubState.agentId || (p => p)
  const memory = ensureMemory(pubState.memory || {})
  const last = refreshHistory[agentId(provider)]
  const autoMode = settings.autoMode !== undefined
    ? !!settings.autoMode
    : Array.isArray(settings.autoProviders) && settings.autoProviders.includes(provider)
  const quiet = settings.quietProviders?.includes(provider)
  const previous = memory.snapshots[provider]
  if (!(reading.limitsFetchedAt < previous?.limitsFetchedAt) && !reading.paused && !reading.stale && !reading.error && !(last?.failed && last.fetchedAt === reading.limitsFetchedAt)) {
    if (reading.limitsFetchedAt > previous?.limitsFetchedAt && reading.limitsFetchedAt !== last?.renewalFetch
        && !pubState.renewals?.includes(agentId(provider)) && reading.windows.some(win =>
      previous.windows.some(old => old.kind === win.kind && old.durationMs === win.durationMs && old.occurrence === win.occurrence && old.left > win.left))) {
      memory.lastDrop[provider] = reading.limitsFetchedAt
    }
    memory.snapshots[provider] = reading
  }
  const sinceDrop = now - memory.lastDrop[provider]
  const layoutSettings = Object.assign({}, settings, { quietMode: quiet, autoMode: !quiet && autoMode, recentUse: sinceDrop >= 0 && sinceDrop < hour })
  let cachedFresh = memory.snapshots[provider]
  if ((reading.paused || reading.stale) && cachedFresh?.heldAt) cachedFresh = cachedFresh.heldAt(now, settings)
  if (reading.paused) {
    const enabled = provider === 'claude' ? settings.renewClaude !== false : settings.renewGrok !== false
    const renewalFailed = enabled && last?.renewalFailures >= 2 && !(reading.limitsFetchedAt > last.fetchedAt)
    const age = now - cachedFresh?.limitsFetchedAt
    const hold = (enabled || !autoMode) && !quiet && !renewalFailed && cachedFresh?.windows.length > 0
      && age >= 0 && age < staleLimit(cachedFresh, settings)
    const paused = Object.assign({}, reading, { stale: true })
    const pillLayout = layout(hold ? cachedFresh : paused, layoutSettings, now)
    if (!hold) {
      pillLayout.shown = !quiet && (!autoMode || renewalFailed)
      pillLayout.question = pillLayout.shown
    }
    const usage = Object.assign({}, hold ? cachedFresh : reading, { paused: true, stale: true,
      renewal: renewalFailed ? 'failed' : enabled && !quiet ? 'due' : '' })
    return withDrain(usage, pillLayout, pubState.drains?.[provider], now)
  }
  const effective = !quiet && holdResetGrace(reading, cachedFresh, layoutSettings, now, last) ? cachedFresh : reading
  const sameFetch = !!last?.failed && last.fetchedAt === effective.limitsFetchedAt
  const failed = sameFetch && !effective.error && !effective.stale && !effective.setup && !effective.idle
  const failures = sameFetch ? (last.failures ?? 2) : 0
  const usage = Object.assign({}, effective, { failed })
  const pillLayout = layout(usage, layoutSettings, now, graceUntil, memory.autoNeeded[provider], failures)
  // Auto mutes Hoarding when the session is Cooked. A due Quiet gauge must still explain itself.
  if (quiet && pillLayout.showWeeklyPace && usage.weeklyPace.balanceStep === 2) {
    usage.weeklyPace = Object.assign({}, usage.weeklyPace, { color: 'surplus' })
  }
  if (effective === reading) {
    rememberFresh(memory.autoNeeded, provider, usage, pillLayout)
  }
  const published = pillLayout.question && usage.failed
    ? Object.assign({}, usage, { sessionPace: null, weeklyPace: null })
    : usage
  return withDrain(published, pillLayout, pubState.drains?.[provider], now)
}

function withDrain(usage, pillLayout, drain, now) {
  if (drain && drain.until > now) {
    usage.drain = drain
    pillLayout.shown = true
  }
  return Object.assign({}, usage, { pillLayout, shownOnBar: pillLayout.shown })
}

function publishAll(settings, records, state, now) {
  const base = state || {}
  const sharedState = base.memory ? base : Object.assign({}, base, { memory: {} })
  const snapshots = {}
  const providers = settings && Array.isArray(settings.providers) ? settings.providers : []
  for (const provider of providers) {
    snapshots[provider] = publish(provider, records[provider], settings, sharedState, now)
  }
  return snapshots
}
