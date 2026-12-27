function label(left, pace, t, blocked) {
  if (left === 0) return t("overview.cooked", "Cooked")
  if (blocked) return t("overview.grounded", "Grounded")
  if (pace) {
    switch (pace.balanceStep) {
      case -2: return t("overview.tokenmaxxing", "Tokenmaxxing")
      case -1: return t("overview.vibecoding", "Vibecoding")
      case 0: return t("overview.onPace", "On pace")
      case 1: return t("overview.slacking", "Slacking")
      case 2: return t("overview.hoarding", "Hoarding")
    }
  }
  return ""
}

function sameColor(a, b) {
  return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase()
}

function parsePalette(raw) {
  const named = Object.create(null)
  const lines = String(raw || '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"(#[0-9A-Fa-f]{6})"|'(#[0-9A-Fa-f]{6})'|(#[0-9A-Fa-f]{6}))(?:\s*(?:#.*)?$)/)
    if (!match) continue
    named[match[1]] = match[2] || match[3] || match[4]
  }
  return {
    green: named.green || named.color2 || '',
    magenta: named.magenta || named.color5 || '',
    orange: named.orange || '',
  }
}

function color(role, theme, plain = theme.popups.text, palette = null) {
  if (role === 'warning') return theme.warning
  if (role === 'urgent') return theme.urgent
  if (role === 'onPace') return (palette && palette.green) || plain
  if (role === 'drain') return (palette && palette.orange) || plain
  if (role === 'surplus') {
    if (palette && palette.magenta && !sameColor(palette.magenta, theme.urgent)) return palette.magenta
    return theme.accent || plain
  }
  return role || plain
}
