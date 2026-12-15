const hour = 3600000
const day = 24 * hour

function agentId(provider) {
  return provider === 'gemini' ? 'agy' : provider
}

function remainingColor(percent) {
  return percent < 10 ? 'urgent' : percent < 20 ? 'warning' : ''
}

// Points alone cannot warn near a reset: quota left minus time left never drops below minus
// the time left. After a tenth of the window, a deficit comes from when the quota runs out at
// the average rate so far: how early, in percent of the window (100 * deficit points / used),
// or how much of the time left would pass without quota, whichever is more alarming (ADR 0001).
function pace(used, remaining, duration) {
  const left = 100 - used * 100
  const timeLeft = Math.min(100, remaining / duration * 100)
  const delta = Number((left - timeLeft).toFixed(10))
  let step = delta <= -20 ? -2 : delta <= -7 ? -1 : delta >= 20 ? 2 : delta >= 7 ? 1 : 0
  if (left <= 0) step = -2
  else if (delta < 0 && timeLeft <= 90) {
    const early = Number((-100 * delta / (100 - left)).toFixed(10))
    const without = Number((100 * early / timeLeft).toFixed(10))
    step = early >= 20 || without >= 33 ? -2 : early >= 5 || without >= 10 ? -1 : 0
  }
  return {
    balanceStep: step,
    color: step === -2 ? 'urgent' : step === -1 ? 'warning'
      : step > 0 && duration === 7 * day ? '#cba6f7' : '#a6e3a1',
  }
}

function countdown(ms) {
  const hours = Math.floor(ms / hour)
  const minutes = Math.floor(ms / 60000) % 60
  return hours >= 24 ? `${Math.floor(hours / 24)}d${hours % 24}h`
    : hours ? `${hours}h${String(minutes).padStart(2, '0')}` : `${minutes}m`
}

function updateAge(fetched, now) {
  if (!Number.isFinite(fetched) || fetched <= 0 || fetched > now) return ""
  return now - fetched < 60000 ? "now" : countdown(now - fetched)
}

function resetAt(date, remaining) {
  const time = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
  if (remaining < day) return time
  const weekday = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[date.getDay()]
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[date.getMonth()]
  return `${weekday}, ${date.getDate()} ${month}, ${time}`
}

function windowDuration(label) {
  if (/^Weekly( \(7-day\))?$/i.test(label)) return 7 * day
  if (label === '5-hour') return 5 * hour
  const match = /^(?:Session \((\d+)(-hour|m)\)|(\d+)(h|m) window)$/.exec(label)
  if (!match) return 0
  const duration = Number(match[1] || match[3]) * ((match[2] || match[4]) === 'm' ? 60000 : hour)
  return duration < day ? duration : 0
}

function displayText(value) {
  return typeof value === 'string' && !/[@<>\r\n]/.test(value) ? value.trim().slice(0, 48) : ''
}

