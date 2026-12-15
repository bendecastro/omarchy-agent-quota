import QtQuick
import Quickshell
import "Usage.js" as Usage
import "Visibility.js" as Visibility
import "Labels.js" as Labels

FloatingWindow {
  id: host
  visible: true
  Item { id: target }
  property int index: 0
  readonly property var cases: ["shortcut", "credits", "stale", "nudge"]
  readonly property string scenario: cases[index]

  function t(key) { return Labels.labels[key] }

  function sample(name) {
    const now = Date.now()
    const after = minutes => new Date(now + minutes * 60000).toISOString()
    const snap = Usage.snapshot("codex", {
      schemaVersion: 1, ready: true, tierLabel: "Plus",
      limitsFetchedAt: now - (name === "stale" ? 90 : 3) * 60000,
      resetCredits: name === "credits" ? {available: 2, nextExpiresAt: after(720)} : null,
      limits: [
        {label: "5-hour", percent: 0.42, resetsAt: after(name === "nudge" ? 35 : 180)},
        {label: "Weekly", percent: 0.35, resetsAt: after(4 * 1440)}
      ]
    }, now)
    snap.pillLayout = Visibility.layout(snap, { autoMode: true, sessionMode: "full", showPace: true, numberMode: "auto", countdownMode: "auto" }, now)
    return snap
  }

  HoverCard {
    id: card
    anchorItem: target
    bar: null
    open: true
    provider: "codex"
    strings: host
    shortcutChord: host.scenario === "shortcut" ? "Super + Shift + Q" : ""
    snapshot: host.sample(host.scenario)
  }

  Timer {
    id: capture
    interval: 300
    running: true
    onTriggered: {
      // PopupCard exposes the content holder’s children, not its painted border.
      const surface = card.contentItem[0].parent.parent
      surface.grabToImage(result => {
        const saved = result.saveToFile(Quickshell.env("HOVER_OUTPUT") + "/" + host.scenario + ".png")
        if (!saved || host.index + 1 === host.cases.length)
          Qt.callLater(Qt.quit)
        else {
          host.index++
          capture.restart()
        }
      })
    }
  }
}
