pragma ComponentBehavior: Bound
import QtQuick
import "PillPress.js" as PillPress
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Visibility.js" as Visibility
import "Refresh.js" as Refresh
import "ShellState.js" as ShellState
import "Shortcut.js" as Shortcut
import QtQuick.Shapes
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui

BarWidget {
  id: root
  moduleName: "bc.agent-quota"

  readonly property real horizontalMargin: preferences.horizontalMargin
  readonly property real baseFontSize: preferences.fontSize
  readonly property string stateHome: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state")
  readonly property string usageDir: stateHome + "/omarchy/agents/usage/"

  property var preferences: ShellState.preferences || Settings.read({ providers: [] })
  property var settingsIssue: null
  readonly property string settingsPath: Settings.path(Quickshell.env("XDG_CONFIG_HOME"), Quickshell.env("HOME"))

  property string shortcutRecords: ""
  readonly property string shortcutChord: Shortcut.parse(shortcutRecords)?.chords.join(" / ") || ""
  property bool popupOpen: false
  onPopupOpenChanged: if (popupOpen) ShellState.host()?.readShortcut()
  readonly property bool opened: popupOpen
  property string popupTab: "overview"
  property string hoveredProvider: ""
  property var hoveredItem: null
  property bool hoverOpen: false
  property bool hoverWarm: false
  property bool ownsRefresh: false
  property double lastTick: Date.now()
  property double graceUntil: 0
  property var refreshHistory: ShellState.shared.history
  property var readings: ShellState.readings
  property var drains: ShellState.drains
  property var beforeRefresh: ({})
  property var startedUpdate: []
  readonly property int visibleProviderCount: countShown(providerSnapshots)
  readonly property var providerSnapshots: {
    const now = Date.now()
    const records = {}
    for (const provider of preferences.providers)
      records[provider] = readings[provider] || Usage.snapshot(provider, null, now)
    return Visibility.publishAll(preferences, records, {
      drains: root.drains,
      refreshHistory: refreshHistory,
      renewals: ShellState.shared.running ? ShellState.shared.renewals : [],
      graceUntil: graceUntil,
      memory: ShellState.visibilityMemory,
      agentId: Usage.agentId
    }, now)
  }

  RecordsReader {
    id: reader
    active: false // until this bar becomes the host
    onSnapshotsChanged: if (active) ShellState.shareReadings(root, snapshots)
    paceHistory: ShellState.paceHistory
    monitorSession: Visibility.monitorsSession(root.preferences)
    usageDir: root.usageDir
  }

  FileView {
    id: drainFile
    path: reader.active ? root.stateHome + "/agent-quota/drains.json" : ""
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: ShellState.shareDrains(root, Usage.drainsFromText(text(), Date.now()))
    onLoadFailed: ShellState.shareDrains(root, {})
  }
  // Also catch creation and atomic replacement when the file watch missed them.
  onLastTickChanged: if (reader.active) {
    drainFile.reload()
    syncSettings()
  }

  ThemeColors {
    id: themeColors
  }

  QtObject {
    id: hoverOwner
    function close() {
      root.closeHoverCard()
    }
  }

  Commons.Translations {
    id: translations
    directory: Qt.resolvedUrl("i18n")
  }

  function readShortcut() {
    shortcutProcess.running = true
  }

  Process {
    id: shortcutProcess
    running: reader.active && ShellState.shortcutRecords === null
    command: ["omarchy-menu-keybindings", "--records"]
    stdout: StdioCollector { id: shortcutOutput; waitForEnd: true }
    onExited: (code, status) => ShellState.shareShortcut(code === 0 && status === 0 ? shortcutOutput.text : "")
  }

  function open() {
    if (!opened) handleOpenPopup(preferences.providers.length ? "overview" : "settings")
  }

  function close() {
    popupOpen = false
    closeHoverCard()
  }

  // Reads and atomic writes finish before host hand-over, including a panel click
  // just before unplug. Only the host assigns a path.
  FileView {
    id: settingsFile
    // FileView.loaded can be true even after a permission error.
    property int readError: FileViewError.Unknown
    blockAllReads: true
    blockWrites: true
    atomicWrites: true
    watchChanges: true
    printErrors: false
    onLoaded: readError = FileViewError.Success
    onLoadFailed: error => readError = error
    property bool unsaved: false
    onSaveFailed: unsaved = true
    onFileChanged: root.syncSettings()
  }

  function syncSettings(key, value) {
    if (!ShellState.isHost(root)) return
    settingsFile.reload()
    const disk = settingsFile.text()
    let text = disk
    const missing = settingsFile.readError === FileViewError.FileNotFound
    if (missing) {
      if (!key && ShellState.settingsText !== null) return
      text = Settings.format(ShellState.preferences || Settings.read(settings))
    } else if (settingsFile.readError !== FileViewError.Success || !disk.trim()) {
      if (key) ShellState.shareSettingsIssue(root, { unsaved: true })
      else if (!ShellState.preferences) ShellState.shareSettings(root, null, { preferences: Settings.read(settings), issue: null })
      return
    }
    if (key) text = Settings.change(text, key, value)
    settingsFile.unsaved = false
    if (missing || (key && text !== disk)) settingsFile.setText(text)
    // The bar shows what the file says, so a change that could not be saved is not applied.
    if (key && settingsFile.unsaved) ShellState.shareSettingsIssue(root, { unsaved: true })
    else if (key || text !== ShellState.settingsText) ShellState.shareSettings(root, text, Settings.parse(text))
  }

  function handleOpenPopup(tab) {
    PillPress.openPopup(root, tab)
  }

  function closeHoverCard() {
    hoverShowTimer.stop()
    hoverHideTimer.stop()
    hoverWarmTimer.stop()
    hoverOpen = false
    hoverWarm = false
    hoveredItem = null
  }

  function handleProviderHover(provider, item, hovered) {
    if (hovered) {
      hoverHideTimer.stop()
      hoveredProvider = provider
      hoveredItem = item
      if (popupOpen || !root.bar) return
      if (root.bar.activePopout && root.bar.activePopout !== hoverOwner) return
      if (hoverOpen || hoverWarm) {
        hoverOpen = true
      } else {
        hoverShowTimer.restart()
      }
    } else if (hoveredItem === item) {
      hoverShowTimer.stop()
      hoverHideTimer.restart()
    }
  }

  function countShown(snapshots) {
    return Object.values(snapshots).filter(snapshot => snapshot.shownOnBar).length
  }

  property var refreshFeedback: ({})
  property bool refreshing: false
  property var signInState: ShellState.signInState()
  property var postSignInRefresh: null
  readonly property string interruptedError: translations.t("signin.interrupted", "Sign-in was interrupted. Try again.")

  function showSignIn(state) {
    signInState = state
  }

  function signInProcessRunning() {
    return signInProcess.running
  }

  function startSignInProcess(cmd) {
    signInProcess.command = cmd
    signInProcess.running = true
  }

  function stopSignInProcess() {
    signInProcess.signal(15)
  }

  function writeSignIn(text) {
    signInProcess.write(text)
  }

  function runCommand(cmd) {
    Util.execArgv(cmd)
  }

  function signInFinished(provider) {
    for (const widget of ShellState.widgets()) widget.popupTab = "overview"
    if (!provider) return
    const agent = Usage.agentId(provider)
    Refresh.clearAgent(ShellState.shared, agent)
    Visibility.clearProvider(ShellState.visibilityMemory, provider)
    ShellState.publishRefresh()
    ShellState.readRecords(preferences.providers, agent)
    schedulePostSignInRefresh({ provider, agent, at: Date.now() })
  }

  function schedulePostSignInRefresh(pending) {
    postSignInRefresh = pending
    postSignInRefreshTimer.restart()
  }

  function showRefresh(feedback, running) {
    refreshHistory = ShellState.shared.history
    if (!running && graceUntil) graceUntil = Refresh.wakeUntil(lastTick, Date.now(), graceUntil, ShellState.shared.completed)
    refreshFeedback = feedback
    refreshing = running && Object.keys(feedback).length > 0
    if (running) {
      feedbackTimer.stop()
      resetWakeTimer.stop()
    } else {
      feedbackTimer.restart()
      scheduleResetWake()
    }
  }

  function scheduleResetWake() {
    if (!ShellState.isHost(root) || ShellState.shared.running) {
      resetWakeTimer.stop()
      return
    }
    const records = {}
    for (const provider of preferences.providers) {
      const snap = readings[provider]
      if (snap) records[Usage.agentId(provider)] = snap
    }
    const delay = Refresh.nextResetWakeMs(records, ShellState.shared.history, Date.now())
    if (delay > 0) {
      resetWakeTimer.interval = delay
      resetWakeTimer.restart()
    } else {
      resetWakeTimer.stop()
    }
  }

  onProviderSnapshotsChanged: scheduleResetWake()

  Timer {
    id: feedbackTimer
    interval: 3000
    onTriggered: root.refreshFeedback = ({})
  }

  Timer {
    id: postSignInRefreshTimer
    interval: 1500
    repeat: false
    onTriggered: {
      const pending = root.postSignInRefresh
      root.postSignInRefresh = null
      if (!pending) return
      const records = ShellState.readRecords(root.preferences.providers, pending.agent)
      const snap = records[pending.agent]
      if (!snap || snap.reauth || snap.setup || snap.stale || !(snap.limitsFetchedAt >= pending.at)) {
        root.refreshUsage(true, pending.agent, true)
      }
    }
  }

  Timer {
    id: resetWakeTimer
    repeat: false
    onTriggered: root.refreshUsage(false, "")
  }

  Component.onCompleted: ShellState.register(root)
  Component.onDestruction: ShellState.detach(root, Date.now(), {
    started: startedUpdate,
    interruptedError: root.interruptedError
  })

  implicitWidth: Math.max(12, container.implicitWidth + root.horizontalMargin * 2)
  implicitHeight: root.barSize

  Item {
    id: container
    anchors.centerIn: parent
    implicitWidth: root.visibleProviderCount > 0 ? strip.implicitWidth : fallbackBox.implicitWidth
    implicitHeight: root.barSize
    width: implicitWidth
    height: implicitHeight

    Row {
      id: strip
      visible: root.visibleProviderCount > 0
      anchors.centerIn: parent
      spacing: 6

      Repeater {
        model: root.preferences.providers
        delegate: ProviderItem {
          required property string modelData
          bar: root.bar
          provider: modelData
          usage: {
            if (root.providerSnapshots[modelData]) return root.providerSnapshots[modelData]
            const now = Date.now()
            return Visibility.publish(
              modelData,
              root.readings[modelData] || Usage.snapshot(modelData, null, now),
              root.preferences,
              {
                drains: root.drains,
                refreshHistory: root.refreshHistory,
                renewals: ShellState.shared.running ? ShellState.shared.renewals : [],
                graceUntil: root.graceUntil,
                memory: ShellState.visibilityMemory,
                agentId: Usage.agentId
              },
              now
            )
          }
          opacity: root.refreshFeedback[agentId] === "running"
            || (root.signInState.stage === "running" && root.signInState.provider === modelData) ? 0.65 : 1
          baseFontSize: root.baseFontSize
          preferences: root.preferences
          gaugePalette: themeColors.palette
          onRefreshRequested: root.refreshUsage(true, agentId)
          onOverviewRequested: root.handleOpenPopup("overview")
          onSettingsRequested: root.handleOpenPopup("settings")
          onHoverChanged: function(p, item, hovered) { root.handleProviderHover(p, item, hovered) }
        }
      }
    }

    BarClickTarget {
      id: fallbackBox
      bar: root.bar

      function triggerPress(button) {
        if (root.bar) root.bar.hideTooltip(fallbackBox)
        if (button === Qt.RightButton) root.handleOpenPopup("settings")
        else if (button === Qt.MiddleButton) root.refreshUsage(true, "")
        else if (button === Qt.LeftButton) root.handleOpenPopup(root.preferences.providers.length > 0 ? "overview" : "settings")
      }

      visible: root.visibleProviderCount === 0
      readonly property bool tooltipHovered: fallbackMouse.containsMouse
      anchors.centerIn: parent
      implicitWidth: root.barSize
      implicitHeight: root.barSize

      Shape {
        anchors.centerIn: parent
        width: 17
        height: 16
        transformOrigin: Item.TopLeft
        scale: 0.656
        opacity: 0.55

        ShapePath {
          fillColor: "transparent"
          strokeColor: root.bar ? root.bar.barForeground : Commons.Color.foreground
          strokeWidth: 1.9
          capStyle: ShapePath.RoundCap
          joinStyle: ShapePath.RoundJoin
          PathSvg {
            path: "M2 12Q0 8 5 7Q6 3 11 4Q15 1 19 5Q24 5 24 10Q28 14 23 17H19L20 21H16L13 17H6Q1 17 2 12Z M2 12Q4 10 7 11 M5 7Q9 6 10 9 M11 4Q13 5 13 7 M19 5Q17 6 17 9 M24 10Q20 9 19 12 M13 17Q10 13 14 12"
          }
        }
      }

      MouseArea {
        id: fallbackMouse
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onEntered: if (root.bar) {
          root.bar.showTooltip(fallbackBox, root.preferences.providers.length > 0
            ? translations.t("hint.allAutoHidden", "All agent quotas hidden (click for overview)")
            : translations.t("hint.allHidden", "All agent quotas hidden (click for settings)"))
        }
        onExited: if (root.bar) root.bar.hideTooltip(fallbackBox)
        onClicked: mouse => fallbackBox.triggerPress(mouse.button)
      }
    }
  }

  Loader {
    id: hoverLoader
    active: root.bar !== null && (root.hoverOpen || item !== null)
    sourceComponent: Component {
      HoverCard {
        shortcutChord: root.shortcutChord
        anchorItem: root.hoveredItem || root
        bar: root.bar
        owner: hoverOwner
        open: root.hoverOpen && !root.popupOpen && root.hoveredItem !== null
        strings: translations
        refreshFeedback: root.refreshFeedback
        provider: root.hoveredProvider
        snapshot: root.providerSnapshots[root.hoveredProvider] || null
        providerMode: Settings.providerMode(root.preferences, root.hoveredProvider)
        palette: themeColors.palette
        onContainsMouseChanged: {
          if (containsMouse) hoverHideTimer.stop()
          else if (root.hoverOpen && !(root.hoveredItem && root.hoveredItem.isHovered)) hoverHideTimer.restart()
        }
        onRefreshRequested: root.refreshUsage(true, Usage.agentId(root.hoveredProvider))
      }
    }
  }

  Timer {
    id: hoverShowTimer
    interval: 260
    repeat: false
    onTriggered: {
      if (root.hoveredItem && !root.popupOpen && root.bar
          && (!root.bar.activePopout || root.bar.activePopout === hoverOwner)) {
        root.hoverOpen = true
      }
    }
  }

  Timer {
    id: hoverHideTimer
    interval: 180
    repeat: false
    onTriggered: {
      if ((hoverLoader.item && hoverLoader.item.containsMouse) || (root.hoveredItem && root.hoveredItem.isHovered)) return
      root.hoverOpen = false
      root.hoverWarm = true
      hoverWarmTimer.restart()
    }
  }

  Timer {
    id: hoverWarmTimer
    interval: 350
    repeat: false
    onTriggered: root.hoverWarm = false
  }

  Loader {
    id: popupLoader
    active: root.bar !== null && (root.popupOpen || item !== null)
    sourceComponent: Component {
      SettingsPopup {
        anchorItem: root
        bar: root.bar
        owner: root
        open: root.popupOpen
        shortcutRecords: root.shortcutRecords
        strings: translations
        refreshing: root.refreshing
        refreshFeedback: root.refreshFeedback
        activeTab: root.popupTab
        providerSnapshots: root.providerSnapshots
        preferences: root.preferences
        settingsIssue: root.settingsIssue
        palette: themeColors.palette
        signIn: root.signInState
        onSetActiveTab: function(tab) { root.popupTab = tab }
        onChange: (key, value) => ShellState.host()?.syncSettings(key, value)
        onRefreshAll: root.refreshUsage(true, "")
        onRefreshProvider: provider => root.refreshUsage(true, Usage.agentId(provider))
        onSignInAction: (kind, payload) => ShellState.dispatchSignIn(root, kind, payload)
      }
    }
  }

  function refreshUsage(force, onlyAgent, bypassFloor, wake) {
    var records = ShellState.readRecords(preferences.providers, onlyAgent)
    var command = Refresh.claim(ShellState.shared, records, Date.now(), force, !!bypassFloor, preferences, !!wake)
    if (force || command.length) ShellState.publishRefresh()
    if (!command.length) return
    beforeRefresh = records
    ownsRefresh = true
    startedUpdate = command
    refreshProcess.command = Refresh.processCommand(command, ShellState.shared.renewals)
    refreshProcess.running = true
  }

  function becomeHost() {
    pollTimer.start()
    settingsFile.path = settingsPath
    // Omarchy injects the layout entry right after creating the widget, in the same turn.
    Qt.callLater(syncSettings)
    reader.snapshots = ShellState.readings // before activation, so a partial read never blanks a pill
    reader.active = true
    readRecords(Settings.supportedProviders, "")
    scheduleResetWake()
  }

  function noteTick(now) {
    graceUntil = Refresh.wakeUntil(lastTick, now, graceUntil, ShellState.shared.completed)
    lastTick = now
  }

  function readRecords(providers, onlyAgent) {
    return reader.reloadUsage(providers, onlyAgent)
  }

  Timer {
    id: pollTimer
    interval: 30000
    running: false
    repeat: true
    onTriggered: {
      const now = Date.now()
      const wake = now - root.lastTick > 120000
      ShellState.tick(now)
      root.refreshUsage(false, "", false, wake)
    }
  }

  Process {
    id: refreshProcess
    // Release on any stop, including a failed start, so no monitor stays locked out.
    // Atomic replacements can leave a file watch on the old inode, so re-read.
    onRunningChanged: {
      if (running || !root.ownsRefresh) return
      root.ownsRefresh = false
      var records = ShellState.readRecords(root.preferences.providers, "")
      Refresh.release(ShellState.shared, root.startedUpdate, root.beforeRefresh, records, Date.now())
      ShellState.publishRefresh()
    }
  }

  Process {
    id: signInProcess
    running: false
    stdinEnabled: true
    stdout: SplitParser { onRead: line => ShellState.dispatchSignIn(root, "line", { text: line }) }
    onExited: ShellState.dispatchSignIn(root, "exited", {
      interruptedError: root.interruptedError,
      fallbackError: translations.t("signin.unfinished", "Sign-in did not finish. Try again.")
    })
  }
}
