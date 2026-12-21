import QtQuick

// Replace only the layer-shell surface; the actual controls still take focus.
Window {
  // Like KeyboardPanel: children must be visual items.
  default property alias contentItem: contentHolder.children
  Item { id: contentHolder; anchors.fill: parent }
  property bool open: true
  property bool yielding: false
  property Item focusTarget
  property int contentWidth
  property int contentHeight
  function fittedContentWidth(value) { return value }
  function fittedContentHeight(value) { return value }
  width: contentWidth
  height: contentHeight
  visible: true
}
