function label(left, pace, t) {
  if (left === 0) return t("overview.cooked", "Cooked")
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

function color(role, theme, plain = theme.popups.text) {
  if (role === 'warning') return theme.warning
  if (role === 'urgent') return theme.urgent
  return role || plain
}
