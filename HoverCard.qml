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
  property string providerMode: "on"
  property var palette: null

  signal refreshRequested()

  triggerMode: "hover"

  readonly property TextMetrics paceLabelMetrics: TextMetrics {
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
    text: root.t("overview.tokenmaxxing", "Tokenmaxxing")
  }

  readonly property var card: {
    const s = root.strings
    return Card.present(root.snapshot, {
      providerMode: root.providerMode,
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
      providerMode: root.providerMode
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
      model: root.card.rows
      delegate: Column {
        id: winCard
        required property int index
        required property var modelData
        width: column.width
        // A row joined to the next (Weekly above Fable) sits as close to it as to its own reset line.
        height: winCard.modelData.joinNext ? implicitHeight - column.spacing + spacing : implicitHeight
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
              visible: text !== ""
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.leftIcon || ""
              color: Pace.color(winCard.modelData.percentColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
              opacity: winCard.modelData.percentOpacity
              font.family: Style.font.family
              font.pixelSize: Style.font.body + Card.ICON_GROW
            }

            Text {
              visible: text !== ""
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: winCard.modelData.leftText
              color: Pace.color(winCard.modelData.percentColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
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
              width: Math.ceil(root.paceLabelMetrics.advanceWidth)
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
            text: winCard.modelData.resetPrefix
            color: Commons.Color.popups.text
            opacity: winCard.modelData.resetOpacity
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            textFormat: Text.PlainText
            text: winCard.modelData.resetText
            color: Pace.color(winCard.modelData.resetColorRole, Commons.Color)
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
          visible: !winCard.modelData.joinNext && winCard.index < root.card.rows.length - 1
          width: winCard.width
          height: 2
        }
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
