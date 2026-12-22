import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons as Commons
import "Card.js" as Card

Image {
  id: root
  required property string provider
  property color surface: Commons.Color.popups.background
  property int iconSize: Card.iconSize(provider)
  readonly property string omarchyPath: Quickshell.env("OMARCHY_PATH") || ""
  readonly property string basePath: Card.iconPath(provider, false, omarchyPath)
  readonly property string preferredPath: Card.iconPath(provider, Commons.Util.luminance(surface) >= 0.5, omarchyPath)

  // Image logs a warning for missing files. Older shells may lack either mark.
  FileView {
    id: standard
    path: root.provider === "gemini" ? "" : root.basePath
    printErrors: false
  }
  FileView {
    id: variant
    path: root.preferredPath !== root.basePath ? root.preferredPath : ""
    printErrors: false
  }

  width: iconSize
  height: iconSize
  source: provider === "gemini" ? Qt.resolvedUrl(basePath) : variant.loaded ? variant.path : standard.loaded ? standard.path : ""
  sourceSize.width: iconSize * 2
  sourceSize.height: iconSize * 2
  fillMode: Image.PreserveAspectFit
  smooth: true
  mipmap: true
}
