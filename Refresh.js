const maxAge = 300000
const floorMs = 180000
const collectorReuseMs = 15000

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
  if (!Number.isFinite(expiredAt) || expiredAt <= 0 || expiredAt > now) return false
  if (!Number.isFinite(fetched) || fetched <= 0 || fetched >= expiredAt) return false
  if (now - fetched < collectorReuseMs) return false
  return !last || last.at < expiredAt
}

function command(records, history, now, force, running) {
  if (running) return []
  const agents = Object.keys(records).filter(id => {
    const last = history[id]
    const dueForReset = resetDue(records[id], last, now)
    if (!dueForReset && last && now - last.at < (force ? floorMs : last.delay)) return false
    if (!dueForReset && force && freshWithin(records[id], now, floorMs)) return false
    return force || dueForReset || overdue(records[id], now)
  })
  return agents.length ? ['omarchy-agent-usage-update', '--limits-only'].concat(agents) : []
}

function finished(history, agents, before, after, now) {
  const next = Object.assign({}, history)
  for (const id of agents) {
    const record = after[id] || {}
    const unchanged = record.limitsFetchedAt === before[id].limitsFetchedAt && !freshWithin(record, now, collectorReuseMs)
    const failed = overdue(record, now) || record.limitsStale || unchanged
    const prev = history[id]
    const prevFailures = prev?.failed ? (prev.failures ?? 1) : 0
    const failures = failed ? prevFailures + 1 : 0
    const delay = !failed ? maxAge : failures === 1 ? maxAge : Math.min(900000, (prev ? prev.delay : maxAge) * 2)
    next[id] = { at: now, failed: !!failed, failures, fetchedAt: record.limitsFetchedAt, delay }
  }
  return next
}

// Every bar widget instance (one per monitor) passes the same state object, so
// at most one update runs per shell and the history and backoff are shared.
function claim(state, records, now, force) {
  const next = command(records, state.history, now, force, state.running)
  if (!next.length && !force) return next
  const feedback = state.running ? Object.assign({}, state.feedback) : {}
  for (const id of Object.keys(records)) {
    if (next.includes(id)) feedback[id] = 'running'
    else if (force && state.running && feedback[id] !== 'running') feedback[id] = 'busy'
    else if (force && !state.running) {
      const record = records[id]
      feedback[id] = state.history[id]?.failed || record.limitsStale || overdue(record, now) ? 'failed' : 'skipped'
    }
  }
  state.feedback = feedback
  if (next.length) state.running = true
  return next
}

function release(state, started, before, after, now) {
  state.history = finished(state.history, started.slice(2), before, after, now)
  state.feedback = Object.assign({}, state.feedback)
  for (const id of Object.keys(state.feedback)) {
    if (state.feedback[id] === 'busy') delete state.feedback[id]
  }
  for (const id of started.slice(2)) {
    state.feedback[id] = state.history[id].failed ? 'failed' : 'updated'
  }
  state.completed = now
  state.running = false
}

function detach(widgets, root, shared, started, now) {
  const survivors = widgets.filter(widget => widget !== root)
  const writer = root.saveQueue.length ? survivors[0] : undefined
  // Destroying the Process skips its stop handler. Treat the interrupted batch as failed.
  const released = root.ownsRefresh ? Object.assign({}, shared) : undefined
  if (released) release(released, started, root.beforeRefresh, {}, now)
  return { widgets: survivors, writer, released }
}
