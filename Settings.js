var supportedProviders = ["claude", "codex", "gemini", "grok", "muse"]
const modes = ["auto", "off", "on"]
const switches = { on: true, off: false }
const weekdays = "sunday monday tuesday wednesday thursday friday saturday".split(" ")
const options = {
  "5-hour-window": { comment: "5-hour window: full, gauge, off", fallback: "full", key: "sessionMode", values: { full: "full", gauge: "bar", off: "off" } },
  percentages: { comment: "Percentages and reset countdowns on the bar: on, auto, off", fallback: "auto", key: "numberMode", values: modes },
  countdowns: { width: 11, fallback: "auto", key: "countdownMode", values: modes },
  "unused-quota": { comment: "Point out quota about to go to waste: on, off", fallback: true, key: "unusedQuota", values: switches },
  "days-off": { comment: "Days you don't work, which weekly pace skips: none, or for example sat sun", fallback: [], key: "daysOff" },
  "banked-resets": { comment: "Badge for banked resets: on, off", fallback: true, key: "showResetCredits", values: switches },
  "renew-claude": { comment: "Renew lapsed logins by running the provider's own app: on, off", fallback: true, key: "renewClaude", values: switches },
  "renew-grok": { width: 12, fallback: true, key: "renewGrok", values: switches },
  "font-size": { comment: "Text size, and space on each side, in pixels", key: "fontSize", min: 8, fallback: 11 },
  margin: { width: 9, key: "horizontalMargin", min: 0, fallback: 7.5 }
}
const providerModes = {
  on: { hint: "always on the bar" },
  auto: { list: "autoProviders", hint: "appears when there is something to act on" },
  quiet: { list: "quietProviders", hint: "appears only when running out after recent use, or about to waste a lot on the week's last day. A running drain still shows." },
  off: { hint: "not shown anywhere" }
}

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
  const providerOrder = providers.concat(supportedProviders.filter(id => !providers.includes(id)))
  const result = { providers, providerOrder, autoProviders, quietProviders: [] }
  for (const { key, values, min, fallback } of Object.values(options)) {
    let value = settings[key]
    if (key === "daysOff") value = []
    else if (!values) {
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

function editSettingsCommand(configHome, home) {
  return ["omarchy-launch-editor", path(configHome, home)]
}

function decode(option, rawValue) {
  if (option.key === "daysOff") {
    if (rawValue === "none") return []
    const days = []
    for (const word of rawValue.replace(/[,\s]+$/, "").split(/[,\s]+/)) {
      const day = weekdays.findIndex(name => name === word || name.slice(0, 3) === word)
      if (day < 0) return undefined
      if (!days.includes(day)) days.push(day)
    }
    return days.length < 7 ? days : undefined
  }
  const values = option.values
  if (Array.isArray(values)) return values.includes(rawValue) ? rawValue : undefined
  if (values) return Object.keys(values).includes(rawValue) ? values[rawValue] : undefined
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/.test(rawValue) && Number.isFinite(Number(rawValue)))
    return Math.max(option.min, Number(rawValue))
}

function parse(text) {
  const preferences = read()
  const positions = {}
  const providers = {}
  const providerRows = []
  let issue = null
  const lines = text.split("\n")
  for (const [index, line] of lines.entries()) {
    const code = line.split("#", 1)[0].trim().toLowerCase()
    if (!code) continue
    const match = code.match(/^([\w-]+)\s*=\s*(.*)$/)
    const name = match && match[1]
    const rawValue = match && match[2]
    let value
    if (supportedProviders.includes(name)) {
      if (Object.keys(providerModes).includes(rawValue)) value = rawValue
      providers[name] = value || "auto"
      providerRows.push({ name, index })
      positions[name] = index
    } else if (Object.keys(options).includes(name)) {
      const option = options[name]
      value = decode(option, rawValue)
      preferences[option.key] = value ?? (name.startsWith("renew-") ? false : option.fallback)
      positions[name] = index
    }
    if (value === undefined && !issue) issue = { line: index + 1, text: line.trim() }
  }
  const order = supportedProviders.slice().sort((a, b) => (positions[a] ?? lines.length) - (positions[b] ?? lines.length))
  preferences.providerOrder = order
  preferences.providers = order.filter(id => providers[id] !== "off")
  for (const [mode, { list }] of Object.entries(providerModes)) {
    if (list) preferences[list] = preferences.providers.filter(id => (providers[id] || "auto") === mode)
  }
  return { preferences, issue, positions, lines, order, providerRows }
}

function providerMode(preferences, id) {
  if (!preferences.providers.includes(id)) return "off"
  for (const [mode, { list }] of Object.entries(providerModes)) {
    if (list && preferences[list]?.includes(id)) return mode
  }
  return "on"
}

function encode(option, value) {
  if (option.key === "daysOff") return value.map(day => weekdays[day].slice(0, 3)).join(" ") || "none"
  const values = option.values
  if (!values || Array.isArray(values)) return String(value)
  return Object.keys(values).find(name => values[name] === value)
}

function format(preferences) {
  const lines = ["# Agent Quota settings. Changes apply when you save.", "",
    "# Providers, in bar order"]
  for (const [mode, { hint }] of Object.entries(providerModes)) lines.push("#   " + mode.padEnd(8) + hint)
  for (const id of preferences.providerOrder) lines.push(id.padEnd(6) + " = " + providerMode(preferences, id))
  for (const [name, option] of Object.entries(options)) {
    if (option.comment) lines.push("", "# " + option.comment)
    lines.push(name.padEnd(option.width || 0) + " = " + encode(option, preferences[option.key]))
  }
  lines.push("", "# Place on the bar: drag it, or run",
    "#   omarchy bar move bc.agent-quota --section right",
    "", "# Keyboard shortcut: set in ~/.config/hypr/bindings.lua",
    "# (Settings > Keyboard shortcut shows the current one and opens that file)", "")
  return lines.join("\n")
}

function change(text, key, value) {
  if (key === "detailMode") return change(change(text, "numberMode", value), "countdownMode", value)
  const { preferences, positions, lines, order, providerRows } = parse(text)
  const missing = order.filter(id => positions[id] === undefined)
  const lastProvider = providerRows[providerRows.length - 1]?.index
  const newline = text.includes("\r\n") ? "\r\n" : "\n"
  function insert(after, row) {
    const cr = newline === "\r\n" ? "\r" : ""
    if (after === undefined) after = lines.length - (text.endsWith("\n") ? 2 : 1)
    if (after === lines.length - 1) lines[after] += cr + "\n" + row
    else lines.splice(after + 1, 0, row + cr)
  }
  function moveLine(index, line) {
    lines[index] = line.replace(/\r$/, "") + (lines[index].endsWith("\r") ? "\r" : "")
  }
  function replace(name, rawValue) {
    const index = positions[name]
    lines[index] = lines[index].replace(/^(.*?=[ \t]*)([^#\r]*?)(\s*(?:#.*)?\r?)$/,
      (line, start, old, end) => old.toLowerCase() === rawValue ? line : start + rawValue + end)
  }
  for (const [name, option] of Object.entries(options)) {
    if (key !== option.key || !option.values) continue
    const rawValue = encode(option, value)
    if (!rawValue || decode(option, rawValue) !== value) return text
    if (positions[name] === undefined) {
      const neighbour = name === "percentages" ? "countdowns" : "percentages"
      insert(option.values === modes ? positions[neighbour] : undefined, name + " = " + rawValue)
    } else replace(name, rawValue)
  }
  if (key === "providerMode" && value && supportedProviders.includes(value.id) && Object.keys(providerModes).includes(value.mode)) {
    const { id, mode } = value
    if (positions[id] === undefined) {
      const rows = missing.slice(0, missing.indexOf(id)).map(name => name + " = auto")
      insert(lastProvider, rows.concat(id + " = " + mode).join(newline))
    } else replace(id, mode)
  }
  if (key === "moveProvider" && value && [-1, 1].includes(value.delta)) {
    const index = preferences.providers.indexOf(value.id)
    const target = preferences.providers[index + value.delta]
    if (index < 0 || !target) return text
    const a = positions[value.id], b = positions[target]
    if (a === undefined || b === undefined) {
      // Make the implicit prefix explicit so the swap cannot reorder other providers.
      const through = Math.max(missing.indexOf(value.id), missing.indexOf(target))
      const rows = missing.slice(0, through + 1).map(id => id + " = auto")
      insert(lastProvider, rows.join(newline))
      return change(lines.join("\n"), key, value)
    }
    // Slide shadowed duplicates with the later row, or an old value could win.
    const first = Math.min(a, b)
    const later = a > b ? value.id : target
    let slot = first
    const earlierLine = lines[first]
    for (const row of providerRows) {
      if (row.index <= first || row.name !== later) continue
      moveLine(slot, lines[row.index])
      slot = row.index
    }
    moveLine(slot, earlierLine)
  }
  return lines.join("\n")
}

function path(configHome, home) {
  return (configHome || home + "/.config") + "/agent-quota/settings.conf"
}
