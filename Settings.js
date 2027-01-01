var supportedProviders = ["claude", "codex", "gemini", "grok", "muse"]
const modes = ["auto", "off", "on"]
const switches = { on: true, off: false }
const options = {
  "5-hour-window": { comment: "5-hour window: full, gauge, off", fallback: "full", key: "sessionMode", values: { full: "full", gauge: "bar", off: "off" } },
  percentages: { comment: "Percentages and reset countdowns on the bar: on, auto, off", fallback: "auto", key: "numberMode", values: modes },
  countdowns: { width: 11, fallback: "auto", key: "countdownMode", values: modes },
  "banked-resets": { comment: "Badge for banked resets: on, off", fallback: true, key: "showResetCredits", values: switches },
  "font-size": { comment: "Text size, and space on each side, in pixels", key: "fontSize", min: 8, fallback: 11 },
  margin: { width: 9, key: "horizontalMargin", min: 0, fallback: 7.5 }
}
const providerModes = ["auto", "off", "on"]

function providerList(raw, allowed, fallback) {
  if (!Array.isArray(raw)) return fallback.slice()
  const list = []
  for (const entry of raw) {
    const id = String(entry).toLowerCase()
    if (allowed.includes(id) && !list.includes(id)) list.push(id)
  }
  return list
}

function read(settings) {
  settings = settings || {}
  const providers = providerList(settings.providers, supportedProviders, supportedProviders)
  const autoProviders = settings.autoProviders == null ? providers.slice() : providerList(settings.autoProviders, providers, [])
  const result = { providers, autoProviders }
  for (const { key, values, min, fallback } of Object.values(options)) {
    let value = settings[key]
    if (!values) {
      const size = Number(value)
      value = size && Number.isFinite(size) ? Math.max(min, size) : fallback
    } else {
      if (typeof value === "string") value = value.toLowerCase()
      if (!Object.values(values).includes(value)) value = fallback
    }
    result[key] = value
  }
  return result
}

function apply(current, change) {
  const { key, value } = change
  const next = Object.assign({}, current)
  const writes = []
  function write(name, data) {
    next[name] = data
    writes.push({ key: name, value: data })
  }
  if (Object.values(options).some(o => o.key === key && o.values && Object.values(o.values).includes(value))) write(key, value)
  if (key === "detailMode" && modes.includes(value)) {
    for (const name of ["numberMode", "countdownMode"]) {
      if (current[name] !== value) write(name, value)
    }
  }
  if (key === "providerMode" && value && supportedProviders.includes(value.id) && modes.includes(value.mode)) {
    const { id, mode } = value
    for (const name of ["providers", "autoProviders"]) {
      const list = current[name]
      const include = name === "providers" ? mode !== "off" : mode === "auto"
      if (include !== list.includes(id)) write(name, include ? list.concat(id) : list.filter(item => item !== id))
    }
  }
  if (key === "moveProvider" && value && [-1, 1].includes(value.delta)) {
    const index = current.providers.indexOf(value.id)
    const target = index + value.delta
    if (index >= 0 && target >= 0 && target < current.providers.length) {
      const list = current.providers.slice()
      list[index] = list[target]
      list[target] = value.id
      write("providers", list)
    }
  }
  return { next, writes }
}

function editSettingsCommand(home) {
  return ["omarchy-launch-editor", home + "/.config/omarchy/shell.json"]
}

function decode(option, token) {
  const values = option.values
  if (Array.isArray(values)) return values.includes(token) ? token : undefined
  if (values) return Object.keys(values).includes(token) ? values[token] : undefined
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/.test(token) && Number.isFinite(Number(token)))
    return Math.max(option.min, Number(token))
}

function parse(text) {
  const preferences = read()
  const positions = {}
  const providers = {}
  let issue = null
  const lines = text.split("\n")
  for (const [index, line] of lines.entries()) {
    const code = line.split("#", 1)[0].trim().toLowerCase()
    if (!code) continue
    const match = code.match(/^([\w-]+)\s*=\s*(.*)$/)
    const name = match && match[1]
    const token = match && match[2]
    let value
    if (supportedProviders.includes(name)) {
      if (providerModes.includes(token)) value = token
      providers[name] = value || "auto"
      positions[name] = index
    } else if (Object.keys(options).includes(name)) {
      const option = options[name]
      value = decode(option, token)
      preferences[option.key] = value ?? option.fallback
      positions[name] = index
    }
    if (value === undefined && !issue) issue = { line: index + 1, text: line.trim() }
  }
  const order = supportedProviders.slice().sort((a, b) => (positions[a] ?? lines.length) - (positions[b] ?? lines.length))
  preferences.providers = order.filter(id => providers[id] !== "off")
  preferences.autoProviders = preferences.providers.filter(id => !providers[id] || providers[id] === "auto")
  return { preferences, issue, positions, lines, order }
}

