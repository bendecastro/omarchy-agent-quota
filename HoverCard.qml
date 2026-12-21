pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Pace.js" as Pace
import "Card.js" as Card

PopupCard {
  id: root

  property var strings: null
  property string shortcutChord: ""
  property string provider: ""
  property var refreshFeedback: ({})
  property var snapshot: null
  property bool isAuto: false
  property var palette: null

  signal refreshRequested()

  triggerMode: "hover"

  readonly property var cardWindows: snapshot && Array.isArray(snapshot.windows) ? snapshot.windows : []
  readonly property bool hasDriver: cardWindows.some(win => Card.isDriver(snapshot, win, isAuto))
  readonly property var cardExtraLines: snapshot && Array.isArray(snapshot.extraLines) ? snapshot.extraLines : []

  function t(key, fallback) {
    return strings ? strings.t(key) : fallback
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

    TapHandler {
      acceptedButtons: Qt.MiddleButton
      onTapped: if (root.provider) root.refreshRequested()
    }

    ProviderHeader {
      width: parent.width
      provider: root.provider
      snapshot: root.snapshot
      isAuto: root.isAuto
      overview: false
      translate: root.t
    }

    UpdateLabel {
      id: updated
      strings: root.strings
      snapshot: root.snapshot
      feedback: root.refreshFeedback
      provider: root.provider
    }

    PanelSeparator {}

    Text {
      id: blockerText
      visible: text !== ""
      width: column.width
      textFormat: Text.PlainText
      text: Card.blocker(root.snapshot, updated.age, root.t)
      wrapMode: Text.WordWrap
      color: Commons.Color.popups.text
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    Repeater {
      model: root.cardWindows
      delegate: Column {
        id: winCard
        required property int index
        required property var modelData
        readonly property var winPace: Card.paceForWindow(root.snapshot, modelData)
        // With a driver, only the other labels step back; danger colours keep full strength.
        readonly property bool quiet: root.hasDriver && !Card.isDriver(root.snapshot, modelData, root.isAuto)
        readonly property bool blocked: Card.isBlocked(root.snapshot, modelData)
        width: column.width
        spacing: 2
        opacity: (root.snapshot && (root.snapshot.stale || root.snapshot.failed)) || winCard.blocked ? 0.6 : 1.0

        Item {
          width: winCard.width
          height: 20

          Text {
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: winCard.modelData.label
            color: Commons.Color.popups.text
            opacity: winCard.quiet && !winCard.blocked ? 0.65 : 1.0
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            font.bold: !winCard.quiet && !winCard.blocked
          }

          Row {
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(6)

            Text {
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.left + "%"
              color: Pace.color(winCard.modelData.color, Commons.Color)
              font.family: Style.font.family
              font.pixelSize: Style.font.body
              font.bold: true
            }

            PaceGauge {
              size: PaceGauge.Card
              fallbackColor: Commons.Color.popups.text
              visible: winCard.winPace !== null
              anchors.verticalCenter: parent.verticalCenter
              pace: winCard.winPace
              palette: root.palette
            }

            Text {
              visible: text !== ""
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: Pace.label(winCard.modelData.left, winCard.winPace, root.t, winCard.blocked)
              color: Pace.color(winCard.winPace ? winCard.winPace.color : winCard.modelData.color, Commons.Color, Commons.Color.popups.text, root.palette)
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
            text: root.t("hover.resetsIn", "Resets in ")
            color: Commons.Color.popups.text
            opacity: winCard.blocked ? 0.85 : 0.65
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            textFormat: Text.PlainText
            text: winCard.modelData.resetText
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            visible: String(winCard.modelData.resetAtText || "") !== ""
            textFormat: Text.PlainText
            text: " · " + String(winCard.modelData.resetAtText || "")
            color: Commons.Color.popups.text
            opacity: winCard.blocked ? 0.85 : 0.65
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
      visible: root.cardWindows.length === 0 && blockerText.text === ""
      width: column.width
      textFormat: Text.PlainText
      text: Card.statusSummary(root.snapshot, root.t)
      color: Commons.Color.popups.text
      opacity: 0.72
      wrapMode: Text.WordWrap
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    Row {
      id: credits
      readonly property var parts: Card.resetCreditsText(root.snapshot && root.snapshot.resetCredits, root.t)
      visible: parts[0] !== ""
      width: column.width
      spacing: 0

      Text {
        textFormat: Text.PlainText
        text: credits.parts[0]
        color: Commons.Color.popups.text
        opacity: 0.78
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }

      Text {
        visible: credits.parts[2] !== ""
        textFormat: Text.PlainText
        text: credits.parts[1]
        color: Commons.Color.popups.text
        opacity: 0.65
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }

      Text {
        visible: credits.parts[2] !== ""
        textFormat: Text.PlainText
        text: credits.parts[2]
        color: Pace.color(root.snapshot?.resetCredits?.expiryColor, Commons.Color)
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    Repeater {
      model: root.cardExtraLines
      delegate: Text {
        required property string modelData
        readonly property bool exhausted: /— 0% left\b/.test(modelData)
        width: column.width
        textFormat: Text.PlainText
        text: modelData
        color: exhausted ? Commons.Color.urgent : Commons.Color.popups.text
        opacity: (root.snapshot && (root.snapshot.stale || root.snapshot.failed)) ? 0.6 : exhausted ? 1.0 : 0.65
        elide: Text.ElideRight
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    PanelSeparator {
      visible: root.shortcutChord !== ""
    }

    Text {
      visible: root.shortcutChord !== ""
      width: column.width
      textFormat: Text.PlainText
      text: root.shortcutChord
      wrapMode: Text.WordWrap
      color: Commons.Color.popups.text
      opacity: 0.5
      font.family: Style.font.family
      font.pixelSize: Math.max(9, Style.font.caption - 1)
    }
  }
}
