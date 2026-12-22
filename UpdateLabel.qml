import QtQuick
import qs.Commons
import qs.Commons as Commons
import "Usage.js" as Usage
import "Card.js" as Card

Text {
  id: root
  required property var strings
  required property var snapshot
  required property var feedback
  required property string provider
  property double now: Date.now()
  onSnapshotChanged: now = Date.now()
  readonly property var line: {
    const s = root.strings
    return Card.updateLine(root.snapshot, root.feedback, root.provider, {
      now: root.now,
      t: (key, fallback) => s ? s.t(key) : fallback,
      agentId: Usage.agentId,
      updateAge: Usage.updateAge,
      hasStrings: !!s
    })
  }
  readonly property string age: line.age

  visible: line.visible
  textFormat: Text.PlainText
  text: line.text
  color: line.colorRole === "urgent" ? Commons.Color.urgent
    : line.colorRole === "accent" ? Commons.Color.accent
    : Commons.Color.popups.text
  opacity: line.opacity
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
