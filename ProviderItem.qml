pragma ComponentBehavior: Bound
import QtQuick
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons

Item {
  id: root

  property var bar: null
  property string provider: "codex"
  property string quotaBin: ""
  property int pollIntervalSeconds: 30
  property real baseFontSize: 11
  property bool showPace: true
  property string numberMode: "on"
  property string countdownMode: "auto"
  property string iconPosition: "left"
  property string sessionMode: "full"
  property bool showResetCredits: true
  property bool autoMode: false
  property var strings: null
  property int refreshTrigger: 0

  readonly property int horizontalPadding: 6
  readonly property int iconSize: provider === "gemini" ? 16 : (provider === "muse" ? 14 : (provider === "claude" ? 13 : 12))
  readonly property color normalTextColor: root.bar ? root.bar.foreground : Commons.Color.foreground
  readonly property color urgentTextColor: root.bar ? root.bar.urgent : Commons.Color.urgent
  readonly property color labelColor: statusActive ? urgentTextColor : normalTextColor
  readonly property string labelFontFamily: root.bar ? root.bar.fontFamily : Style.font.family

  property var windowsData: []
  property var resetCreditsData: null
  property var sessionPaceData: null
  property var weeklyPaceData: null
  property string planText: ""
  property var extraLinesData: []
  property bool statusActive: false
  property bool isSetupStatus: false
  property bool isIdleStatus: false
  property bool isStaleStatus: false
  property string tooltipText: ""
  property string lastStatus: ""
  property string inFlightProvider: ""
  property bool pendingPoll: false
  readonly property bool isHovered: mouseArea.containsMouse

  component PaceGauge: Column {
    id: gauge
    property var pace: null
    property color fallbackColor: root.labelColor
    width: 11
    spacing: 2

    Repeater {
      model: 5
      delegate: Rectangle {
        required property int index
        readonly property int step: gauge.pace ? gauge.pace.balanceStep : 0
        readonly property bool filled: gauge.pace !== null && (
          step > 0 ? (index <= 2 && index >= 2 - step)
          : step < 0 ? (index >= 2 && index <= 2 - step)
          : (index === 2)
        )
        anchors.horizontalCenter: parent ? parent.horizontalCenter : undefined
        width: filled ? (7 + Math.abs(index - 2) * 2) : 4
        height: 2
        radius: 1
        color: filled ? gauge.pace.color : gauge.fallbackColor
        opacity: filled ? 1 : 0.22
      }
    }
  }

  component ProviderIcon: Image {
    width: root.iconSize
    height: root.iconSize
    source: Qt.resolvedUrl("assets/" + root.provider + ".svg")
    sourceSize.width: root.iconSize * 2
    sourceSize.height: root.iconSize * 2
    fillMode: Image.PreserveAspectFit
    smooth: true
    mipmap: true
  }

  component WindowLabel: Row {
    id: winLabel
    property var windowData: null
    property bool showSeparator: false
    property bool activeSide: true
    readonly property bool showNum: root.shouldShowNumber(winLabel.windowData)
    readonly property bool showCd: root.shouldShowCountdown(winLabel.windowData)
    visible: winLabel.activeSide && winLabel.windowData !== null && (showNum || showCd)
    spacing: 0

    Text {
      visible: winLabel.showSeparator && (winLabel.showNum || winLabel.showCd)
      y: (parent.height - height) / 2
      textFormat: Text.PlainText
      text: "/"
      color: root.labelColor
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize
      renderType: Text.NativeRendering
    }

    Text {
      visible: winLabel.showNum
      y: (parent.height - height) / 2
      textFormat: Text.PlainText
      text: winLabel.windowData ? (winLabel.windowData.left + "%") : ""
      color: winLabel.windowData && winLabel.windowData.color !== "" ? winLabel.windowData.color : root.labelColor
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize + 1
      renderType: Text.NativeRendering
    }

    Row {
      visible: winLabel.showCd
      y: (parent.height - height) / 2
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: "("
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }

      Text {
        textFormat: Text.PlainText
        text: winLabel.windowData ? winLabel.windowData.resetText : ""
        color: winLabel.windowData && winLabel.windowData.resetColor !== "" ? winLabel.windowData.resetColor : root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }

      Text {
        textFormat: Text.PlainText
        text: ")"
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }
    }
  }

  function isShortSessionWindow(w) {
    var label = String((w && w.label) || "").toLowerCase()
    return label.indexOf("hour") !== -1 || label.indexOf("min") !== -1
  }

  function needsAttention(win) {
    if (win.left === 0) return true
    var weekly = win.label === "Weekly"
    if (weekly && /^([1-5]?[0-9]m|([1-9]|1[0-9]|2[0-3])h[0-5][0-9])$/.test(win.resetText)) return true
    var pace = weekly ? root.weeklyPaceData : (root.isShortSessionWindow(win) ? root.sessionPaceData : null)
    return pace !== null && pace.hasBalanceStep && pace.balanceStep === -2
  }

  function sessionNudge(win, session, weekly, windows) {
    return win.label === "5-hour" && win.left > 0 && /^[1-5]?[0-9]m$/.test(win.resetText)
      && session !== null && session.hasBalanceStep && session.balanceStep > 0
      && weekly !== null && weekly.hasBalanceStep && weekly.balanceStep >= 0
      && windows.some(w => w.label === "Weekly" && w.left > 0)
  }

  function isUrgentWindow(win) {
    return root.needsAttention(win) || root.sessionNudge(win, root.sessionPaceData, root.weeklyPaceData, root.windowsData)
  }

  function shouldShowNumber(win) {
    if (!win) return false
    if (root.sessionMode !== "full" && root.isShortSessionWindow(win)) return false
    if (root.numberMode === "on") return true
    if (root.numberMode === "off") return false
    return root.isUrgentWindow(win)
  }

  function shouldShowCountdown(win) {
    if (!win || !win.resetText) return false
    if (root.sessionMode !== "full" && root.isShortSessionWindow(win)) return false
    if (root.countdownMode === "on") return true
    if (root.countdownMode === "off") return false
    return root.isUrgentWindow(win)
  }

  readonly property var displayWindows: {
    if (sessionMode !== "off" || windowsData.length <= 1) return windowsData
    var weeklyOnly = []
    for (var i = 0; i < windowsData.length; i++) {
      var label = String(windowsData[i].label || "").toLowerCase()
      if (label.indexOf("week") !== -1) weeklyOnly.push(windowsData[i])
    }
    return weeklyOnly.length > 0 ? weeklyOnly : windowsData
  }

  readonly property var leftWindows: {
    var out = []
    for (var i = 0; i < displayWindows.length; i++) {
      if (isShortSessionWindow(displayWindows[i])) out.push(displayWindows[i])
    }
    return out
  }

  readonly property var rightWindows: {
    var out = []
    for (var i = 0; i < displayWindows.length; i++) {
      if (!isShortSessionWindow(displayWindows[i])) out.push(displayWindows[i])
    }
    return out
  }

  readonly property bool hasLeftSection: {
    if (leftWindows.length === 0) return false
    if (showPace && sessionMode !== "off" && sessionPaceData !== null) return true
    for (var i = 0; i < leftWindows.length; i++) {
      if (shouldShowNumber(leftWindows[i]) || shouldShowCountdown(leftWindows[i])) return true
    }
    return false
  }

  readonly property bool hasRightSection: {
    if (rightWindows.length === 0) return false
    if (showPace && weeklyPaceData !== null) return true
    for (var i = 0; i < rightWindows.length; i++) {
      if (shouldShowNumber(rightWindows[i]) || shouldShowCountdown(rightWindows[i])) return true
    }
    return false
  }

  readonly property bool autoNeeded: {
    if (isIdleStatus) {
      return provider !== "muse" && tooltipText.indexOf("No active subscription") === -1
    }
    if (weeklyPaceData !== null && weeklyPaceData.hasBalanceStep && weeklyPaceData.balanceStep === 2) {
      return true
    }
    for (var i = 0; i < windowsData.length; i++) {
      var w = windowsData[i]
      if (needsAttention(w)) return true
      if (isUrgentWindow(w) && (shouldShowNumber(w) || shouldShowCountdown(w))) return true
    }
    return false
  }

  readonly property bool shown: {
    return !autoMode || (!isSetupStatus && autoNeeded)
  }

  signal overviewRequested()
  signal settingsRequested()
  signal shownStateChanged()
  signal snapshotChanged(string provider, var snapshot)
  signal hoverChanged(string provider, var item, bool hovered)

  onShownChanged: {
    shownStateChanged()
    if (lastStatus !== "") emitSnapshot(lastStatus)
  }

  function t(key, fallback) {
    return strings ? strings.t(key) : fallback
  }

  function validColor(value, fallback) {
    var text = String(value || "")
    return /^#[0-9a-f]{6}$/i.test(text) ? text : fallback
  }

  function safeTooltip(text) {
    return String(text || "").replace(/[<>]/g, "").slice(0, 1200)
  }

  function parsePace(pace) {
    if (!pace || typeof pace !== "object") return null
    var color = String(pace.color || "")
    if (!/^#[0-9a-f]{6}$/i.test(color)) return null
    var step = pace.balanceStep
    if (!Number.isInteger(step) || step < -2 || step > 2) {
      if (!Number.isInteger(pace.segments) || pace.segments < 0 || pace.segments > 6) return null
      var lower = color.toLowerCase()
      step = lower === "#cba6f7" ? 2 : (pace.segments === 6 ? 0 : (pace.segments >= 4 ? -1 : -2))
    }
    var delta = Number(pace.deltaPercent)
    var affordable = Number(pace.affordablePerHour)
    var fairShare = Number(pace.fairSharePerHour)
    return {
      segments: Number.isInteger(pace.segments) ? pace.segments : 0,
      balanceStep: step,
      // Legacy segment estimates can draw a gauge but are not measured balance steps.
      hasBalanceStep: step === pace.balanceStep,
      deltaPercent: Number.isFinite(delta) ? delta : null,
      color: color,
      affordablePerHour: Number.isFinite(affordable) ? affordable : null,
      fairSharePerHour: Number.isFinite(fairShare) ? fairShare : null,
    }
  }

  function emitSnapshot(statusText) {
    lastStatus = statusText
    snapshotChanged(root.provider, {
      provider: root.provider,
      status: statusText,
      stale: root.isStaleStatus,
      idle: root.isIdleStatus,
      setup: root.isSetupStatus,
      error: root.statusActive && !root.isSetupStatus && !root.isStaleStatus,
      shownOnBar: root.shown,
      plan: root.planText,
      extraLines: root.extraLinesData,
      windows: root.windowsData,
      sessionPace: root.sessionPaceData,
      weeklyPace: root.weeklyPaceData,
      resetCredits: root.resetCreditsData,
      tooltip: root.tooltipText,
    })
  }

  function resetUnavailable(msg) {
    windowsData = []
    resetCreditsData = null
    sessionPaceData = null
    weeklyPaceData = null
    planText = ""
    extraLinesData = []
    statusActive = true
    isSetupStatus = false
    isIdleStatus = false
    isStaleStatus = false
    tooltipText = safeTooltip(msg)
    emitSnapshot("error")
  }

  function parsePayload(raw) {
    var trimmed = String(raw || "").trim()
    if (!trimmed) {
      resetUnavailable(t("unavailable", "%1 usage unavailable").arg(provider))
      return
    }

    var data = null
    try {
      data = JSON.parse(trimmed)
    } catch (error) {
      resetUnavailable(t("unavailable", "%1 usage unavailable").arg(provider))
      return
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      resetUnavailable(t("unavailable", "%1 usage unavailable").arg(provider))
      return
    }

    if (data.provider && data.provider !== root.provider) return

    var rawWindows = Array.isArray(data.windows) ? data.windows.slice(0, 6) : []
    var nextWindows = []
    for (var i = 0; i < rawWindows.length; i++) {
      var w = rawWindows[i]
      if (!w || typeof w !== "object") continue
      if (w.left == null || String(w.left).trim() === "") continue
      var left = Number(w.left)
      if (!Number.isFinite(left)) continue
      nextWindows.push({
        label: typeof w.label === "string" ? w.label.slice(0, 24) : "",
        left: Math.max(0, Math.min(100, Math.round(left))),
        color: validColor(w.color, ""),
        resetText: typeof w.resetText === "string" ? w.resetText.slice(0, 24) : "",
        resetColor: validColor(w.resetColor, ""),
        resetAtText: typeof w.resetAtText === "string" ? w.resetAtText.slice(0, 32) : "",
      })
    }

    var nextCredits = null
    if (data.resetCredits && typeof data.resetCredits === "object") {
      var count = Number(data.resetCredits.count)
      if (Number.isInteger(count) && count > 0) {
        nextCredits = {
          count: count,
          expiryText: typeof data.resetCredits.expiryText === "string" ? data.resetCredits.expiryText.slice(0, 16) : "",
          expiryColor: validColor(data.resetCredits.expiryColor, ""),
        }
      }
    }

    var nextSessionPace = parsePace(data.sessionPace)
    var nextPace = parsePace(data.weeklyPace)
    if (nextWindows.some(w => sessionNudge(w, nextSessionPace, nextPace, nextWindows))) {
      nextSessionPace.color = "#cba6f7"
    }
    var nextPlan = typeof data.plan === "string" ? data.plan.trim().slice(0, 48) : ""
    var rawExtra = Array.isArray(data.extraLines) ? data.extraLines.slice(0, 6) : []
    var nextExtra = []
    for (var j = 0; j < rawExtra.length; j++) {
      if (typeof rawExtra[j] === "string" && rawExtra[j].trim() !== "") {
        nextExtra.push(rawExtra[j].trim().slice(0, 120))
      }
    }

    var klass = String(data.status || "")
    windowsData = nextWindows
    resetCreditsData = nextCredits
    sessionPaceData = nextSessionPace
    weeklyPaceData = nextPace
    planText = nextPlan
    extraLinesData = nextExtra
    isIdleStatus = klass === "idle"
    isSetupStatus = klass === "setup"
    isStaleStatus = klass === "stale" || data.stale === true
    statusActive = !isIdleStatus && (klass === "setup" || klass === "stale" || klass === "error" || nextWindows.length === 0)
    tooltipText = safeTooltip(data.tooltip || (isSetupStatus
      ? t("setup", "Configure %1 usage fetcher").arg(provider)
      : t("unavailable", "%1 usage unavailable").arg(provider)))
    emitSnapshot(klass)
  }

  function pollNow() {
    if (!root.quotaBin || !root.provider) return
    if (pollProcess.running) {
      pendingPoll = true
      return
    }
    pendingPoll = false
    inFlightProvider = root.provider
    pollProcess.command = [root.quotaBin, inFlightProvider]
    pollProcess.running = true
  }

  function refreshNow() {
    if (!root.quotaBin || !root.provider) return
    if (!refreshProcess.running) {
      refreshProcess.command = [root.quotaBin, root.provider, "--refresh"]
      refreshProcess.running = true
    }
  }

  Component.onCompleted: Qt.callLater(pollNow)
  onProviderChanged: Qt.callLater(pollNow)
  onRefreshTriggerChanged: if (refreshTrigger > 0) refreshNow()

  visible: shown
  onVisibleChanged: if (!visible) root.hoverChanged(root.provider, root, false)
  implicitWidth: visible ? (content.implicitWidth + horizontalPadding * 2) : 0
  implicitHeight: root.bar ? root.bar.barSize : Style.bar.sizeHorizontal

  Rectangle {
    id: pill
    anchors.verticalCenter: parent.verticalCenter
    width: parent.width
    height: Math.min(parent.height - 4, 24)
    radius: 6
    color: Qt.alpha(root.normalTextColor, mouseArea.containsMouse ? 0.13 : 0.07)
    border.width: 1
    border.color: Qt.alpha(root.normalTextColor, mouseArea.containsMouse ? 0.22 : 0.11)
    Behavior on color { ColorAnimation { duration: 120 } }
    Behavior on border.color { ColorAnimation { duration: 120 } }
  }

  Row {
    id: content
    anchors.centerIn: parent
    spacing: 4

    ProviderIcon {
      y: (content.height - height) / 2 + 0.5
      visible: root.iconPosition === "left"
    }

    Repeater {
      model: root.leftWindows
      delegate: WindowLabel {
        required property int index
        required property var modelData
        y: (content.height - height) / 2
        activeSide: root.iconPosition === "center"
        windowData: modelData
        showSeparator: index > 0
      }
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.showPace && root.sessionMode !== "off" && root.sessionPaceData !== null && root.leftWindows.length > 0
      pace: root.sessionPaceData
      fallbackColor: root.labelColor
    }

    Repeater {
      model: root.leftWindows
      delegate: WindowLabel {
        required property int index
        required property var modelData
        y: (content.height - height) / 2
        activeSide: root.iconPosition === "left"
        windowData: modelData
        showSeparator: index > 0
      }
    }

    ProviderIcon {
      y: (content.height - height) / 2 + 0.5
      visible: root.iconPosition === "center"
    }

    Rectangle {
      visible: root.iconPosition === "left" && root.hasLeftSection && root.hasRightSection
      y: Math.round((content.height - height) / 2)
      width: 1
      height: 14
      radius: 0.5
      color: Qt.alpha(root.normalTextColor, 0.24)
    }

    Text {
      visible: root.displayWindows.length === 0
      y: (content.height - height) / 2
      textFormat: Text.PlainText
      text: root.isIdleStatus ? "—" : "?"
      color: root.isIdleStatus ? root.normalTextColor : root.labelColor
      opacity: root.isIdleStatus ? 0.65 : 1.0
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize
      renderType: Text.NativeRendering
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.showPace && root.weeklyPaceData !== null && root.rightWindows.length > 0
      pace: root.weeklyPaceData
      fallbackColor: root.labelColor
    }

    Repeater {
      model: root.rightWindows
      delegate: WindowLabel {
        required property int index
        required property var modelData
        y: (content.height - height) / 2
        activeSide: true
        windowData: modelData
        showSeparator: index > 0
      }
    }

    Row {
      visible: root.showResetCredits && root.resetCreditsData !== null
      y: (content.height - height) / 2
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: root.resetCreditsData ? (" \u27F3" + root.resetCreditsData.count) : ""
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }

      Row {
        visible: root.resetCreditsData !== null && root.resetCreditsData.expiryText !== ""
        spacing: 0

        Text {
          textFormat: Text.PlainText
          text: "("
          color: root.labelColor
          font.family: root.labelFontFamily
          font.pixelSize: root.baseFontSize
          renderType: Text.NativeRendering
        }

        Text {
          textFormat: Text.PlainText
          text: root.resetCreditsData ? root.resetCreditsData.expiryText : ""
          color: root.resetCreditsData && root.resetCreditsData.expiryColor !== ""
            ? root.resetCreditsData.expiryColor
            : root.labelColor
          font.family: root.labelFontFamily
          font.pixelSize: root.baseFontSize
          renderType: Text.NativeRendering
        }

        Text {
          textFormat: Text.PlainText
          text: ")"
          color: root.labelColor
          font.family: root.labelFontFamily
          font.pixelSize: root.baseFontSize
          renderType: Text.NativeRendering
        }
      }
    }
  }

  MouseArea {
    id: mouseArea
    anchors.fill: parent
    acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor

    onContainsMouseChanged: root.hoverChanged(root.provider, root, containsMouse)
    onClicked: function(mouse) {
      root.hoverChanged(root.provider, root, false)
      if (mouse.button === Qt.RightButton) root.settingsRequested()
      else if (mouse.button === Qt.MiddleButton) root.refreshNow()
      else if (mouse.button === Qt.LeftButton) root.overviewRequested()
    }
  }

  Process {
    id: pollProcess
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: root.parsePayload(text)
    }
    onRunningChanged: {
      if (!running && root.pendingPoll) {
        root.pendingPoll = false
        Qt.callLater(root.pollNow)
      }
    }
  }

  Process {
    id: refreshProcess
    onRunningChanged: {
      if (!running) followUpTimer.restart()
    }
  }

  Timer {
    id: followUpTimer
    interval: 2000
    repeat: false
    onTriggered: root.pollNow()
  }

  Timer {
    interval: root.pollIntervalSeconds * 1000
    running: root.quotaBin !== ""
    repeat: true
    triggeredOnStart: false
    onTriggered: root.pollNow()
  }
}
