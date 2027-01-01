.pragma library
.import "SignIn.js" as SignIn
.import "Refresh.js" as Refresh

var shared = { history: {}, running: false, feedback: {} }
var paceHistory = {}
var visibilityMemory = {}
// The latest reading of every supported provider, shown by all bars.
var readings = {}
var drains = {}
var shortcutRecords = null
var settingsText = null
var preferences = null
var settingsIssue = null

let live = []
let session = SignIn.createSession()
let owner = null
let launcher = null
let interrupted = false

function widgets() { return live.slice() }
function host() { return live[0] || null }
function isHost(widget) { return live[0] === widget }
function signInState() { return session.state }

function register(widget) {
  if (preferences) {
    widget.preferences = preferences
    widget.settingsIssue = settingsIssue
  }
  live.push(widget)
  widget.readings = readings
  widget.drains = drains
  widget.shortcutRecords = shortcutRecords || ""
  widget.showSignIn(session.state)
  if (shared.running) widget.showRefresh(shared.feedback, true)
  if (isHost(widget)) widget.becomeHost()
}

function detach(widget, now, options) {
  const wasHost = isHost(widget)
  live = live.filter(other => other !== widget)
  if (widget.ownsRefresh) {
    widget.ownsRefresh = false
    Refresh.release(shared, options.started, widget.beforeRefresh, {}, now)
    publishRefresh()
  }
  const next = wasHost && host()
  if (next && widget.postSignInRefresh) {
    const pending = widget.postSignInRefresh
    widget.postSignInRefresh = null
    next.schedulePostSignInRefresh(pending)
  }
  if (launcher === widget) launcher = null
  if (owner === widget) {
    owner = null
    widget.stopSignInProcess()
    // A destroyed process may never deliver its exit callback.
    if (session.stopping) applySignIn(widget, "exited", options)
    else if (session.state.stage === "running") interrupt(options.interruptedError)
  }
  if (next) next.becomeHost()
}

function publishRefresh() {
  for (const widget of live) widget.showRefresh(shared.feedback, shared.running)
}

function tick(now) {
  for (const widget of live) widget.noteTick(now)
}

// Only the host watches and reads the records, so each is parsed once for all bars.
function readRecords(providers, onlyAgent) {
  return host().readRecords(providers, onlyAgent)
}

// Pushes even an unchanged reading: what a bar shows also depends on the time.
function shareReadings(from, next) {
  if (!isHost(from)) return
  readings = next
  for (const widget of live) widget.readings = readings
}

function shareShortcut(records) {
  shortcutRecords = records
  for (const widget of live) widget.shortcutRecords = records
}

function shareSettings(from, text, parsed) {
  if (!isHost(from)) return
  settingsText = text
  preferences = parsed.preferences
  for (const widget of live) widget.preferences = preferences
  shareSettingsIssue(from, parsed.issue)
}

// Either { line, text } not understood, or { unsaved: true } after a panel change that could not be saved.
function shareSettingsIssue(from, issue) {
  if (!isHost(from)) return
  settingsIssue = issue
  for (const widget of live) widget.settingsIssue = issue
}

function shareDrains(from, next) {
  if (!isHost(from) || (!Object.keys(next).length && !Object.keys(drains).length)) return
  drains = next
  for (const widget of live) widget.drains = drains
}

function dispatchSignIn(from, kind, payload) {
  if (!live.includes(from)) return
  if ((kind === "line" || kind === "exited") && from !== owner) return
  if (interrupted && kind === "clearError") return
  applySignIn(from, kind, payload)
}

function setSession(next) {
  const previous = session.state
  session = next
  if (previous !== session.state) {
    for (const widget of live) widget.showSignIn(session.state)
  }
}

function interrupt(message) {
  interrupted = true
  setSession({ state: SignIn.exited(session.state, message), stopping: false, pending: null })
}

function applySignIn(from, kind, payload) {
  const event = Object.assign({}, payload, { type: kind, processRunning: !!owner && owner.signInProcessRunning() })
  const result = SignIn.reduce(session, event)
  if (kind === "start" && result.session !== session) {
    launcher = from
    interrupted = false
  }
  if (kind === "cancel") interrupted = false
  if (kind === "exited") owner = null
  setSession(result.session)
  for (const effect of result.effects) {
    if (effect.type === "startProcess") {
      if (!launcher) return interrupt(event.interruptedError)
      owner = launcher
      owner.startSignInProcess(effect.cmd)
    } else if (effect.type === "stopProcess") owner.stopSignInProcess()
    else if (effect.type === "writeStdin") owner.writeSignIn(effect.text)
    else if (effect.type === "openUrl" || effect.type === "focusBrowser") from.runCommand(effect.cmd)
    else if (effect.type === "finished") host().signInFinished(effect.provider)
  }
}
