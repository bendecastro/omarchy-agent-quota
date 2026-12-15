import QtQuick

// Replace only the layer-shell surface; the actual controls still take focus.
Window {
  property bool open: true
  property Item focusTarget
  property int contentWidth
  property int contentHeight
  function fittedContentWidth(value) { return value }
  function fittedContentHeight(value) { return value }
  width: contentWidth
  height: contentHeight
  visible: true
}
