const maxAge = 300000

function overdue(record, now) {
  const fetched = record.limitsFetchedAt
  return !Number.isFinite(fetched) || fetched <= 0 || fetched > now || now - fetched > maxAge
}

function command(records, history, now, force, running) {
  if (running) return []
  const agents = Object.keys(records).filter(id => {
    const last = history[id]
    if (last && now - last.at < (force ? 180000 : last.delay)) return false
    return force || overdue(records[id], now)
  })
  return agents.length ? ['omarchy-agent-usage-update', '--limits-only'].concat(agents) : []
}

function finished(history, agents, before, after, now) {
  const next = Object.assign({}, history)
  for (const id of agents) {
    const record = after[id] || {}
    const failed = overdue(record, now) || record.limitsStale || record.limitsFetchedAt === before[id].limitsFetchedAt
    const delay = history[id] ? history[id].delay : maxAge
    next[id] = { at: now, delay: failed ? Math.min(900000, delay * 2) : maxAge }
  }
  return next
}

// Every bar widget instance (one per monitor) passes the same state object, so
// at most one update runs per shell and the history and backoff are shared.
function claim(state, records, now, force) {
  const next = command(records, state.history, now, force, state.running)
  if (next.length) state.running = true
  return next
}

function release(state, started, before, after, now) {
  state.history = finished(state.history, started.slice(2), before, after, now)
  state.running = false
}
