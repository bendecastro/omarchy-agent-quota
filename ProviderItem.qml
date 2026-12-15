pragma ComponentBehavior: Bound
import QtQuick
import "Usage.js" as Usage
import "Visibility.js" as Visibility
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons

BarClickTarget {
  id: root
  property string provider: "codex"
  property string usageDir: ""
  readonly property string agentId: Usage.agentId(provider)
  property real baseFontSize: 11
  property bool showPace: true
  property string numberMode: "on"
  property string countdownMode: "auto"
  property string iconPosition: "left"
  property string sessionMode: "full"
  property bool showResetCredits: true
  property bool autoMode: false
  signal refreshRequested()

  readonly property int horizontalPadding: 6
  readonly property int iconSize: provider === "gemini" ? 16 : (provider === "muse" ? 14 : (provider === "claude" ? 13 : 12))
  readonly property color normalTextColor: root.bar ? root.bar.foreground : Commons.Color.foreground
  readonly property color urgentTextColor: root.bar ? root.bar.urgent : Commons.Color.urgent
  readonly property color labelColor: usage.setup || usage.error || usage.stale ? urgentTextColor : normalTextColor
  readonly property string labelFontFamily: root.bar ? root.bar.fontFamily : Style.font.family

  property var usage: Usage.snapshot(provider, null, Date.now())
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
    required property var modelData
    readonly property var windowData: modelData.window
    property bool showSeparator: false
    property bool activeSide: true
    readonly property bool showNum: modelData.showNumber
    readonly property bool showCd: modelData.showCountdown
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

  readonly property var pillLayout: Visibility.layout(usage, {
    autoMode: root.autoMode,
    sessionMode: root.sessionMode,
    showPace: root.showPace,
    numberMode: root.numberMode,
    countdownMode: root.countdownMode
  }, Date.now())
  readonly property bool shown: pillLayout.shown

  signal overviewRequested()
  signal settingsRequested()
  signal shownStateChanged()
  signal snapshotChanged(string provider, var snapshot)
  signal hoverChanged(string provider, var item, bool hovered)

  onShownChanged: {
    shownStateChanged()
    publishSnapshot()
  }

  function publishSnapshot() {
    snapshotChanged(provider, Object.assign({}, usage, { shownOnBar: shown }))
  }

  function readUsage(text) {
    usage = Usage.snapshotFromText(provider, text, Date.now())
    publishSnapshot()
  }

  function reloadUsage() {
    usageFile.reload()
    return usage
  }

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
      model: root.pillLayout.sessions
      delegate: WindowLabel {
        required property int index
        y: (content.height - height) / 2
        activeSide: root.iconPosition === "center"
        showSeparator: index > 0
      }
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.pillLayout.showSessionPace
      pace: root.usage.sessionPace
      fallbackColor: root.labelColor
    }

    Repeater {
      model: root.pillLayout.sessions
      delegate: WindowLabel {
        required property int index
        y: (content.height - height) / 2
        activeSide: root.iconPosition === "left"
        showSeparator: index > 0
      }
    }

    ProviderIcon {
      y: (content.height - height) / 2 + 0.5
      visible: root.iconPosition === "center"
    }

    Rectangle {
      visible: root.iconPosition === "left" && root.pillLayout.hasLeftSection && root.pillLayout.hasRightSection
      y: Math.round((content.height - height) / 2)
      width: 1
      height: 14
      radius: 0.5
      color: Qt.alpha(root.normalTextColor, 0.24)
    }

    Text {
      visible: root.usage.windows.length === 0
      y: (content.height - height) / 2
      textFormat: Text.PlainText
      text: root.usage.idle ? "—" : "?"
      color: root.usage.idle ? root.normalTextColor : root.labelColor
      opacity: root.usage.idle ? 0.65 : 1.0
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize
      renderType: Text.NativeRendering
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.pillLayout.showWeeklyPace
      pace: root.usage.weeklyPace
      fallbackColor: root.labelColor
    }

    Repeater {
      model: root.pillLayout.weekly
      delegate: WindowLabel {
        required property int index
        y: (content.height - height) / 2
        activeSide: true
        showSeparator: index > 0
      }
    }

    Row {
      visible: root.showResetCredits && root.usage.resetCredits !== null
      y: (content.height - height) / 2
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: root.usage.resetCredits ? (" \u27F3" + root.usage.resetCredits.count) : ""
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }

      Row {
        visible: root.usage.resetCredits !== null && root.usage.resetCredits.expiryText !== ""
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
          text: root.usage.resetCredits ? root.usage.resetCredits.expiryText : ""
          color: root.usage.resetCredits && root.usage.resetCredits.expiryColor !== ""
            ? root.usage.resetCredits.expiryColor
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
    onClicked: mouse => root.triggerPress(mouse.button)
  }

  function triggerPress(button) {
    root.hoverChanged(root.provider, root, false)
    if (button === Qt.RightButton) root.settingsRequested()
    else if (button === Qt.MiddleButton) root.refreshRequested()
    else if (button === Qt.LeftButton) root.overviewRequested()
  }

  FileView {
    id: usageFile
    path: root.usageDir + root.agentId + ".json"
    // The shared poll needs the new timestamp before deciding which agents to fetch.
    blockAllReads: true
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.readUsage(text())
    onLoadFailed: root.readUsage("")
  }
}
