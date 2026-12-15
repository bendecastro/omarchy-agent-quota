pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons
import qs.Commons as Commons
import "Card.js" as Card

Item {
  id: root
  required property string provider
  required property var snapshot
  required property bool isAuto
  required property bool overview
  required property var translate

  implicitHeight: Math.max(22, detail.implicitHeight)

  Row {
    id: identity
    anchors.left: parent.left
    anchors.verticalCenter: parent.verticalCenter
    spacing: Style.space(6)

    Item {
      anchors.verticalCenter: parent.verticalCenter
      width: 17
      height: 17

      Image {
        readonly property int iconSize: Card.iconSize(root.provider)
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
      text: root.provider ? root.translate("provider." + root.provider, root.provider) : ""
      color: Commons.Color.popups.text
      font.family: Style.font.family
      font.pixelSize: root.overview ? Style.font.body : Style.font.subtitle
      font.bold: true
    }

    Text {
      visible: root.isAuto
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: root.snapshot && root.snapshot.shownOnBar === false
        ? root.translate("overview.autoHidden", "Auto · hidden")
        : root.translate("overview.auto", "Auto")
      color: Commons.Color.popups.text
      opacity: 0.55
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }
  }

  Text {
    id: stale
    visible: root.snapshot !== null && root.snapshot.stale === true
    anchors.left: root.overview ? undefined : identity.right
    anchors.leftMargin: Style.space(6)
    anchors.right: root.overview ? parent.right : undefined
    anchors.verticalCenter: parent.verticalCenter
    textFormat: Text.PlainText
    text: root.translate("overview.stale", "Stale")
    color: Commons.Color.urgent
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
  }

  Text {
    id: detail
    anchors.right: root.overview && stale.visible ? stale.left : parent.right
    anchors.rightMargin: root.overview && stale.visible ? Style.space(6) : 0
    anchors.verticalCenter: parent.verticalCenter
    width: root.overview ? Math.max(0, parent.width - identity.width - Style.space(6)
      - (stale.visible ? stale.width + Style.space(6) : 0)) : implicitWidth
    horizontalAlignment: Text.AlignRight
    wrapMode: root.overview ? Text.WordWrap : Text.NoWrap
    textFormat: Text.PlainText
    text: root.overview ? Card.resetCreditsText(root.snapshot && root.snapshot.resetCredits, root.translate).join("")
      : (root.snapshot && root.snapshot.plan ? root.snapshot.plan : "")
    color: Commons.Color.popups.text
    opacity: root.overview ? 0.78 : 0.65
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
  }
}
