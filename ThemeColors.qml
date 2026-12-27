import QtQuick
import Quickshell.Io
import qs.Commons as Commons
import "Pace.js" as Pace

QtObject {
  id: root

  property string colorsPath: Commons.Color.currentThemePath + "/colors.toml"
  property var palette: ({ green: "", magenta: "", orange: "" })

  readonly property string themeKey: [
    Commons.Color.background,
    Commons.Color.foreground,
    Commons.Color.accent,
    Commons.Color.urgent,
    Commons.Color.warning
  ].join("|")

  onThemeKeyChanged: Qt.callLater(root.reloadPalette)

  function reloadPalette() {
    if (colorsFile) colorsFile.reload()
  }

  readonly property FileView colorsFile: FileView {
    path: root.colorsPath
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.palette = Pace.parsePalette(text())
    onLoadFailed: root.palette = ({ green: "", magenta: "", orange: "" })
  }
}