function providerMode(preferences, id) {
  if (!preferences.providers.includes(id)) return "off"
  return preferences.autoProviders.includes(id) ? "auto" : "on"
}

function encode(option, value) {
  const values = option.values
  if (!values || Array.isArray(values)) return String(value)
  return Object.keys(values).find(name => values[name] === value)
}

function format(preferences) {
  const order = preferences.providers.concat(supportedProviders.filter(id => !preferences.providers.includes(id)))
  const lines = ["# Agent Quota settings. Changes apply when you save.", "",
    "# Providers, in bar order", "#   on      always on the bar",
    "#   auto    appears when there is something to act on", "#   off     not shown anywhere"]
  for (const id of order) lines.push(id.padEnd(6) + " = " + providerMode(preferences, id))
  for (const [name, option] of Object.entries(options)) {
    if (option.comment) lines.push("", "# " + option.comment)
    lines.push(name.padEnd(option.width || 0) + " = " + encode(option, preferences[option.key]))
  }
  lines.push("", "# Keyboard shortcut: set in ~/.config/hypr/bindings.lua",
    "# (Settings > Keyboard shortcut shows the current one and opens that file)", "")
  return lines.join("\n")
}

function change(text, key, value) {
  if (key === "detailMode") return change(change(text, "numberMode", value), "countdownMode", value)
  const { preferences, positions, lines, order } = parse(text)
  const listed = order.filter(id => positions[id] !== undefined)
  const lastProvider = positions[listed[listed.length - 1]]
  function insert(after, row) {
    const cr = text.includes("\r\n") ? "\r" : ""
    if (after === undefined) after = lines.length - (text.endsWith("\n") ? 2 : 1)
    if (after === lines.length - 1) lines[after] += cr + "\n" + row
    else lines.splice(after + 1, 0, row + cr)
  }
  function replace(name, token) {
    const index = positions[name]
    lines[index] = lines[index].replace(/^(.*?=[ \t]*)[^#\r]*?(\s*(?:#.*)?\r?)$/, "$1" + token + "$2")
  }
  for (const [name, option] of Object.entries(options)) {
    if (key !== option.key || !option.values) continue
    const token = encode(option, value)
    if (!token || decode(option, token) !== value) return text
    if (positions[name] === undefined) {
      const neighbour = name === "percentages" ? "countdowns" : "percentages"
      insert(option.values === modes ? positions[neighbour] : undefined, name + " = " + token)
    } else if (preferences[key] !== value) replace(name, token)
  }
  if (key === "providerMode" && value && supportedProviders.includes(value.id) && providerModes.includes(value.mode)) {
    const { id, mode } = value
    if (positions[id] === undefined) insert(lastProvider, id + " = " + mode)
    else if (providerMode(preferences, id) !== mode) replace(id, mode)
  }
  if (key === "moveProvider" && value && [-1, 1].includes(value.delta)) {
    const index = preferences.providers.indexOf(value.id)
    const target = preferences.providers[index + value.delta]
    if (index < 0 || !target) return text
    const a = positions[value.id], b = positions[target]
    if (a === undefined || b === undefined) {
      // Make the implicit prefix explicit so the swap cannot reorder other providers.
      const missing = order.filter(id => positions[id] === undefined)
      const through = Math.max(missing.indexOf(value.id), missing.indexOf(target))
      const rows = missing.slice(0, through + 1).map(id => id + " = auto")
      insert(lastProvider, rows.join(text.includes("\r\n") ? "\r\n" : "\n"))
      return change(lines.join("\n"), key, value)
    }
    const left = lines[a], right = lines[b]
    lines[a] = right.replace(/\r$/, "") + (left.endsWith("\r") ? "\r" : "")
    lines[b] = left.replace(/\r$/, "") + (right.endsWith("\r") ? "\r" : "")
  }
  return lines.join("\n")
}
