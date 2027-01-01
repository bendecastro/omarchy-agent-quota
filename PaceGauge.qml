pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons as Commons
import "Pace.js" as Pace

Column {
  id: gauge
  property color surface: Commons.Color.popups.background
  property var pace: null
  property var gaugePalette: null
  required property color fallbackColor
  enum Size { Pill, Card }
  property int size: PaceGauge.Pill
  readonly property bool card: size === PaceGauge.Card
  width: card ? 10 : 11
  spacing: card ? 1 : 2

  Repeater {
    model: 5
    delegate: Rectangle {
      required property int index
      readonly property int step: gauge.pace ? gauge.pace.balanceStep : 0
      readonly property bool filled: gauge.pace !== null && (
        step > 0 ? (index <= 2 && index >= 2 - step)
        : step < 0 ? (index >= 2 && index <= 2 - step)
        : (index === 2)
      )
      anchors.horizontalCenter: parent ? parent.horizontalCenter : undefined
      width: filled ? (gauge.card ? 6 : 7) + Math.abs(index - 2) * 2 : (gauge.card ? 3 : 4)
      height: gauge.card ? 1.5 : 2
      radius: 1
      color: filled ? Pace.color(gauge.pace.color, Commons.Color, gauge.fallbackColor, gauge.gaugePalette, gauge.surface) : gauge.fallbackColor
      opacity: filled ? 1 : 0.22
    }
  }
}
