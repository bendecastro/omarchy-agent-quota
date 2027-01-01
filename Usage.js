const hour = 3600000
const day = 24 * hour
const providerNames = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', grok: 'Grok', muse: 'Muse' }

function agentId(provider) {
  return provider === 'gemini' ? 'agy' : provider
}

function remainingColor(percent) {
  return percent < 10 ? 'urgent' : percent < 20 ? 'warning' : ''
}

// Judge the reading at fetch time, not as the countdown ticks (ADR 0001).
function pace(used, remaining, duration, recent = 0, previous = 0, fraction = remaining / duration) {
  const t = Math.max(0, Math.min(1, fraction))
  const whole = Math.abs(used * 100 - Math.round(used * 100)) <= 1e-9
  const adjusted = whole ? Math.max(0, used - .005) : used
  const average = (adjusted + .25) / (1 - t + .25)
  const short = duration < day
  const rate = short ? Math.max(average, recent) : average
  const share = t > 0 ? Math.max(0, 1 - (1 - adjusted) / rate / t) : 0
  const imminent = !short && recent > 0 && (1 - adjusted) / recent * duration < Math.min(remaining, 2 * hour)
  const delta = Number(((1 - used - t) * 100).toFixed(10))
  const mild = short ? (previous < 0 ? .05 : .10) : (previous < 0 ? .10 : .15)
  // Weekly Hoarding: the lag is at least half the time left (quota left >= 1.5 times time left).
  const hoarding = short ? delta >= 20 : delta >= Number((t * 50).toFixed(10))
  let step = delta >= 7 ? (hoarding ? 2 : 1) : 0
  if (Math.round((1 - used) * 100) === 0 || imminent || delta <= -20 || share >= (previous === -2 ? .28 : .33)) step = -2
  else if (delta <= -7 || share >= mild) step = -1
  return {
    balanceStep: step,
    color: step === -2 ? 'urgent' : step === -1 ? 'warning'
      : step === 2 && !short ? 'surplus' : step === 1 && !short ? '' : 'onPace',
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

function displayText(value, maxLength = 48) {
  return typeof value === 'string' && !/[@<>\r\n]/.test(value) ? value.trim().slice(0, maxLength) : ''
}

function workingTime(start, end, daysOff, limit = Infinity) {
  let total = 0
  while (start < end && total < limit) {
    const date = new Date(start)
    const off = daysOff.includes(date.getDay())
    const next = Math.min(end, date.setHours(24, 0, 0, 0))
    if (!off) total += next - start
    start = next
  }
  return total
}

function lastWorkingDay(now, reset, daysOff) {
  return reset > now && workingTime(now, reset, daysOff, day) < day
}

function readingPace(history, key, reset, duration, fetchedAt, used, daysOff) {
  let series = history[key]
  if (!series || series.reset !== reset) series = history[key] = { reset, entries: [] }
  const entries = series.entries
  const calendar = duration === 7 * day && daysOff?.length ? daysOff.join() : ''
  const changed = series.calendar !== calendar
  const latest = entries[entries.length - 1]
  if (latest && fetchedAt <= latest.fetchedAt) {
    if (!changed) return series
    fetchedAt = latest.fetchedAt
    used = latest.used
  } else entries.push({ fetchedAt, used })
  series.calendar = calendar
  while (fetchedAt - entries[0].fetchedAt > hour / 2) entries.shift()
  const dt = fetchedAt - entries[0].fetchedAt
  const du = used - entries[0].used
  const flat = entries.length >= 3 && entries.slice(-3).every(entry => entry.used === used)
  const recent = !flat && dt >= hour / 6 && du >= .03 - 1e-12 ? (du - .01) / (dt / duration) : 0
  series.sample = { used, reset, fetchedAt, duration, recent }
  series.pace = samplePace(series.sample, daysOff, changed ? 0 : series.pace?.balanceStep)
  return series
}

function samplePace({ used, reset, fetchedAt, duration, recent }, daysOff, previous = 0) {
  let fraction
  if (duration === 7 * day && daysOff?.length) {
    const start = reset - duration
    const total = workingTime(start, reset, daysOff)
    fraction = total ? workingTime(Math.max(start, fetchedAt), reset, daysOff) / total : 0
  }
  return pace(used, reset - fetchedAt, duration, recent, previous, fraction)
}

// Banked resets last about thirty days for every provider; the expiry colour is the share of that left.
const creditLifetime = 30 * day

function creditSummary(kinds, now) {
  const count = kinds.reduce((sum, kind) => sum + (Number.isInteger(kind.available) && kind.available > 0 ? kind.available : 0), 0)
  if (!count) return null
  const summary = { count, expiryText: '', barExpiryText: '', expiryColor: '' }
  const expiries = kinds.map(kind => Date.parse(kind.nextExpiresAt) - now).filter(expiry => expiry > 0)
  if (!expiries.length) return summary
  const expiry = Math.min(...expiries)
  summary.expiryText = countdown(expiry)
  summary.expiryColor = remainingColor(100 * expiry / creditLifetime)
  // The bar shows days alone until the expiry is urgent, whatever that threshold is (owner, 2026-12-23).
  summary.barExpiryText = summary.expiryColor !== 'urgent' && expiry >= day ? `${Math.floor(expiry / day)}d` : summary.expiryText
  return summary
}

function readRecord(provider, record, now, history, settings) {
  const monitorSession = settings.sessionMode !== 'off'
  const data = { provider, windows: [], extraLines: [], sessionPace: null, weeklyPace: null,
    resetCredits: null, fableResetCredits: null, fable: null, plan: '', stale: false, expiredAt: 0, reauth: false, status: 'setup',
    tooltip: 'Set up ' + (providerNames[provider] || provider) + ' in Omarchy' }
  if (!record) return data
  if (record.schemaVersion !== 1 || (record.id && record.id !== agentId(provider))) {
    data.status = 'error'
    data.tooltip = 'Unsupported usage record'
    return data
  }
  if (!record.ready) return data
  data.paused = (provider === "claude" || provider === "grok") && record.usageStatusText === "Limits paused"
  data.plan = displayText(record.tierLabel)
  // Fable resets give back only the Fable week, so they are kept apart from the rest (full and free).
  const credits = record.resetCredits
  if (credits && Number.isInteger(credits.available) && credits.available > 0) {
    const kinds = Array.isArray(credits.kinds) && credits.kinds.length
      ? credits.kinds.filter(kind => kind && typeof kind === 'object')
      : [{ kind: 'free', available: credits.available, nextExpiresAt: credits.nextExpiresAt }]
    data.resetCredits = creditSummary(kinds.filter(kind => kind.kind !== 'fable'), now)
    data.fableResetCredits = creditSummary(kinds.filter(kind => kind.kind === 'fable'), now)
  }

  const limits = Array.isArray(record.limits) ? record.limits.slice(0, 64) : []
  if (!limits.length) {
    const statusText = displayText(record.usageStatusText)
    const authHelp = displayText(record.authHelpText, 240)
    if (authHelp) data.authHelpText = authHelp
    const signedOut = statusText === 'Sign-in expired' || statusText === 'Waiting for auth'
    if (/paused/i.test(statusText) || (statusText && !authHelp && !signedOut)) {
      data.status = 'paused'
      data.tooltip = statusText || 'Limits paused'
    } else if (signedOut) {
      data.status = 'setup'
      data.reauth = true
      data.tooltip = authHelp || statusText
    } else if (authHelp) {
      data.status = 'setup'
      data.tooltip = authHelp
    } else if (data.plan) {
      data.status = 'idle'
      data.tooltip = 'No active quota window'
    }
    return data
  }

  data.authHelpText = displayText(record.authHelpText, 240)
  const statusText = displayText(record.usageStatusText)
  data.reauth = statusText === 'Sign-in expired' || statusText === 'Waiting for auth'
  const age = now - record.limitsFetchedAt
  data.stale = record.limitsStale === true || !Number.isFinite(record.limitsFetchedAt) || age < 0 || age >= hour
  const indices = { weekly: 0, session: 0 }
  const durationCounts = {}
  for (const limit of limits) {
    if (!limit || !Number.isFinite(limit.percent) || limit.percent < 0 || limit.percent > 1) continue
    const labelText = displayText(limit.label)
    const title = displayText(limit.title)
    const scoped = limit.title && !/^(Session|Weekly|Monthly)$/i.test(title) && !windowDuration(title)
    const name = scoped ? title : labelText
    const duration = scoped ? 0 : windowDuration(labelText)
    const left = Math.round((1 - limit.percent) * 100)
    const reset = Date.parse(limit.resetsAt)
    const remaining = reset - now
    if (!duration && /\bfable\b/i.test(name) && !data.fable) {
      data.fable = { label: 'Fable', left, color: remainingColor(left), resetText: '', resetAtText: '' }
      if (remaining > 0) {
        data.fable.resetText = countdown(remaining)
        data.fable.resetAtText = resetAt(new Date(reset), remaining)
      }
      continue
    }
    // Hidden for now (owner, 2026-12-22): the Claude/GPT quota Gemini reports is too small to matter.
    // Delete this line to show it again as extra lines.
    if (!duration && /^claude\/gpt\b/i.test(name)) continue
    if (!duration) {
      if (name) data.extraLines.push({
        text: `${name} — ${left}% left` + (remaining > 0 ? `, resets in ${countdown(remaining)}` : ''),
        exhausted: left === 0,
      })
      continue
    }
    if (monitorSession && duration < day && age >= hour / 2) data.stale = true
    const weekly = duration === 7 * day
    const occurrence = durationCounts[duration] ?? 0
    durationCounts[duration] = occurrence + 1
    if (!weekly && !monitorSession && remaining <= 0) continue
    const label = weekly ? 'Weekly' : duration % hour ? `${duration / 60000}-min` : `${duration / hour}-hour`
    const kind = weekly ? 'weekly' : 'session'
    if (weekly && !data.weeklyResetAt) data.weeklyResetAt = reset
    const win = {
      kind, index: indices[kind]++, occurrence, pace: null, durationMs: duration, label, left, color: remainingColor(left),
      resetsInMs: remaining > 0 ? remaining : 0, resetText: '', resetAtText: '', resetColor: '',
    }
    if ((weekly || monitorSession) && remaining <= 0) {
      data.stale = true
      if (Number.isFinite(reset) && (!data.expiredAt || reset < data.expiredAt)) data.expiredAt = reset
    }
    if (remaining > 0) {
      win.resetText = countdown(remaining)
      win.resetAtText = resetAt(new Date(reset), remaining)
      if (!data.stale) {
        const series = readingPace(history, `${provider}:${kind}:${duration}:${occurrence}`, reset, duration, record.limitsFetchedAt, limit.percent, settings.daysOff)
        win.pace = series.pace
        if (weekly) win.sample = series.sample
        const gauge = weekly ? 'weeklyPace' : 'sessionPace'
        if (!data[gauge] || win.pace.balanceStep < data[gauge].balanceStep) data[gauge] = win.pace
      }
    }
    if (weekly) data.windows.push(win)
    else data.windows.unshift(win)
  }
  if (data.stale) data.sessionPace = data.weeklyPace = null
  const lowest = data.windows.reduce((min, win) => Math.min(min, win.left), 100)
  data.status = data.stale ? 'stale' : lowest <= 10 ? 'critical' : lowest <= 25 ? 'warning' : 'normal'
  data.tooltip = data.windows.map(w => `${w.label}: ${w.left}% left`)
    .concat(data.fable ? [`${data.fable.label}: ${data.fable.left}% left`] : [])
    .concat(data.extraLines.map(line => line.text)).join('\n') || 'No usable limits'
  return data
}

/**
 * Final display snapshot at `now` (epoch ms). ProviderItem adds shownOnBar when publishing.
 * - provider, plan, tooltip, status (setup/idle/paused/error/stale/critical/warning/normal),
 *   boolean setup, idle, stale, reauth, error (also true for no usable windows outside setup/idle/stale).
 * - paused (renewable login), weeklyResetAt (epoch ms, last known during a pause). With days off, lastWorkingDay
 *   marks less than 24 working hours before reset on paused readings and weekly windows.
 * - authHelpText (optional): sanitised collector advice for records with limits.
 * - limitsFetchedAt (epoch ms or undefined), limitsStale (raw refresh flag, not computed stale),
 *   expiredAt (earliest expired monitored window reset epoch ms, or 0).
 * - windows (sessions before weekly): kind ('session'|'weekly'), index within kind, occurrence within duration, pace, durationMs, resetsInMs
 *   (0 if unknown or expired), label, left (integer percent), color, resetText, resetAtText,
 *   resetColor (always plain), nudge (boolean), blockedByWeekly (boolean).
 * - sessionPace, weeklyPace: worst step per kind, null or {balanceStep: -2..2, color}; extraLines: Array<{text, exhausted}>.
 * - resetCredits, fableResetCredits: null or {count, expiryText, barExpiryText, expiryColor}; resetCredits holds
 *   full and free resets, fableResetCredits Fable-only ones. Both texts are empty without a known expiry;
 *   barExpiryText is expiryText without the hours until expiryColor is urgent. expiryColor is warning under six days and
 *   urgent under three.
 * - fable: null or {label, left, color, resetText, resetAtText}, the Fable week, kept out of windows so it never
 *   drives pace, Auto or the bar.
 */
function snapshot(provider, record, now, history = {}, settings = {}) {
  const data = readRecord(provider, record, now, history, settings)
  data.limitsFetchedAt = record && Number.isFinite(record.limitsFetchedAt) ? record.limitsFetchedAt : undefined
  if (data.paused && !data.weeklyResetAt) data.weeklyResetAt = history[`${provider}:weekly:${7 * day}:0`]?.reset
  if (data.paused && settings.daysOff?.length) data.lastWorkingDay = lastWorkingDay(now, data.weeklyResetAt, settings.daysOff)
  data.limitsStale = !!record && record.limitsStale === true
  data.windows = data.windows.slice(0, 6)
  data.extraLines = data.extraLines.slice(0, 6)
  data.tooltip = data.tooltip.slice(0, 1200)
  data.setup = data.status === 'setup'
  data.idle = data.status === 'idle'
  data.error = data.status === 'error' || (!data.setup && !data.idle && !data.stale && !data.windows.length)
  // A pause or reset grace can hold this look past midnight or a settings edit.
  // Retain only the sanitised reading, never the source record or account fields.
  const calendar = String(settings.daysOff || [])
  const result = displayPace(data, now, calendar, now, settings)
  if (!data.stale && !data.paused && data.windows.length)
    Object.defineProperty(result, 'heldAt', { value: displayPace.bind(null, data, now, calendar) })
  return result
}

function displayPace(reading, sampledAt, calendar, now, settings) {
  const data = Object.assign({}, reading, { windows: reading.windows.map(win => Object.assign({}, win)) })
  if (!data.stale && calendar !== String(settings.daysOff || [])) {
    data.weeklyPace = null
    for (const win of data.windows) {
      if (!win.sample) continue
      win.pace = samplePace(win.sample, settings.daysOff)
      if (!data.weeklyPace || win.pace.balanceStep < data.weeklyPace.balanceStep) data.weeklyPace = win.pace
    }
  }
  const showSurplus = settings.unusedQuota !== false && !settings.daysOff?.includes(new Date(now).getDay())
  for (const win of data.windows) {
    delete win.sample
    if (data.stale) win.pace = null
    if (win.kind === 'weekly' && settings.daysOff?.length) win.lastWorkingDay = lastWorkingDay(now, sampledAt + win.resetsInMs, settings.daysOff)
    win.nudge = showSurplus && sessionNudge(win, data)
    win.blockedByWeekly = false
  }
  if (!data.stale) {
    const weeklyWindows = data.windows.filter(win => win.kind === 'weekly')
    const sessionWindows = data.windows.filter(win => win.kind === 'session')
    const weeklyCooked = weeklyWindows.length > 0 && weeklyWindows.every(win => win.left === 0)
    const sessionCooked = sessionWindows.length > 0 && sessionWindows.every(win => win.left === 0)
    const weeklyRed = !weeklyCooked && weeklyWindows.some(win => (win.left > 0 && win.left < 10) || win.pace?.balanceStep === -2)
    data.sessionPace = null
    data.weeklyPace = null
    for (const win of data.windows) {
      if (weeklyCooked && win.kind === 'session' && win.left > 0) {
        win.blockedByWeekly = true
        win.pace = null
        win.color = ''
        continue
      }
      if (!win.pace) continue
      if (win.nudge) {
        win.pace = Object.assign({}, win.pace, { color: 'surplus' })
      } else if ((!showSurplus || win.kind === 'session') && win.pace.balanceStep > 0) {
        win.pace = { balanceStep: 0, color: 'onPace' }
      }
      if (weeklyRed && win.kind === 'session' && win.pace.balanceStep === 0 && win.pace.color === 'onPace') {
        win.pace = { balanceStep: 0, color: '' }
      } else if (sessionCooked && win.kind === 'weekly' && win.pace.balanceStep === 2 && win.pace.color === 'surplus') {
        win.pace = { balanceStep: 2, color: '' }
      }
      const gauge = win.kind === 'weekly' ? 'weeklyPace' : 'sessionPace'
      if (!data[gauge] || win.pace.balanceStep < data[gauge].balanceStep) data[gauge] = win.pace
    }
  }
  return data
}

function sessionNudge(win, data) {
  const pace = win.pace === undefined ? data.sessionPace : win.pace
  return win.durationMs === 5 * hour && win.left > 0 && win.resetsInMs > 0 && win.resetsInMs < hour
    && pace !== null && pace.balanceStep > 0
    && data.weeklyPace !== null && data.weeklyPace.balanceStep >= 1
    && data.windows.some(w => w.kind === 'weekly' && w.left > 0)
}

function snapshotFromText(provider, text, now, history, settings) {
  let record = null
  try {
    if (text) record = JSON.parse(text)
  } catch (error) {
    const data = snapshot(provider, {}, now)
    data.tooltip = 'Invalid usage record'
    return data
  }
  return snapshot(provider, record, now, history, settings)
}

function drainsFromText(text, now) {
  const drains = {}
  let entries
  try { entries = JSON.parse(text) } catch (error) { return drains }
  function timestamp(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN
    const date = new Date(value.slice(0, 10) + 'T00:00:00Z')
    return date.getUTCDate() === Number(value.slice(8, 10)) ? Date.parse(value) : NaN
  }
  for (const provider of Object.keys(providerNames)) {
    const entry = entries?.[provider]
    if (!entry || !['running', 'offered'].includes(entry.state)) continue
    const until = timestamp(entry.until)
    if (!(until > now)) continue
    const reset = entry.reset === null ? null : timestamp(entry.reset)
    if (Number.isNaN(reset)) continue
    const remaining = reset - now
    drains[provider] = {
      state: entry.state, until, reset,
      resetText: remaining > 0 ? countdown(remaining).replace(/h00$/, 'h') : '',
      resetAtText: remaining > 0 ? resetAt(new Date(reset), remaining) : '',
    }
  }
  return drains
}
