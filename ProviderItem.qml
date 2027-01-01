pragma ComponentBehavior: Bound
import QtQuick
import "PillPress.js" as PillPress
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Pace.js" as Pace
import "Card.js" as Card
import qs.Commons
import qs.Commons as Commons

BarClickTarget {
  id: root
  property string provider: "codex"
  readonly property string agentId: Usage.agentId(provider)
  property real baseFontSize: 11
  property var preferences: Settings.read()
  property var gaugePalette: null
  signal refreshRequested()

  readonly property int horizontalPadding: 6
  readonly property int iconSize: provider === "gemini" ? 16 : (provider === "muse" ? 14 : (provider === "claude" ? 13 : 12))
  readonly property color normalTextColor: root.bar ? root.bar.barForeground : Commons.Color.foreground
  readonly property color urgentTextColor: root.bar ? root.bar.urgent : Commons.Color.urgent
  readonly property color labelColor: pillLayout.labelRole === 'urgent' ? urgentTextColor : normalTextColor
  readonly property string labelFontFamily: root.bar ? root.bar.fontFamily : Style.font.family

  required property var usage
  readonly property bool isHovered: mouseArea.containsMouse

  component WindowLabel: Row {
    id: winLabel
    required property var modelData
    readonly property var windowData: modelData.window
    property bool showSeparator: false
    readonly property bool showNum: modelData.showNumber
    readonly property bool showCd: modelData.showCountdown
    visible: winLabel.windowData !== null && (showNum || showCd)
    opacity: winLabel.windowData && winLabel.windowData.blockedByWeekly ? 0.6 : 1.0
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
      color: Pace.color(winLabel.windowData?.color, Commons.Color, root.labelColor, root.gaugePalette, root.pillSurface)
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
        color: root.labelColor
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

  // Light bar text means a dark surface: a clear bar shows the wallpaper, not the theme's background.
  readonly property color barSurface: Commons.Util.luminance(normalTextColor) >= 0.5 ? "black" : Commons.Color.bar.background
  readonly property color pillSurface: Qt.tint(barSurface, pill.color)
  readonly property var pillLayout: usage.pillLayout
  readonly property var sessionDetails: pillLayout.sessions.filter(win => win.showNumber || win.showCountdown)

  signal overviewRequested()
  signal settingsRequested()
  signal hoverChanged(string provider, var item, bool hovered)

  visible: usage.shownOnBar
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

    Repeater {
      model: root.sessionDetails
      delegate: WindowLabel {
        required property int index
        y: (content.height - height) / 2
        showSeparator: index > 0
      }
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.pillLayout.showSessionPace
      pace: root.usage.sessionPace
      gaugePalette: root.gaugePalette
      surface: root.pillSurface
      fallbackColor: root.labelColor
    }

    ProviderIcon {
      provider: root.provider
      iconSize: root.iconSize
      surface: root.barSurface
      y: (content.height - height) / 2 + 0.5
    }

    Text {
      readonly property var badge: root.usage.drain ? Card.drainBadge(root.usage.drain) : null
      visible: !!badge
      y: (content.height - height) / 2
      textFormat: Text.PlainText
      text: badge ? badge.glyph : ""
      color: Pace.color(badge ? badge.colorRole : "", Commons.Color, root.normalTextColor, root.gaugePalette)
      opacity: badge ? badge.opacity : 1
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize + (badge ? badge.barGrow : 0)
      renderType: Text.NativeRendering
    }

    Text {
      visible: root.pillLayout.question || (!root.pillLayout.quiet && !root.usage.paused && !root.usage.stale && root.usage.windows.length === 0)
      y: (content.height - height) / 2
      textFormat: Text.PlainText
      text: root.usage.idle ? "—" : "?"
      color: root.pillLayout.question ? Pace.color("warning", Commons.Color, root.labelColor, root.gaugePalette, root.pillSurface) : root.usage.idle ? root.normalTextColor : root.labelColor
      opacity: root.usage.idle ? 0.65 : 1.0
      font.family: root.labelFontFamily
      font.pixelSize: root.baseFontSize
      renderType: Text.NativeRendering
    }

    PaceGauge {
      y: Math.round((content.height - height) / 2)
      visible: root.pillLayout.showWeeklyPace
      pace: root.usage.weeklyPace
      gaugePalette: root.gaugePalette
      surface: root.pillSurface
      fallbackColor: root.labelColor
    }

    Repeater {
      model: root.pillLayout.weekly
      delegate: WindowLabel {
        required property int index
        y: (content.height - height) / 2
        showSeparator: index > 0
      }
    }

    Row {
      visible: !root.pillLayout.question && !!root.pillLayout.credits && root.pillLayout.credits.shown && root.usage.resetCredits !== null
      y: (content.height - height) / 2
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: " "
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
      }

      Text {
        y: Math.ceil((parent.height - height) / 2)
        textFormat: Text.PlainText
        text: Card.CREDITS_ICON
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize + Card.ICON_GROW
        renderType: Text.NativeRendering
      }

      Text {
        y: Math.ceil((parent.height - height) / 2)
        textFormat: Text.PlainText
        leftPadding: 4
        text: root.usage.resetCredits ? root.usage.resetCredits.count : ""
        color: root.labelColor
        font.family: root.labelFontFamily
        font.pixelSize: root.baseFontSize
        renderType: Text.NativeRendering
      }

      Row {
        y: Math.ceil((parent.height - height) / 2)
        visible: root.pillLayout.credits.expiry && root.usage.resetCredits !== null && root.usage.resetCredits.barExpiryText !== ""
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
          text: root.usage.resetCredits ? root.usage.resetCredits.barExpiryText : ""
          color: Pace.color(root.usage.resetCredits?.expiryColor, Commons.Color, root.labelColor, root.gaugePalette, root.pillSurface)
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
    PillPress.triggerPress(root, button)
  }
}
