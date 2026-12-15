import QtQuick
import qs.Commons
import qs.Commons as Commons
import "Usage.js" as Usage

Text {
  id: root
  required property var strings
  required property var snapshot
  required property var feedback
  required property string provider
  readonly property string status: feedback[Usage.agentId(provider)] || ""
  property double now: Date.now()
  onSnapshotChanged: now = Date.now()
  readonly property string age: Usage.updateAge(snapshot?.limitsFetchedAt, now)

  visible: text !== ""
  textFormat: Text.PlainText
  text: {
    if (!strings) return ""
    if (status === "running") return strings.t("refresh.running")
    if (status === "busy") return strings.t("refresh.busy")
    if (status === "failed" && !snapshot?.failed) return strings.t("refresh.failed")
    if (status === "skipped" || age === "now") return strings.t("refresh.justNow")
    return age ? strings.t("refresh.age").arg(age) : ""
  }
  color: status === "failed" ? Commons.Color.urgent : status ? Commons.Color.accent : Commons.Color.popups.text
  opacity: status ? 1 : 0.65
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
