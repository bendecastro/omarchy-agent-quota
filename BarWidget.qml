pragma ComponentBehavior: Bound
import QtQuick
import "PillPress.js" as PillPress
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Visibility.js" as Visibility
import "Refresh.js" as Refresh
import "RefreshState.js" as RefreshState
import "SignIn.js" as SignIn
import QtQuick.Shapes
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui

BarWidget {
  id: root
  moduleName: "bc.agent-quota"

  readonly property real horizontalMargin: Math.max(0, Number(root.setting("horizontalMargin", 7.5)) || 7.5)
  readonly property real baseFontSize: Math.max(8, Number(root.setting("fontSize", 11)) || 11)
  readonly property string usageDir: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state") + "/omarchy/agents/usage/"

  property var preferences: Settings.read()

  property bool popupOpen: false
  readonly property bool opened: popupOpen
  property string popupTab: "overview"
  property string hoveredProvider: ""
  property var hoveredItem: null
  property bool hoverOpen: false
  property bool hoverWarm: false
  property bool ownsRefresh: false
  property double lastTick: Date.now()
  property double graceUntil: 0
  property var refreshHistory: RefreshState.shared.history
  property var beforeRefresh: ({})
  readonly property int visibleProviderCount: countShown(providerSnapshots)
  property var saveQueue: []
  readonly property var providerSnapshots: overviewSnapshots(preferences, reader.snapshots)

  RecordsReader {
    id: reader
    paceHistory: RefreshState.paceHistory
    monitorSession: Visibility.monitorsSession(root.preferences)
    usageDir: root.usageDir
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

  function open() {
    if (!opened) handleOpenPopup(preferences.providers.length ? "overview" : "settings")
  }

  function close() {
    popupOpen = false
    closeHoverCard()
  }

  function syncFromSettings() {
    const writer = RefreshState.widgets[0]
    preferences = writer && writer.saveQueue.length ? writer.preferences : Settings.read(settings)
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

  function pillSnapshot(provider, settings, records) {
    const now = Date.now()
    const reading = records[provider] || Usage.snapshot(provider, null, now)
    const last = refreshHistory[Usage.agentId(provider)]
    const autoMode = settings.autoProviders.includes(provider)
    const layoutSettings = Object.assign({}, settings, { autoMode })
    if (!RefreshState.lastFreshSnapshot) RefreshState.lastFreshSnapshot = {}
    if (!reading.stale && !reading.error && !(last?.failed && last.fetchedAt === reading.limitsFetchedAt)) {
      RefreshState.lastFreshSnapshot[provider] = reading
    }
    const cachedFresh = RefreshState.lastFreshSnapshot[provider]
    const effective = Visibility.holdResetGrace(reading, cachedFresh, layoutSettings, now, last) ? cachedFresh : reading
    const sameFetch = !!last?.failed && last.fetchedAt === effective.limitsFetchedAt
    const failed = sameFetch && !effective.error && !effective.stale && !effective.setup && !effective.idle
    const failures = sameFetch ? (last.failures ?? 2) : 0
    const usage = failed ? Object.assign({}, effective, { failed: true }) : effective
    const layout = Visibility.layout(usage, layoutSettings, now, graceUntil,
      RefreshState.lastFreshAutoNeeded[provider], failures)
    if (effective === reading) {
      Visibility.rememberFresh(RefreshState.lastFreshAutoNeeded, provider, usage, layout)
    }
    const published = layout.question && usage.failed
      ? Object.assign({}, usage, { sessionPace: null, weeklyPace: null })
      : usage
    return Object.assign({}, published, { pillLayout: layout, shownOnBar: layout.shown })
  }

  function overviewSnapshots(settings, records) {
    const snapshots = {}
    for (const provider of settings.providers)
      snapshots[provider] = pillSnapshot(provider, settings, records)
    return snapshots
  }

  function countShown(snapshots) {
    return Object.values(snapshots).filter(snapshot => snapshot.shownOnBar).length
  }

  // The first registered bar serializes changes from every monitor. Keep the
  // in-flight write at the head so a surviving bar can resume on unplug.
  function changeSetting(key, value) {
    const result = Settings.apply(preferences, { key, value })
    if (!result.writes.length) return
    for (const widget of RefreshState.widgets) {
      widget.preferences = result.next
    }
    const queue = saveQueue.slice()
    for (const write of result.writes) {
      const index = queue.findIndex((item, i) => i > 0 && item.key === write.key)
      if (index < 0) queue.push(write)
      else queue[index] = write
    }
    saveQueue = queue
    flushSaveQueue()
  }

  function flushSaveQueue() {
    if (saveProcess.running || !saveQueue.length) return
    const item = saveQueue[0]
    saveProcess.command = ["omarchy-bar", "set", "bc.agent-quota", item.key, JSON.stringify(item.value), "--json"]
    saveProcess.running = true
  }

  property var refreshFeedback: ({})
  property bool refreshing: false
  property var signInState: RefreshState.signIn.state || SignIn.initial()
  property var pendingSignIn: null
  property bool stoppingSignIn: false
  property var postSignInRefresh: null

  function showSignIn(state) {
    signInState = state || SignIn.initial()
  }

  function signInHost() {
    return RefreshState.widgets[0] || root
  }

  function startSignIn(provider, reauth) {
    const cmd = SignIn.command(provider, reauth)
    if (!cmd) return
    const next = SignIn.start(provider, reauth)
    if (signInProcess.running) {
      pendingSignIn = { cmd }
      stoppingSignIn = true
      RefreshState.publishSignIn(next)
      signInProcess.signal(15)
    } else {
      pendingSignIn = null
      stoppingSignIn = false
      RefreshState.publishSignIn(next)
      signInProcess.command = cmd
      signInProcess.running = true
    }
  }

  function cancelSignIn() {
    pendingSignIn = null
    if (signInProcess.running) {
      stoppingSignIn = true
      signInProcess.signal(15)
    }
    RefreshState.publishSignIn(SignIn.initial())
  }

  function handleSignInLine(line) {
    if (stoppingSignIn) return
    const res = SignIn.parseLine(signInState, line)
    const provider = signInState.provider
    RefreshState.publishSignIn(res.state)
    if (res.openUrl) Util.execArgv(SignIn.openUrlCommand(res.openUrl))
    else if (res.focusBrowser) Util.execArgv(SignIn.focusBrowserCommand())
    if (res.finished) {
      for (const widget of RefreshState.widgets) widget.popupTab = "overview"
      if (provider) {
        const agent = Usage.agentId(provider)
        Refresh.clearAgent(RefreshState.shared, agent)
        delete RefreshState.lastFreshSnapshot[provider]
        delete RefreshState.lastFreshAutoNeeded[provider]
        RefreshState.publish()
        reader.reloadUsage(preferences.providers, agent)
        postSignInRefresh = { provider, agent, at: Date.now() }
        postSignInRefreshTimer.restart()
      }
    }
  }

  function submitSignInCode(code) {
    if (!signInProcess.running || stoppingSignIn || code.trim() === "") return
    signInProcess.write(code.trim() + "\n")
    RefreshState.publishSignIn(SignIn.submitCode(signInState))
  }

  function openSignInPaste() {
    if (signInState.stage !== "running") return
    RefreshState.publishSignIn(Object.assign({}, signInState, { phase: "signin", checkingCode: false, needsPaste: true }))
  }

  function reopenSignInUrl() {
    const cmd = SignIn.openUrlCommand(signInState.url)
    if (cmd) Util.execArgv(cmd)
  }

  function clearSignInError() {
    if (signInState.stage !== "running") RefreshState.publishSignIn(SignIn.initial())
  }

  function showRefresh(feedback, running) {
    refreshHistory = RefreshState.shared.history
    if (!running && graceUntil) graceUntil = Refresh.wakeUntil(lastTick, Date.now(), graceUntil, RefreshState.shared.completed)
    refreshFeedback = feedback
    refreshing = running
    if (running) {
      feedbackTimer.stop()
      resetWakeTimer.stop()
    } else {
      feedbackTimer.restart()
      scheduleResetWake()
    }
  }

  function scheduleResetWake() {
    if (RefreshState.shared.running) {
      resetWakeTimer.stop()
      return
    }
    const records = {}
    for (const provider of preferences.providers) {
      const snap = reader.snapshots[provider]
      if (snap) records[Usage.agentId(provider)] = snap
    }
    const delay = Refresh.nextResetWakeMs(records, RefreshState.shared.history, Date.now())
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
      const records = reader.reloadUsage(root.preferences.providers, pending.agent)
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

  Component.onCompleted: {
    syncFromSettings()
    RefreshState.widgets.push(root)
    signInState = RefreshState.signIn.state || SignIn.initial()
    if (RefreshState.shared.running) showRefresh(RefreshState.shared.feedback, true)
    else scheduleResetWake()
  }
  Component.onDestruction: {
    if (signInProcess.running) {
      stoppingSignIn = true
      pendingSignIn = null
      signInProcess.signal(15)
      RefreshState.publishSignIn(SignIn.initial())
    }
    const next = Refresh.detach(RefreshState.widgets, root, RefreshState.shared, refreshProcess.command, Date.now())
    RefreshState.widgets = next.widgets
    if (next.writer) {
      next.writer.saveQueue = root.saveQueue
      next.writer.flushSaveQueue()
    }
    if (next.released) {
      root.ownsRefresh = false
      Object.assign(RefreshState.shared, next.released)
      RefreshState.publish()
    }
  }
  onSettingsChanged: syncFromSettings()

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
          usage: root.providerSnapshots[modelData] || root.pillSnapshot(modelData, root.preferences, reader.snapshots)
          opacity: root.refreshFeedback[agentId] === "running"
            || (root.signInState.stage === "running" && root.signInState.provider === modelData) ? 0.65 : 1
          baseFontSize: root.baseFontSize
          preferences: root.preferences
          palette: themeColors.palette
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
          strokeColor: root.bar ? root.bar.foreground : Commons.Color.foreground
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
            ? translations.t("hint.allAutoHidden", "All agent quotas hidden by Auto (click for overview)")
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
        shortcutChord: popupLoader.item ? popupLoader.item.shortcutChord : ""
        anchorItem: root.hoveredItem || root
        bar: root.bar
        owner: hoverOwner
        open: root.hoverOpen && !root.popupOpen && root.hoveredItem !== null
        strings: translations
        refreshFeedback: root.refreshFeedback
        provider: root.hoveredProvider
        snapshot: root.providerSnapshots[root.hoveredProvider] || null
        isAuto: root.preferences.autoProviders.indexOf(root.hoveredProvider) !== -1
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
        strings: translations
        refreshing: root.refreshing
        refreshFeedback: root.refreshFeedback
        activeTab: root.popupTab
        providerSnapshots: root.providerSnapshots
        preferences: root.preferences
        palette: themeColors.palette
        signIn: root.signInState
        onSetActiveTab: function(tab) { root.popupTab = tab }
        onChange: (key, value) => RefreshState.widgets[0].changeSetting(key, value)
        onRefreshAll: root.refreshUsage(true, "")
        onRefreshProvider: provider => root.refreshUsage(true, Usage.agentId(provider))
        onStartSignIn: (provider, reauth) => root.signInHost().startSignIn(provider, reauth)
        onCancelSignIn: () => root.signInHost().cancelSignIn()
        onSubmitSignInCode: code => root.signInHost().submitSignInCode(code)
        onOpenSignInPaste: () => root.signInHost().openSignInPaste()
        onReopenSignInUrl: () => root.signInHost().reopenSignInUrl()
        onClearSignInError: () => root.signInHost().clearSignInError()
      }
    }
  }

  function refreshUsage(force, onlyAgent, bypassFloor) {
    var records = reader.reloadUsage(preferences.providers, onlyAgent)
    var command = Refresh.claim(RefreshState.shared, records, Date.now(), force, !!bypassFloor)
    if (force || command.length) RefreshState.publish()
    if (!command.length) return
    beforeRefresh = records
    ownsRefresh = true
    refreshProcess.command = command
    refreshProcess.running = true
  }

  Timer {
    // Files are watched; this only checks whether limits are due (older than 300 s).
    interval: 30000
    running: true
    repeat: true
    onTriggered: {
      const now = Date.now()
      root.graceUntil = Refresh.wakeUntil(root.lastTick, now, root.graceUntil, RefreshState.shared.completed)
      root.lastTick = now
      root.refreshUsage(false, "")
    }
  }

  Process {
    id: refreshProcess
    // Release on any stop, including a failed start, so no monitor stays locked out.
    // Atomic replacements can leave a file watch on the old inode, so re-read.
    onRunningChanged: {
      if (running || !root.ownsRefresh) return
      root.ownsRefresh = false
      var records = reader.reloadUsage(root.preferences.providers, "")
      Refresh.release(RefreshState.shared, command, root.beforeRefresh, records, Date.now())
      RefreshState.publish()
    }
  }

  Process {
    id: signInProcess
    running: false
    stdinEnabled: true
    stdout: SplitParser { onRead: line => root.handleSignInLine(line) }
    onExited: {
      if (root.stoppingSignIn) {
        root.stoppingSignIn = false
        if (root.pendingSignIn) {
          const next = root.pendingSignIn
          root.pendingSignIn = null
          signInProcess.command = next.cmd
          signInProcess.running = true
        }
        return
      }
      RefreshState.publishSignIn(SignIn.exited(root.signInState, translations.t("signin.unfinished", "Sign-in did not finish. Try again.")))
    }
  }

  Process {
    id: saveProcess
    onRunningChanged: {
      if (!running) {
        root.saveQueue = root.saveQueue.slice(1)
        if (root.saveQueue.length) root.flushSaveQueue()
        else for (const widget of RefreshState.widgets) widget.syncFromSettings()
      }
    }
  }
}
