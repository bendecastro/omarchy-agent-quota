function triggerPress(item, button) {
  item.hoverChanged(item.provider, item, false)
  if (button === Qt.RightButton) item.settingsRequested()
  else if (button === Qt.MiddleButton) item.refreshRequested()
  else if (button === Qt.LeftButton) item.overviewRequested()
}

function openPopup(widget, tab) {
  widget.closeHoverCard()
  if (widget.popupOpen && widget.popupTab === tab) {
    widget.popupOpen = false
  } else {
    widget.popupTab = tab
    widget.popupOpen = true
  }
}
