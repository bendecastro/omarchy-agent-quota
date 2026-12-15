import QtQuick
import qs.Commons
import qs.Commons as Commons
import "Usage.js" as Usage

Text {
  id: root
  required property var strings
  required property var snapshot
  property double now: Date.now()
  onSnapshotChanged: now = Date.now()
  readonly property string age: Usage.updateAge(snapshot?.limitsFetchedAt, now)

  visible: text !== ""
  textFormat: Text.PlainText
  text: !strings || !age ? "" : age === "now" ? strings.t("refresh.justNow") : strings.t("refresh.age").arg(age)
  color: Commons.Color.popups.text
  opacity: 0.65
  font.family: Style.font.family
  font.pixelSize: Style.font.caption

  Timer {
    interval: 10000
    repeat: true
    running: root.parent.visible
    triggeredOnStart: true
    onTriggered: root.now = Date.now()
  }
}
