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

  readonly property var card: {
    const s = root.strings
    return Card.present(root.snapshot, {
      isAuto: root.isAuto,
      overview: false,
      age: updated.age,
      t: (key, fallback) => s ? s.t(key) : fallback,
      paceLabel: Pace.label
    })
  }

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
      id: summaryText
      visible: text !== ""
      width: column.width
      textFormat: Text.PlainText
      text: root.card.summaryText
      wrapMode: Text.WordWrap
      color: Commons.Color.popups.text
      opacity: root.card.degraded ? 1.0 : 0.72
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    Repeater {
      model: root.card.windows
      delegate: Column {
        id: winCard
        required property int index
        required property var modelData
        width: column.width
        spacing: 2
        opacity: winCard.modelData.dimmed ? 0.6 : 1.0

        Item {
          width: winCard.width
          height: 20

          Text {
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: winCard.modelData.label
            color: Commons.Color.popups.text
            opacity: winCard.modelData.labelOpacity
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            font.bold: winCard.modelData.labelBold
          }

          Row {
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(6)

            Text {
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.leftText
              color: Pace.color(winCard.modelData.percentColorRole, Commons.Color)
              opacity: winCard.modelData.percentOpacity
              font.family: Style.font.family
              font.pixelSize: Style.font.body
              font.bold: winCard.modelData.percentBold
            }

            PaceGauge {
              size: PaceGauge.Card
              fallbackColor: Commons.Color.popups.text
              visible: winCard.modelData.paceVisible
              opacity: winCard.modelData.paceGaugeOpacity
              anchors.verticalCenter: parent.verticalCenter
              pace: winCard.modelData.pace
              gaugePalette: root.palette
            }

            Text {
              visible: winCard.modelData.paceLabelVisible
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.paceLabel
              color: Pace.color(winCard.modelData.paceColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
              opacity: winCard.modelData.paceLabelOpacity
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
            opacity: winCard.modelData.resetOpacity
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
            visible: winCard.modelData.resetAtText !== ""
            textFormat: Text.PlainText
            text: " · " + winCard.modelData.resetAtText
            color: Commons.Color.popups.text
            opacity: winCard.modelData.resetOpacity
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
        }

        Item {
          visible: winCard.index < root.card.windows.length - 1
          width: winCard.width
          height: 2
        }
      }
    }

    Column {
      id: credits
      visible: root.card.credits.visible
      width: column.width
      spacing: 2
      opacity: root.card.credits.dimmed ? 0.6 : 1.0

      Item {
        width: credits.width
        height: 20

        Text {
          anchors.left: parent.left
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.card.credits.label
          color: Commons.Color.popups.text
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          font.bold: root.card.credits.bold
        }

        Text {
          anchors.right: parent.right
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.card.credits.value
          color: Commons.Color.popups.text
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          font.bold: root.card.credits.bold
        }
      }

      Row {
        visible: root.card.credits.expiry !== ""
        width: credits.width
        spacing: 0

        Text {
          textFormat: Text.PlainText
          text: root.card.credits.expiryPrefix
          color: Commons.Color.popups.text
          opacity: 0.65
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }

        Text {
          textFormat: Text.PlainText
          text: root.card.credits.expiry
          color: Pace.color(root.card.credits.expiryColorRole, Commons.Color)
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }
      }

      Text {
        visible: text !== ""
        width: credits.width
        textFormat: Text.PlainText
        text: root.card.credits.nudge
        color: Pace.color(root.card.credits.nudgeColorRole, Commons.Color)
        wrapMode: Text.WordWrap
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    Repeater {
      model: root.card.extraLines
      delegate: Text {
        required property var modelData
        width: column.width
        textFormat: Text.PlainText
        text: modelData.text
        color: modelData.colorRole === "urgent" ? Commons.Color.urgent : Commons.Color.popups.text
        opacity: modelData.opacity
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
