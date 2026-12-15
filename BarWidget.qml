pragma ComponentBehavior: Bound
import QtQuick
import "Refresh.js" as Refresh
import "RefreshState.js" as RefreshState
import QtQuick.Shapes
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui

BarWidget {
  id: root
  moduleName: "bc.agent-quota"

  readonly property var supportedProviders: ["codex", "claude", "gemini", "grok", "muse"]
  readonly property var defaultProviders: ["codex", "claude", "gemini", "muse"]
  readonly property real horizontalMargin: Math.max(0, Number(root.setting("horizontalMargin", 7.5)) || 7.5)
  readonly property real baseFontSize: Math.max(8, Number(root.setting("fontSize", 11)) || 11)
  readonly property string usageDir: (Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state") + "/omarchy/agents/usage/"

  property var localProviders: ["codex", "claude", "gemini", "muse"]
  property var localAutoProviders: []
  property bool localShowPace: true
  property string localNumberMode: "auto"
  property string localCountdownMode: "auto"
  property string localIconPosition: "center"
  property string localSessionMode: "full"
  property bool localShowResetCredits: true

  property bool popupOpen: false
  readonly property bool opened: popupOpen
  property string popupTab: "overview"
  property string hoveredProvider: ""
  property var hoveredItem: null
  property bool hoverOpen: false
  property bool hoverWarm: false
  property bool ownsRefresh: false
  property var beforeRefresh: ({})
  property int visibleProviderCount: 0
  property var saveQueue: []
  property var providerSnapshots: ({})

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
    if (!opened) handleOpenPopup(localProviders.length ? "overview" : "settings")
  }

  function close() {
    popupOpen = false
    closeHoverCard()
  }

  function normalizeProviders(raw) {
    if (!raw || typeof raw.length !== "number" || typeof raw === "string") return defaultProviders.slice()
    var out = []
    for (var i = 0; i < raw.length; i++) {
      var id = String(raw[i] || "").toLowerCase()
      if (supportedProviders.indexOf(id) !== -1 && out.indexOf(id) === -1) out.push(id)
    }
    return out
  }

  function normalizeAutoProviders(raw, enabledList) {
    if (!raw || typeof raw.length !== "number" || typeof raw === "string") return []
    var out = []
    for (var i = 0; i < raw.length; i++) {
      var id = String(raw[i] || "").toLowerCase()
      if (enabledList.indexOf(id) !== -1 && supportedProviders.indexOf(id) !== -1 && out.indexOf(id) === -1) {
        out.push(id)
      }
    }
    return out
  }

  function arraysEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false
    }
    return true
  }

  function readBoolSetting(key, fallback) {
    var val = root.setting(key, fallback)
    return typeof val === "boolean" ? val : fallback
  }

  function resolveNumberMode() {
    var mode = String(root.setting("numberMode", "") || "").toLowerCase()
    if (mode === "auto" || mode === "off" || mode === "on") return mode
    return "auto"
  }

  function resolveCountdownMode() {
    var mode = String(root.setting("countdownMode", "") || "").toLowerCase()
    if (mode === "auto" || mode === "off" || mode === "on") return mode
    var legacy = root.setting("showCountdowns", undefined)
    if (legacy === false) return "off"
    return "auto"
  }

  function resolveIconPosition() {
    var pos = String(root.setting("iconPosition", "") || "").toLowerCase()
    if (pos === "left" || pos === "center") return pos
    return "center"
  }

  function resolveSessionMode() {
    var mode = String(root.setting("sessionMode", "") || "").toLowerCase()
    if (mode === "off" || mode === "bar" || mode === "full") return mode
    var legacy = root.setting("showSession", undefined)
    if (legacy === false) return "off"
    return "full"
  }

  function syncFromSettings() {
    if (saveQueue.length > 0 || saveProcess.running) return
    var configured = root.settings ? root.settings.providers : undefined
    localProviders = configured === undefined || configured === null
      ? defaultProviders.slice()
      : normalizeProviders(configured)
    var configuredAuto = root.settings ? root.settings.autoProviders : undefined
    localAutoProviders = configuredAuto === undefined || configuredAuto === null
      ? localProviders.slice()
      : normalizeAutoProviders(configuredAuto, localProviders)
    localShowPace = readBoolSetting("showPace", true)
    localNumberMode = resolveNumberMode()
    localCountdownMode = resolveCountdownMode()
    localIconPosition = resolveIconPosition()
    localSessionMode = resolveSessionMode()
    localShowResetCredits = readBoolSetting("showResetCredits", true)
    Qt.callLater(recomputeVisibleProviders)
  }

  function handleOpenPopup(tab) {
    closeHoverCard()
    if (popupOpen && popupTab === tab) {
      popupOpen = false
    } else {
      popupTab = tab
      popupOpen = true
    }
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

  function handleSnapshotChanged(provider, snapshot) {
    var next = Object.assign({}, providerSnapshots)
    next[provider] = snapshot
    providerSnapshots = next
  }

  function handleSetNumberMode(mode) {
    if (mode !== "auto" && mode !== "off" && mode !== "on") return
    localNumberMode = mode
    enqueueSave("numberMode", mode)
  }

  function handleSetCountdownMode(mode) {
    if (mode !== "auto" && mode !== "off" && mode !== "on") return
    localCountdownMode = mode
    enqueueSave("countdownMode", mode)
  }

  function handleSetIconPosition(pos) {
    if (pos !== "left" && pos !== "center") return
    localIconPosition = pos
    enqueueSave("iconPosition", pos)
  }

  function handleSetSessionMode(mode) {
    if (mode !== "off" && mode !== "bar" && mode !== "full") return
    localSessionMode = mode
    enqueueSave("sessionMode", mode)
    Qt.callLater(recomputeVisibleProviders)
  }

  function recomputeVisibleProviders() {
    var count = 0
    for (var i = 0; i < providerRepeater.count; i++) {
      var item = providerRepeater.itemAt(i)
      if (item && item.shown) count++
    }
    visibleProviderCount = count
  }

  function enqueueSave(key, value) {
    var next = saveQueue.slice()
    var replaced = false
    for (var i = 0; i < next.length; i++) {
      if (next[i].key === key) {
        next[i] = { key: key, value: value }
        replaced = true
        break
      }
    }
    if (!replaced) next.push({ key: key, value: value })
    saveQueue = next
    flushSaveQueue()
  }

  function flushSaveQueue() {
    if (saveProcess.running || saveQueue.length === 0) return
    var next = saveQueue.slice()
    var item = next.shift()
    saveQueue = next
    saveProcess.command = ["omarchy-bar", "set", "bc.agent-quota", item.key, JSON.stringify(item.value), "--json"]
    saveProcess.running = true
  }

  function handleSetProviderMode(id, mode) {
    if (mode !== "on" && mode !== "auto" && mode !== "off") return
    var nextProviders = localProviders.slice()
    var nextAuto = localAutoProviders.slice()
    var provIdx = nextProviders.indexOf(id)
    var autoIdx = nextAuto.indexOf(id)

    if (mode === "on") {
      if (provIdx === -1) nextProviders.push(id)
      if (autoIdx !== -1) nextAuto.splice(autoIdx, 1)
    } else if (mode === "auto") {
      if (provIdx === -1) nextProviders.push(id)
      if (autoIdx === -1) nextAuto.push(id)
    } else {
      if (provIdx !== -1) nextProviders.splice(provIdx, 1)
      if (autoIdx !== -1) nextAuto.splice(autoIdx, 1)
    }

    var providersChanged = !arraysEqual(localProviders, nextProviders)
    var autoChanged = !arraysEqual(localAutoProviders, nextAuto)
    localProviders = nextProviders
    localAutoProviders = nextAuto
    if (providersChanged) enqueueSave("providers", nextProviders)
    if (autoChanged) enqueueSave("autoProviders", nextAuto)
    Qt.callLater(recomputeVisibleProviders)
  }

  function handleMoveProvider(id, delta) {
    var idx = localProviders.indexOf(id)
    if (idx === -1) return
    var target = idx + delta
    if (target < 0 || target >= localProviders.length) return
    var next = localProviders.slice()
    var tmp = next[idx]
    next[idx] = next[target]
    next[target] = tmp
    localProviders = next
    enqueueSave("providers", next)
  }

  function handleToggleSetting(key, value) {
    if (key === "showPace") localShowPace = value
    else if (key === "showResetCredits") localShowResetCredits = value
    enqueueSave(key, value)
    Qt.callLater(recomputeVisibleProviders)
  }

  property var refreshFeedback: ({})
  property bool refreshing: false

  function showRefresh(feedback, running) {
    refreshFeedback = feedback
    refreshing = running
    if (running) feedbackTimer.stop()
    else feedbackTimer.restart()
  }

  Timer {
    id: feedbackTimer
    interval: 3000
    onTriggered: root.refreshFeedback = ({})
  }

  Component.onCompleted: {
    syncFromSettings()
    RefreshState.widgets.push(root)
    if (RefreshState.shared.running) showRefresh(RefreshState.shared.feedback, true)
  }
  Component.onDestruction: {
    RefreshState.widgets = RefreshState.widgets.filter(widget => widget !== root)
    if (root.ownsRefresh) {
      // Destroying the Process skips its stop handler. Treat the interrupted batch as failed.
      root.ownsRefresh = false
      Refresh.release(RefreshState.shared, refreshProcess.command, root.beforeRefresh, {}, Date.now())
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
        id: providerRepeater
        model: root.localProviders
        delegate: ProviderItem {
          required property string modelData
          bar: root.bar
          provider: modelData
          usageDir: root.usageDir
          opacity: root.refreshFeedback[agentId] === "running" ? 0.65 : 1
          baseFontSize: root.baseFontSize
          showPace: root.localShowPace
          numberMode: root.localNumberMode
          countdownMode: root.localCountdownMode
          iconPosition: root.localIconPosition
          sessionMode: root.localSessionMode
          showResetCredits: root.localShowResetCredits
          autoMode: root.localAutoProviders.indexOf(modelData) !== -1
          strings: translations
          onRefreshRequested: root.refreshUsage(true, agentId)
          onOverviewRequested: root.handleOpenPopup("overview")
          onSettingsRequested: root.handleOpenPopup("settings")
          onShownStateChanged: root.recomputeVisibleProviders()
          onSnapshotChanged: function(p, s) { root.handleSnapshotChanged(p, s) }
          onHoverChanged: function(p, item, hovered) { root.handleProviderHover(p, item, hovered) }
        }
        onCountChanged: Qt.callLater(root.recomputeVisibleProviders)
      }
    }

    BarClickTarget {
      id: fallbackBox
      bar: root.bar

      function triggerPress(button) {
        if (root.bar) root.bar.hideTooltip(fallbackBox)
        if (button === Qt.RightButton) root.handleOpenPopup("settings")
        else if (button === Qt.LeftButton) root.handleOpenPopup(root.localProviders.length > 0 ? "overview" : "settings")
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
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onEntered: if (root.bar) {
          root.bar.showTooltip(fallbackBox, root.localProviders.length > 0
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
        anchorItem: root.hoveredItem || root
        bar: root.bar
        owner: hoverOwner
        open: root.hoverOpen && !root.popupOpen && root.hoveredItem !== null
        strings: translations
        refreshFeedback: root.refreshFeedback
        provider: root.hoveredProvider
        snapshot: root.providerSnapshots[root.hoveredProvider] || null
        isAuto: root.localAutoProviders.indexOf(root.hoveredProvider) !== -1
        onContainsMouseChanged: {
          if (containsMouse) hoverHideTimer.stop()
          else if (root.hoverOpen && !(root.hoveredItem && root.hoveredItem.isHovered)) hoverHideTimer.restart()
        }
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
        allProviders: root.supportedProviders
        enabledProviders: root.localProviders
        autoProviders: root.localAutoProviders
        showPace: root.localShowPace
        numberMode: root.localNumberMode
        countdownMode: root.localCountdownMode
        iconPosition: root.localIconPosition
        sessionMode: root.localSessionMode
        showResetCredits: root.localShowResetCredits
        onSetActiveTab: function(tab) { root.popupTab = tab }
        onSetProviderMode: function(id, mode) { root.handleSetProviderMode(id, mode) }
        onMoveProvider: function(id, delta) { root.handleMoveProvider(id, delta) }
        onToggleSetting: function(key, value) { root.handleToggleSetting(key, value) }
        onSetNumberMode: function(mode) { root.handleSetNumberMode(mode) }
        onSetCountdownMode: function(mode) { root.handleSetCountdownMode(mode) }
        onSetIconPosition: function(pos) { root.handleSetIconPosition(pos) }
        onSetSessionMode: function(mode) { root.handleSetSessionMode(mode) }
        onRefreshAll: root.refreshUsage(true, "")
      }
    }
  }

  function reloadUsage(onlyAgent) {
    var records = {}
    for (var i = 0; i < providerRepeater.count; i++) {
      var item = providerRepeater.itemAt(i)
      if (item && (!onlyAgent || item.agentId === onlyAgent))
        records[item.agentId] = item.reloadUsage()
    }
    return records
  }

  function refreshUsage(force, onlyAgent) {
    var records = reloadUsage(onlyAgent)
    var command = Refresh.claim(RefreshState.shared, records, Date.now(), force)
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
    onTriggered: root.refreshUsage(false, "")
  }

  Process {
    id: refreshProcess
    // Release on any stop, including a failed start, so no monitor stays locked out.
    // Atomic replacements can leave a file watch on the old inode, so re-read.
    onRunningChanged: {
      if (running || !root.ownsRefresh) return
      root.ownsRefresh = false
      var records = root.reloadUsage("")
      Refresh.release(RefreshState.shared, command, root.beforeRefresh, records, Date.now())
      RefreshState.publish()
    }
  }

  Process {
    id: saveProcess
    onRunningChanged: {
      if (!running) {
        root.flushSaveQueue()
        if (root.saveQueue.length === 0) root.syncFromSettings()
      }
    }
  }
}
