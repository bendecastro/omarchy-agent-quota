const command = 'omarchy-shell shell toggle bc.agent-quota'
const choices = ['SUPER + CTRL + Q', 'SUPER + SHIFT + Q', 'SUPER + CTRL + ALT + Q']
const modifiers = ['SUPER', 'SHIFT', 'CTRL', 'ALT']

function normalize(keys) {
  const parts = keys.toUpperCase().split(/ *\+ */)
  const key = parts.pop()
  if (!/^(?:\S+|(?:LEFT|RIGHT|MIDDLE) MOUSE BUTTON)$/.test(key)) return null
  if (!parts.length) return key
  const mods = parts.join(' ').split(/ +/)
  const ordered = modifiers.filter(mod => mods.includes(mod))
  if (ordered.length !== mods.length) return null
  return ordered.concat(key).join(' + ')
}

function parse(records) {
  if (typeof records !== 'string') return null
  const chords = []
  const taken = new Set()
  for (const row of records.replace(/\n$/, '').split('\n')) {
    const fields = row.split('\t')
    const arrow = fields[0].indexOf(' → ')
    if (fields.length !== 3 || arrow < 1 || !fields[0].slice(arrow + 3).trim()) return null
    const target = fields[2].replace(/(['"])bc\.agent-quota\1$/, 'bc.agent-quota')
    for (const keys of fields[0].slice(0, arrow).trim().split(' / ')) {
      const chord = normalize(keys)
      if (!chord) return null
      taken.add(chord)
      if (target === command && !chords.includes(chord)) chords.push(chord)
    }
  }
  if (chords.length) return { chords, line: '' }
  const free = choices.find(chord => !taken.has(chord))
  return free ? { chords, line: `o.bind("${free}", "Agent quota", "${command}")` } : null
}
