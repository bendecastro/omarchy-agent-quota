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

function color(role, theme, plain = theme.popups.text, palette = null, surface = theme.popups.background) {
  if (role === 'warning') return readable(theme.warning, surface)
  if (role === 'urgent') return theme.urgent
  if (role === 'onPace') return palette?.green ? readable(palette.green, surface) : plain
  if (role === 'drain') return (palette && palette.orange) || plain
  if (role === 'surplus') {
    if (palette && palette.magenta && !sameColor(palette.magenta, theme.urgent)) return readable(palette.magenta, surface)
    return theme.accent ? readable(theme.accent, surface) : plain
  }
  return role || plain
}

// Scale sRGB channels together to preserve hue. Test rounded bytes, as drawn by Qt.
function readable(ink, surface) {
  function rgb(value) {
    const hex = String(value).slice(-6)
    return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
  }
  function luminance(bytes) {
    const linear = bytes.map(n => n / 255).map(c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4))
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
  }
  if (!surface) return ink
  const background = luminance(rgb(surface))
  if (background < .5) return ink
  const bytes = rgb(ink)
  const limit = (background + .05) / 4.5 - .05
  if (luminance(bytes) <= limit) return ink
  const scaled = factor => bytes.map(n => Math.round(n * factor / 256))
  let low = 0, high = 256
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (luminance(scaled(mid)) <= limit) low = mid
    else high = mid
  }
  return '#' + scaled(low).map(n => n.toString(16).padStart(2, '0')).join('')
}