function readRecord(provider, record, now) {
  const data = { provider, windows: [], extraLines: [], sessionPace: null, weeklyPace: null,
    resetCredits: null, plan: '', stale: false, status: 'setup', tooltip: 'Set up ' + provider + ' in Omarchy' }
  if (!record) return data
  if (record.schemaVersion !== 1 || (record.id && record.id !== agentId(provider))) {
    data.status = 'error'
    data.tooltip = 'Unsupported usage record'
    return data
  }
  if (!record.ready) return data
  data.plan = displayText(record.tierLabel)
  const credits = record.resetCredits
  if (credits && Number.isInteger(credits.available) && credits.available > 0) {
    data.resetCredits = { count: credits.available, expiryText: '', expiryColor: '' }
    const expiry = Date.parse(credits.nextExpiresAt) - now
    if (expiry > 0 && expiry < 15 * day) {
      data.resetCredits.expiryText = expiry >= day ? `${Math.floor(expiry / day)}d` : `${Math.max(1, Math.floor(expiry / hour))}h`
      const lifetime = (provider === 'codex' ? 14 : 30) * day
      data.resetCredits.expiryColor = remainingColor(Math.round(100 * expiry / lifetime))
    }
  }

  const limits = Array.isArray(record.limits) ? record.limits.slice(0, 64) : []
  if (!limits.length) {
    if (/paused/i.test(record.usageStatusText) || (record.usageStatusText && !record.authHelpText)) {
      data.status = 'paused'
      data.tooltip = displayText(record.usageStatusText) || 'Limits paused'
    } else if (!record.authHelpText && data.plan) {
      data.status = 'idle'
      data.tooltip = 'No active quota window'
    }
    return data
  }

  const age = now - record.limitsFetchedAt
  data.stale = record.limitsStale === true || !Number.isFinite(record.limitsFetchedAt) || age < 0 || age > hour
  for (const limit of limits) {
    if (!limit || !Number.isFinite(limit.percent) || limit.percent < 0 || limit.percent > 1) continue
    const labelText = displayText(limit.label)
    const title = displayText(limit.title)
    const scoped = limit.title && !/^(Session|Weekly|Monthly)$/i.test(title) && !windowDuration(title)
    const name = scoped ? title : labelText
    const duration = scoped ? 0 : windowDuration(labelText)
    const left = Math.round(100 - limit.percent * 100)
    const reset = Date.parse(limit.resetsAt)
    const remaining = reset - now
    if (!duration) {
      if (name) data.extraLines.push(`${name} — ${left}% left` + (remaining > 0 ? `, resets in ${countdown(remaining)}` : ''))
      continue
    }
    const weekly = duration === 7 * day
    const label = weekly ? 'Weekly' : duration % hour ? `${duration / 60000}-min` : `${duration / hour}-hour`
    const win = {
      kind: weekly ? 'weekly' : 'session', durationMs: duration, label, left, color: remainingColor(left),
      resetsInMs: remaining > 0 ? remaining : 0, resetText: '', resetAtText: '', resetColor: '',
    }
    if (remaining <= 0) data.stale = true
    if (remaining > 0) {
      win.resetText = countdown(remaining)
      win.resetAtText = resetAt(new Date(reset), remaining)
      data[weekly ? 'weeklyPace' : 'sessionPace'] = pace(limit.percent, remaining, duration)
    }
    if (weekly) data.windows.push(win)
    else data.windows.unshift(win)
  }
  if (data.stale) data.sessionPace = data.weeklyPace = null
  const lowest = data.windows.reduce((min, win) => Math.min(min, win.left), 100)
  data.status = data.stale ? 'stale' : lowest <= 10 ? 'critical' : lowest <= 25 ? 'warning' : 'normal'
  data.tooltip = data.windows.map(w => `${w.label}: ${w.left}% left`).concat(data.extraLines).join('\n') || 'No usable limits'
  return data
}

/**
 * Final display snapshot at `now` (epoch ms). ProviderItem adds shownOnBar when publishing.
 * - provider, plan, tooltip, status (setup/idle/paused/error/stale/critical/warning/normal),
 *   boolean setup, idle, stale, error (also true for no usable windows outside setup/idle/stale).
 * - limitsFetchedAt (epoch ms or undefined), limitsStale (raw refresh flag, not computed stale).
 * - windows (sessions before weekly): kind ('session'|'weekly'), durationMs, resetsInMs
 *   (0 if unknown or expired), label, left (integer percent), color, resetText, resetAtText,
 *   resetColor (always plain), nudge (boolean).
 * - sessionPace, weeklyPace: null or {balanceStep: -2..2, color}; extraLines: string[].
 * - resetCredits: null or {count, expiryText, expiryColor}; empty strings without near expiry.
 */
function snapshot(provider, record, now) {
  const data = readRecord(provider, record, now)
  data.limitsFetchedAt = record && Number.isFinite(record.limitsFetchedAt) ? record.limitsFetchedAt : undefined
  data.limitsStale = !!record && record.limitsStale === true
  data.windows = data.windows.slice(0, 6)
  data.extraLines = data.extraLines.slice(0, 6)
  data.tooltip = data.tooltip.slice(0, 1200)
  data.setup = data.status === 'setup'
  data.idle = data.status === 'idle'
  data.error = data.status === 'error' || (!data.setup && !data.idle && !data.stale && !data.windows.length)
  for (const win of data.windows) {
    win.nudge = sessionNudge(win, data)
    if (win.nudge) data.sessionPace.color = '#cba6f7'
  }
  return data
}

function sessionNudge(win, data) {
  return win.durationMs === 5 * hour && win.left > 0 && win.resetsInMs > 0 && win.resetsInMs < hour
    && data.sessionPace !== null && data.sessionPace.balanceStep > 0
    && data.weeklyPace !== null && data.weeklyPace.balanceStep >= 0
    && data.windows.some(w => w.kind === 'weekly' && w.left > 0)
}

function snapshotFromText(provider, text, now) {
  let record = null
  try {
    if (text) record = JSON.parse(text)
  } catch (error) {
    const data = snapshot(provider, {}, now)
    data.tooltip = 'Invalid usage record'
    return data
  }
  return snapshot(provider, record, now)
}
