var supportedProviders = ["claude", "codex", "gemini", "grok", "muse"]
const defaultProviders = ["claude", "codex", "gemini", "grok", "muse"]
const modes = ["auto", "off", "on"]
const fields = {
  numberMode: { fallback: "auto", choices: modes },
  countdownMode: { fallback: "auto", choices: modes },
  sessionMode: { fallback: "full", choices: ["off", "bar", "full"] },
  showResetCredits: { fallback: true }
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
  const providers = providerList(settings.providers, supportedProviders, defaultProviders)
  const autoProviders = settings.autoProviders == null ? providers.slice() : providerList(settings.autoProviders, providers, [])
  const result = { providers, autoProviders }
  for (const key of Object.keys(fields)) {
    const field = fields[key]
    let value = settings[key]
    if (field.choices) value = String(value || "").toLowerCase()
    result[key] = valid(field, value) ? value : field.fallback
  }
  return result
}

function valid(field, value) {
  return field.choices ? field.choices.includes(value) : typeof value === "boolean"
}

function apply(current, change) {
  const { key, value } = change
  const next = Object.assign({}, current)
  const writes = []
  function write(name, data) {
    next[name] = data
    writes.push({ key: name, value: data })
  }
  if (Object.keys(fields).includes(key) && valid(fields[key], value)) write(key, value)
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
