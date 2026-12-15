pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Pace.js" as Pace

PopupCard {
  id: root

  property var strings: null
  property string provider: ""
  property var refreshFeedback: ({})
  property var snapshot: null
  property bool isAuto: false

  triggerMode: "hover"

  component MiniPaceGauge: Column {
    id: miniGauge
    property var pace: null
    width: 10
    spacing: 1

    Repeater {
      model: 5
      delegate: Rectangle {
        required property int index
        readonly property int step: miniGauge.pace ? miniGauge.pace.balanceStep : 0
        readonly property bool filled: miniGauge.pace !== null && (
          step > 0 ? (index <= 2 && index >= 2 - step)
          : step < 0 ? (index >= 2 && index <= 2 - step)
          : (index === 2)
        )
        anchors.horizontalCenter: parent ? parent.horizontalCenter : undefined
        width: filled ? (6 + Math.abs(index - 2) * 2) : 3
        height: 1.5
        radius: 1
        color: filled ? miniGauge.pace.color : Commons.Color.popups.text
        opacity: filled ? 1 : 0.22
      }
    }
  }

  readonly property var cardWindows: snapshot && Array.isArray(snapshot.windows) ? snapshot.windows : []
  readonly property var cardExtraLines: snapshot && Array.isArray(snapshot.extraLines) ? snapshot.extraLines : []

  function t(key, fallback) {
    return strings ? strings.t(key) : fallback
  }

  function paceForWindow(snap, label) {
    if (!snap) return null
    if (String(label || "").toLowerCase().indexOf("week") !== -1) return snap.weeklyPace || null
    return snap.sessionPace || null
  }

  function statusSummary(snap) {
    if (!snap || !snap.tooltip) return t("overview.empty", "No quota data yet")
    var lines = String(snap.tooltip).split("\n")
    for (var i = lines.length - 1; i >= 0; i--) {
      var line = lines[i].trim()
      if (line !== "") return line
    }
    return t("overview.empty", "No quota data yet")
  }

  onAnchorItemChanged: {
    if (open) {
      Qt.callLater(function() {
        if (root.open && root.anchor && typeof root.anchor.updateAnchor === "function") {
          root.anchor.updateAnchor()
        }
      })
    }
  }

  contentWidth: fittedContentWidth(Style.space(300))
  contentHeight: fittedContentHeight(column.implicitHeight)

  Column {
    id: column
    width: parent.width
    spacing: Style.space(6)

    Item {
      width: parent.width
      height: 22

      Row {
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(6)

        Item {
          anchors.verticalCenter: parent.verticalCenter
          width: 17
          height: 17

          Image {
            readonly property int iconSize: root.provider === "gemini" ? 17 : (root.provider === "muse" ? 16 : 14)
            anchors.centerIn: parent
            width: iconSize
            height: iconSize
            source: root.provider ? Qt.resolvedUrl("assets/" + root.provider + ".svg") : ""
            sourceSize.width: iconSize * 2
            sourceSize.height: iconSize * 2
            fillMode: Image.PreserveAspectFit
            smooth: true
            mipmap: true
          }
        }

        Text {
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.provider ? root.t("provider." + root.provider, root.provider) : ""
          color: Commons.Color.popups.text
          font.family: Style.font.family
          font.pixelSize: Style.font.subtitle
          font.bold: true
        }

        Text {
          visible: root.isAuto
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.snapshot && root.snapshot.shownOnBar === false
            ? root.t("overview.autoHidden", "Auto · hidden")
            : root.t("overview.auto", "Auto")
          color: Commons.Color.popups.text
          opacity: 0.55
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }

        Text {
          visible: root.snapshot !== null && root.snapshot.stale === true
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.t("overview.stale", "Stale")
          color: Commons.Color.urgent
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }
      }

      Text {
        visible: root.snapshot !== null && String(root.snapshot.plan || "") !== ""
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: root.snapshot && root.snapshot.plan ? root.snapshot.plan : ""
        color: Commons.Color.popups.text
        opacity: 0.65
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    UpdateLabel {
      strings: root.strings
      snapshot: root.snapshot
      feedback: root.refreshFeedback
      provider: root.provider
    }

    PanelSeparator {}

    Repeater {
      model: root.cardWindows
      delegate: Column {
        id: winCard
        required property int index
        required property var modelData
        readonly property var winPace: root.paceForWindow(root.snapshot, modelData.label)
        width: column.width
        spacing: 2

        Item {
          width: winCard.width
          height: 20

          Text {
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: winCard.modelData.label
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            font.bold: true
          }

          Row {
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(6)

            Text {
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.left + "%"
              color: winCard.modelData.color !== "" ? winCard.modelData.color : Commons.Color.popups.text
              font.family: Style.font.family
              font.pixelSize: Style.font.body
              font.bold: true
            }

            MiniPaceGauge {
              visible: winCard.winPace !== null
              anchors.verticalCenter: parent.verticalCenter
              pace: winCard.winPace
            }

            Text {
              visible: text !== ""
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: Pace.label(winCard.modelData.left, winCard.winPace, root.t)
              color: winCard.winPace && winCard.winPace.color ? winCard.winPace.color : Commons.Color.popups.text
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }
          }
        }

        Row {
          visible: winCard.modelData.resetText !== ""
          width: winCard.width
          spacing: 0

          Text {
            textFormat: Text.PlainText
            text: "Resets in "
            color: Commons.Color.popups.text
            opacity: 0.65
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            textFormat: Text.PlainText
            text: winCard.modelData.resetText
            color: winCard.modelData.resetColor !== "" ? winCard.modelData.resetColor : Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            visible: String(winCard.modelData.resetAtText || "") !== ""
            textFormat: Text.PlainText
            text: " · " + String(winCard.modelData.resetAtText || "")
            color: Commons.Color.popups.text
            opacity: 0.65
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
        }

        Item {
          visible: winCard.index < root.cardWindows.length - 1
          width: winCard.width
          height: 2
        }
      }
    }

    Text {
      visible: root.cardWindows.length === 0
      width: column.width
      textFormat: Text.PlainText
      text: root.statusSummary(root.snapshot)
      color: Commons.Color.popups.text
      opacity: 0.72
      wrapMode: Text.WordWrap
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    Row {
      visible: root.snapshot !== null && root.snapshot.resetCredits !== null
      width: column.width
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: root.snapshot && root.snapshot.resetCredits
          ? ("\u27F3" + root.snapshot.resetCredits.count + " available")
          : ""
        color: Commons.Color.popups.text
        opacity: 0.78
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }

      Text {
        visible: root.snapshot !== null && root.snapshot.resetCredits !== null
          && String(root.snapshot.resetCredits.expiryText || "") !== ""
        textFormat: Text.PlainText
        text: " · expires in "
        color: Commons.Color.popups.text
        opacity: 0.65
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }

      Text {
        visible: root.snapshot !== null && root.snapshot.resetCredits !== null
          && String(root.snapshot.resetCredits.expiryText || "") !== ""
        textFormat: Text.PlainText
        text: root.snapshot && root.snapshot.resetCredits ? String(root.snapshot.resetCredits.expiryText || "") : ""
        color: root.snapshot && root.snapshot.resetCredits && root.snapshot.resetCredits.expiryColor !== ""
          ? root.snapshot.resetCredits.expiryColor
          : Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    Repeater {
      model: root.cardExtraLines
      delegate: Text {
        required property string modelData
        width: column.width
        textFormat: Text.PlainText
        text: modelData
        color: Commons.Color.popups.text
        opacity: 0.65
        elide: Text.ElideRight
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    PanelSeparator {}

    Text {
      width: column.width
      textFormat: Text.PlainText
      text: root.t("hover.hint", "Click: overview · Right-click: settings")
      color: Commons.Color.popups.text
      opacity: 0.5
      font.family: Style.font.family
      font.pixelSize: Math.max(9, Style.font.caption - 1)
    }
  }
}
