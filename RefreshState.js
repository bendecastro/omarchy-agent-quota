.pragma library
// One copy per shell: shared by the bar widget on every monitor.
var shared = { history: {}, running: false, feedback: {} }
var paceHistory = {}
// Per provider: did the last fresh reading in this shell run need its Auto pill?
var lastFreshAutoNeeded = {}
var lastFreshSnapshot = {}

// Plain library objects do not notify QML bindings. Push each transition to
// the existing widgets rather than polling or starting another update.
var widgets = []

function publish() {
  for (const widget of widgets) widget.showRefresh(shared.feedback, shared.running)
}
