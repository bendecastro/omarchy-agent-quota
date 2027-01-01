const maxAge = 300000
const floorMs = 180000
const collectorReuseMs = 15000
const resetSettleMs = 10000
const resetRetryDelayMs = 30000
const resetGraceMs = 90000

function wakeUntil(lastTick, now, until, completed = 0) {
  if (now - lastTick > 120000) until = now + floorMs
  return now >= until || completed >= until - floorMs ? 0 : until
}

function freshWithin(record, now, windowMs) {
  const fetched = record.limitsFetchedAt
  return !record.limitsStale && Number.isFinite(fetched) && fetched > 0 && fetched <= now && now - fetched < windowMs
}

function overdue(record, now) {
  const fetched = record.limitsFetchedAt
  return !Number.isFinite(fetched) || fetched <= 0 || fetched > now || now - fetched > maxAge
}

function resetDue(record, last, now) {
  const expiredAt = record && record.expiredAt
  const fetched = record && record.limitsFetchedAt
  if (!Number.isFinite(expiredAt) || expiredAt <= 0 || now < expiredAt + resetSettleMs) return false
  if (!Number.isFinite(fetched) || fetched <= 0 || now - fetched < collectorReuseMs) return false
  if (!last || last.at < expiredAt) return fetched < expiredAt
  return !last.failed && last.resetExpiredAt === expiredAt
    && (last.resetAttempts || 0) < 2
    && now - last.at >= resetRetryDelayMs
    && now - expiredAt < resetGraceMs
}

function clearAgent(state, agent) {
  if (state.history) delete state.history[agent]
  if (state.feedback) delete state.feedback[agent]
}

function nextResetWakeMs(records, history, now) {
  let minDelay = 0
  for (const id of Object.keys(records || {})) {
    const record = records[id]
    const expiredAt = record && record.expiredAt
    const fetched = record && record.limitsFetchedAt
    if (record?.paused || !Number.isFinite(expiredAt) || expiredAt <= 0 || !Number.isFinite(fetched) || fetched <= 0) continue
    if (now >= expiredAt + resetGraceMs) continue
    const last = history && history[id]
    let target = 0
    if (!last || last.at < expiredAt) {
      if (fetched < expiredAt) target = Math.max(expiredAt + resetSettleMs, fetched + collectorReuseMs)
    } else if (!last.failed && last.resetExpiredAt === expiredAt && (last.resetAttempts || 0) < 2) {
      target = Math.max(last.at + resetRetryDelayMs, fetched + collectorReuseMs)
    }
    if (!target || target >= expiredAt + resetGraceMs || target - now > maxAge) continue
    const delay = Math.max(100, target - now)
    if (!minDelay || delay < minDelay) minDelay = delay
  }
  return minDelay
}

function command(records, history, now, force, running, bypassFloor = false, preferences = {}, wake = false, renewals = []) {
  if (running) return []
  const agents = Object.keys(records).filter(id => {
    const last = history[id]
    const record = records[id]
    if (record.paused) {
      const enabled = id === 'claude' ? preferences.renewClaude !== false : preferences.renewGrok !== false
      const left = record.weeklyResetAt - now
      const wanted = !preferences.quietProviders?.includes(id) || (record.lastWorkingDay ?? (left > 0 && left < 86400000))
      const waited = wake || !last?.renewalFailures || now - last.renewedAt >= (last.renewalFailures === 1 ? maxAge : 3600000)
      const renew = enabled && (force || (wanted && waited))
      if (renew) renewals.push(id)
      if (renew || force) return true
      // Otherwise keep rereading as usual: the user's own app may have renewed the login.
    }
    const dueForReset = resetDue(records[id], last, now)
    if (!bypassFloor && !dueForReset && last && now - last.at < (force ? floorMs : last.delay)) return false
    if (!bypassFloor && !dueForReset && force && freshWithin(records[id], now, floorMs)) return false
    return force || dueForReset || overdue(records[id], now)
  })
  return agents.length ? ['omarchy-agent-usage-update', '--limits-only'].concat(agents) : []
}

