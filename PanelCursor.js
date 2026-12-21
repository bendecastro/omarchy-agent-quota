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

function target(rows, row, action) {
  if (!rows.length) return null
  var line = rows.find(items => items[0].row === row) || rows[0]
  return line.find(item => item.action === action) || line[0]
}

function control(row, action, enabled = true, keepWhenDisabled = false) {
  return { row, action, enabled, keepWhenDisabled }
}

function layout(state) {
  function choices(row, options) {
    return options.map(option => control(row, option.value))
  }
  function navigable(items) {
    return items.filter(item => item.enabled || item.keepWhenDisabled)
  }
  var enabled = state.enabledProviders
  if (state.activeTab === 'signin') {
    var result = [[control('header', 'cancel')]]
    var actions = Array.isArray(state.signInActions) ? state.signInActions : []
    for (var action of actions) result.push([control('signin:' + action, action)])
    return result
  }
  if (state.activeTab !== 'settings') {
    var result = [navigable([
      control('header', 'refresh', enabled.length > 0), control('header', 'settings')
    ])]
    if (enabled.length > 0) {
      for (var enabledId of enabled) {
        result.push([control(enabledId, 'refresh')])
        if (Array.isArray(state.setupProviders) && state.setupProviders.includes(enabledId)) {
          result.push([control(enabledId + ':setup', 'setup')])
        }
      }
    } else {
      result.push([control('emptySettings', 'settings')])
    }
    return result
  }
  var result = [navigable([
    control('header', 'refresh', enabled.length > 0), control('header', 'overview')
  ])]
  for (var id of state.orderedProviders) {
    var index = enabled.indexOf(id)
    var arrows = index >= 0 && enabled.length > 1 ? [
      control(id, 'up', index > 0, true), control(id, 'down', index < enabled.length - 1, true)
    ] : []
    result.push(navigable(arrows.concat(choices(id, state.modeChoices))))
  }
  for (var option of state.displayOptions) result.push([control(option.key, 'toggle')])
  for (var setting of state.settings) result.push(choices(setting.row, setting.choices))
  if (state.shortcutAction) result.push([control('shortcut', state.shortcutAction)])
  result.push([control('editSettingsFile', 'edit')])
  return result
}

function next(state, key) {
  if (key.row !== undefined) return { row: key.row, action: key.action, goal: null }
  var cursor = state.cursor
  var current = target(state.rows, cursor.row, cursor.action)
  var goal = key.dy ? cursor.goal || { action: current.action, x: state.centerX && state.centerX(current) } : null
  var item = move(state.rows, current, key.dx, key.dy, goal, state.centerX)
  return { row: item.row, action: item.action, goal }
}
