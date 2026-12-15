function move(rows, current, dx, dy) {
  var row = rows.findIndex(line => line.includes(current))
  var column = rows[row].indexOf(current)
  var target = rows[(row + dy + rows.length) % rows.length]
  return target[dy ? Math.min(column, target.length - 1) : (column + dx + target.length) % target.length]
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