function finished(history, agents, before, after, now, renewals = []) {
  const next = Object.assign({}, history)
  for (const id of agents) {
    const record = after[id] || {}
    const unchanged = record.limitsFetchedAt === before[id].limitsFetchedAt && !freshWithin(record, now, collectorReuseMs)
    const failed = overdue(record, now) || record.limitsStale || record.paused || unchanged
    const prev = history[id]
    const prevFailures = prev?.failed ? (prev.failures ?? 1) : 0
    const failures = failed ? prevFailures + 1 : 0
    const delay = !failed ? maxAge : failures === 1 ? maxAge : Math.min(900000, (prev ? prev.delay : maxAge) * 2)
    const afterExp = record.expiredAt > 0 && now >= record.expiredAt ? record.expiredAt : 0
    const beforeExp = before[id]?.expiredAt > 0 && now >= before[id].expiredAt ? before[id].expiredAt : 0
    const trackedReset = afterExp || beforeExp
    const resetAttempts = trackedReset ? (prev?.resetExpiredAt === trackedReset ? (prev.resetAttempts || 0) + 1 : 1) : 0
    next[id] = { at: now, failed: !!failed, failures, fetchedAt: record.limitsFetchedAt, delay,
      resetExpiredAt: trackedReset, resetAttempts }
    if (renewals.includes(id)) next[id].renewalFetch = record.limitsFetchedAt
    if (renewals.includes(id) && !record.reauth && (failed || record.stale || record.error))
      Object.assign(next[id], { failed: true, renewalFailures: (prev?.renewalFailures || 0) + 1, renewedAt: now })
    else if (record.paused && prev?.renewalFailures && !(record.limitsFetchedAt > prev.fetchedAt))
      Object.assign(next[id], { renewalFailures: prev.renewalFailures, renewedAt: prev.renewedAt })
  }
  return next
}

// Every bar widget instance (one per monitor) passes the same state object, so
// at most one update runs per shell and the history and backoff are shared.
function claim(state, records, now, force, bypassFloor = false, preferences = {}, wake = false) {
  if (!state.running) {
    state.renewals = []
    for (const id of Object.keys(records)) {
      const last = state.history[id]
      if (last?.renewalFailures && (!records[id].paused || records[id].limitsFetchedAt > last.fetchedAt)) clearAgent(state, id)
    }
  }
  const next = command(records, state.history, now, force, state.running, bypassFloor, preferences, wake, state.renewals)
  if (!next.length && !force) return next
  const feedback = state.running ? Object.assign({}, state.feedback) : {}
  if (next.length) state.activeAgents = next.slice(2)
  // The post-sign-in read forces a fetch but isn't a refresh click.
  if (force && !bypassFloor) for (const id of Object.keys(records)) {
    if (state.activeAgents?.includes(id)) feedback[id] = 'running'
    else if (state.running) feedback[id] = 'busy'
    else {
      const record = records[id]
      feedback[id] = state.history[id]?.failed || record.limitsStale || overdue(record, now) ? 'failed' : 'skipped'
    }
  }
  state.feedback = feedback
  if (next.length) state.running = true
  return next
}

function release(state, started, before, after, now) {
  state.history = finished(state.history, started.slice(2), before, after, now, state.renewals)
  state.feedback = Object.assign({}, state.feedback)
  for (const id of Object.keys(state.feedback)) {
    if (state.feedback[id] === 'busy') delete state.feedback[id]
  }
  for (const id of started.slice(2)) {
    if (state.history[id].failed) state.feedback[id] = 'failed'
    else if (state.feedback[id] === 'running') state.feedback[id] = 'updated'
  }
  state.activeAgents = []
  state.completed = now
  state.running = false
}

// Only fixed commands enter the script. Collector arguments stay separate, even on failure.
// A hung app holds the one refresh lock for up to a minute, so other providers wait that long.
// Without the key variables Claude renews the saved login instead of using an API key.
// Its usage page renews a login within 5 minutes of expiry or past it, and uses no tokens.
const renewCommands = {
  claude: 'claude -p "/usage" --output-format json --no-session-persistence --safe-mode --strict-mcp-config --tools ""',
  grok: 'grok models'
}

function processCommand(update, renewals) {
  if (!renewals.length) return update
  const script = renewals.map(id => '(cd / && unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN && timeout -k 2 60 ' + renewCommands[id] + ') </dev/null >/dev/null 2>&1').join('\n')
  return ['/bin/sh', '-c', script + '\nexec "$@"', 'renew'].concat(update)
}
