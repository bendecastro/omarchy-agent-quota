pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons
import qs.Commons as Commons

Item {
  id: root
  required property string provider
  required property var snapshot
  required property string providerMode
  required property bool overview
  required property var translate

  implicitHeight: 22

  Row {
    id: identity
    anchors.left: parent.left
    anchors.verticalCenter: parent.verticalCenter
    spacing: Style.space(6)

    Item {
      anchors.verticalCenter: parent.verticalCenter
      width: 17
      height: 17

      ProviderIcon {
        provider: root.provider
        anchors.centerIn: parent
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
      visible: root.providerMode === "auto" || root.providerMode === "quiet"
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      readonly property bool hidden: root.snapshot && root.snapshot.shownOnBar === false
      text: root.providerMode === "quiet"
        ? (hidden ? root.translate("overview.quietHidden", "Quiet · hidden") : root.translate("mode.quiet", "Quiet"))
        : (hidden ? root.translate("overview.autoHidden", "Auto · hidden") : root.translate("overview.auto", "Auto"))
      color: Commons.Color.popups.text
      opacity: 0.55
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }
  }

  Text {
    id: stale
    visible: root.snapshot !== null && (root.snapshot.stale === true || root.snapshot.failed === true)
      && (!root.snapshot.paused || root.snapshot.renewal === "failed")
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
    textFormat: Text.PlainText
    text: root.snapshot && root.snapshot.stale === true
      ? root.translate("overview.stale", "Stale")
      : root.translate("overview.failed", "Failed")
    color: Commons.Color.urgent
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
  }
}
