function move(rows, current, dx, dy, goal, centerX) {
  var row = rows.findIndex(line => line.includes(current))
  var column = rows[row].indexOf(current)
  var target = rows[(row + dy + rows.length) % rows.length]
  if (!dy) return target[(column + dx + target.length) % target.length]
  var preferred = goal || current
  var match = target.find(item => preferred.action !== undefined && item.action === preferred.action)
  if (match) return match
  var nearest = target[Math.min(column, target.length - 1)]
  if (!centerX || !Number.isFinite(preferred.x)) return nearest
  var distance = Infinity
  for (var item of target) {
    var gap = Math.abs(centerX(item) - preferred.x)
    if (gap < distance) {
      nearest = item
      distance = gap
    }
  }
  return nearest
}

function rows(groups) {
  var result = []
  function visit(item) {
    if ('cursorRow' in item && 'action' in item) {
      if (!item.visible || (!item.enabled && item.action !== "up" && item.action !== "down")) return
      var last = result[result.length - 1]
      if (!last || last[0].cursorRow !== item.cursorRow) result.push([item])
      else last.push(item)
      return
    }
    for (var i = 0; i < item.children.length; i++) visit(item.children[i])
  }
  groups.forEach(visit)
  return result
}

function target(rows, row, action) {
  if (!rows.length) return null
  var line = rows.find(items => items[0].cursorRow === row) || rows[0]
  return line.find(item => item.action === action) || line[0]
}
