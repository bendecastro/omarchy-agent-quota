import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

Window {
  default property alias contentItem: contentHolder.children
  property bool open: true
  property bool yielding: false
  property Item focusTarget
  property int padding: Style.spacing.popupPadding
  property int contentWidth: Style.space(350)
  property int contentHeight: Style.space(200)
  property var borderSpec: Border.surfaceSpec("popups", "border", Commons.Color.popups.border, Math.max(1, Style.space(2)))
  function fittedContentWidth(value) { return value }
  function fittedContentHeight(value) { return value }
  width: card.width
  height: card.height
  visible: true
  color: "transparent"

  BorderSurface {
    id: card
    objectName: "panelCard"
    width: contentWidth + padding * 2
    height: contentHeight + padding * 2
    color: Commons.Color.popups.background
    borderSpec: parent.borderSpec
    padding: parent.padding
    radius: Style.cornerRadius

    Item {
      id: contentHolder
      anchors.fill: parent
      anchors.margins: parent.padding
    }
  }
}
