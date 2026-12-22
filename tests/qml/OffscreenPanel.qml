import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Replace only the layer-shell surface; the actual controls still take focus.
Window {
  id: win
  // Like KeyboardPanel: children must be visual items.
  default property alias contentItem: contentHolder.children
  property bool framed: false
  property bool open: true
  property bool yielding: false
  property Item focusTarget
  // Assigned by BarWidget.
  property Item anchorItem
  property QtObject bar
  property var owner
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
    width: win.contentWidth + (win.framed ? win.padding * 2 : 0)
    height: win.contentHeight + (win.framed ? win.padding * 2 : 0)
    color: win.framed ? Commons.Color.popups.background : "transparent"
    borderSpec: win.framed ? win.borderSpec : Border.none()
    padding: win.framed ? win.padding : 0
    radius: win.framed ? Style.cornerRadius : 0

    Item {
      id: contentHolder
      anchors.fill: parent
      anchors.margins: card.padding
    }
  }
}
