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
  readonly property var cases: ["renewal", "shortcut", "credits", "drain", "drain-offer", "credits-later", "credits-out", "stale", "stale-cooked", "nudge", "hoarding", "mild", "severe", "cooked", "weekly-cooked", "weekly-low", "session-cooked-hoarding", "pinned", "quiet"]
  // Session and weekly percent used and minutes to reset that give each case its reason.
  readonly property var usedAndReset: ({
    nudge: [0.42, 35, 0.35, 5760], hoarding: [0.1, 180, 0.05, 5760], mild: [0.45, 180, 0.35, 5760],
    severe: [0.6, 180, 0.35, 5760], cooked: [1, 180, 0.35, 5760], "weekly-cooked": [0.17, 212, 1, 442],
    "weekly-low": [0.17, 212, 0.95, 720], "session-cooked-hoarding": [1, 180, 0.1, 5760],
    "stale-cooked": [0.17, 212, 1, 442],
    quiet: [0.2, 180, 0.3, 720],
    pinned: [0.6, 180, 0.35, 5760], "credits-out": [0.17, 212, 1, 720]
  })
  readonly property string scenario: cases[index]

  function t(key) { return Labels.labels[key] }

  function sample(name) {
    const now = Date.now()
    const after = minutes => new Date(now + minutes * 60000).toISOString()
    const usage = usedAndReset[name] || [0.42, 180, 0.35, 4 * 1440]
    const provider = name === "renewal" ? "claude" : "codex"
    const snap = Usage.snapshot(provider, {
      usageStatusText: name === "renewal" ? "Limits paused" : "", limitsStale: name === "renewal",
      schemaVersion: 1, ready: true, tierLabel: "Plus",
      limitsFetchedAt: now - (name === "stale" || name === "stale-cooked" ? 90 : 3) * 60000,
      resetCredits: name === "credits" ? {available: 2, nextExpiresAt: after(2 * 1440)}
        : name === "credits-later" ? {available: 3, nextExpiresAt: after(1440 * 20), kinds: [
            {kind: "full", available: 2, nextExpiresAt: after(1440 * 20)},
            {kind: "fable", available: 1, nextExpiresAt: after(1440 * 4)}]}
        : name === "credits-out" ? {available: 1, nextExpiresAt: after(1440 * 20)} : null,
      limits: [
        {label: "5-hour", percent: usage[0], resetsAt: after(usage[1])},
        {label: "Weekly", percent: usage[2], resetsAt: after(usage[3])}
      ].concat(name === "credits-later" ? [{label: "Fable Weekly", title: "Fable Weekly", percent: 0.26, resetsAt: after(usage[3])}] : [])
    }, now)
    const drains = name.startsWith("drain") ? Usage.drainsFromText(JSON.stringify({ codex: {
      state: name === "drain" ? "running" : "offered", until: after(1440), reset: name === "drain" ? after(1020) : null
    } }), now) : {}
    return Visibility.publish(
      provider,
      snap,
      { quietProviders: name === "quiet" ? ["codex"] : [], autoMode: name !== "pinned", sessionMode: "full", numberMode: "auto", countdownMode: "auto" },
      { drains, refreshHistory: { claude: { renewalFailures: 2 } }, agentId: Usage.agentId },
      now
    )
  }

  HoverCard {
    id: card
    anchorItem: target
    bar: null
    open: true
    provider: host.scenario === "renewal" ? "claude" : "codex"
    providerMode: host.scenario === "pinned" ? "on" : host.scenario === "quiet" ? "quiet" : "auto"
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
