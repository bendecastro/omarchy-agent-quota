pragma ComponentBehavior: Bound
import QtQuick
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Visibility.js" as Visibility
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
  property var beforeRefresh: ({})
  readonly property int visibleProviderCount: countShown(providerSnapshots)
  property var saveQueue: []
  readonly property var providerSnapshots: overviewSnapshots(preferences, reader.snapshots)

  RecordsReader {
    id: reader
    usageDir: root.usageDir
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

  function pillSnapshot(provider, settings, records) {
    const now = Date.now()
    const usage = records[provider] || Usage.snapshot(provider, null, now)
    const layout = Visibility.layout(usage, Object.assign({}, settings, {
      autoMode: settings.autoProviders.includes(provider)
    }), now)
    return Object.assign({}, usage, { pillLayout: layout, shownOnBar: layout.shown })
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
    if (saveQueue.length && RefreshState.widgets.length) {
      const writer = RefreshState.widgets[0]
      writer.saveQueue = saveQueue
      writer.flushSaveQueue()
    }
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
        model: root.preferences.providers
        delegate: ProviderItem {
          required property string modelData
          bar: root.bar
          provider: modelData
          usage: root.providerSnapshots[modelData] || root.pillSnapshot(modelData, root.preferences, reader.snapshots)
          opacity: root.refreshFeedback[agentId] === "running" ? 0.65 : 1
          baseFontSize: root.baseFontSize
          preferences: root.preferences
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
        acceptedButtons: Qt.LeftButton | Qt.RightButton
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
        preferences: root.preferences
        onSetActiveTab: function(tab) { root.popupTab = tab }
        onChange: (key, value) => RefreshState.widgets[0].changeSetting(key, value)
        onRefreshAll: root.refreshUsage(true, "")
      }
    }
  }

  function refreshUsage(force, onlyAgent) {
    var records = reader.reloadUsage(preferences.providers, onlyAgent)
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
      var records = reader.reloadUsage(root.preferences.providers, "")
      Refresh.release(RefreshState.shared, command, root.beforeRefresh, records, Date.now())
      RefreshState.publish()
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
