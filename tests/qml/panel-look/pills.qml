import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Visibility.js" as Visibility

Window {
  id: win
  visible: true
  width: sheet.implicitWidth
  height: sheet.implicitHeight
  color: Commons.Color.popups.background

  readonly property ThemeColors themeColors: ThemeColors {}

  function makeSnap(provider, opts) {
    const now = Date.now()
    const after = minutes => new Date(now + minutes * 60000).toISOString()
    const snap = Usage.snapshot(provider, {
      schemaVersion: 1,
      ready: true,
      tierLabel: opts.plan || "Plus",
      limitsFetchedAt: now - (opts.ageMinutes !== undefined ? opts.ageMinutes : 3) * 60000,
      resetCredits: opts.creditsExpiryMinutes ? { available: 2, nextExpiresAt: after(opts.creditsExpiryMinutes) } : null,
      limits: [
        { label: "5-hour", percent: opts.sessionUsed, resetsAt: after(opts.sessionMinutes) },
        { label: "Weekly", percent: opts.weeklyUsed, resetsAt: after(opts.weeklyMinutes) }
      ]
    }, now)
    const prefs = Settings.read({
      providers: [provider],
      autoProviders: opts.autoMode ? [provider] : [],
      sessionMode: opts.sessionMode || "full",
      numberMode: opts.numberMode || "auto",
      countdownMode: opts.countdownMode || "auto"
    })
    if (opts.quiet) prefs.quietProviders = [provider]
    const refreshHistory = {}
    if (opts.failed) {
      refreshHistory[Usage.agentId(provider)] = { failed: true, fetchedAt: snap.limitsFetchedAt, failures: 2 }
    }
    const drains = opts.drain ? { [provider]: { state: opts.drain, until: now + 60000 } } : {}
    const published = Visibility.publish(
      provider,
      snap,
      prefs,
      { drains, refreshHistory, agentId: Usage.agentId, memory: { lastDrop: { [provider]: snap.limitsFetchedAt } } },
      now
    )
    published.prefs = prefs
    return published
  }

  readonly property var rows: [
    { name: "Quiet red (Codex)", provider: "codex", snap: makeSnap("codex", { quiet: true, sessionUsed: 0.9, sessionMinutes: 180, weeklyUsed: 0.4, weeklyMinutes: 5760 }) },
    { name: "Quiet purple (Gemini)", provider: "gemini", snap: makeSnap("gemini", { quiet: true, sessionUsed: 0.2, sessionMinutes: 180, weeklyUsed: 0.3, weeklyMinutes: 720 }) },
    { name: "Weekly Cooked (Claude Auto)", provider: "claude", snap: makeSnap("claude", { autoMode: true, sessionUsed: 0.17, sessionMinutes: 212, weeklyUsed: 1.0, weeklyMinutes: 442 }) },
    { name: "Weekly 5% + 5h On pace (Claude Auto)", provider: "claude", snap: makeSnap("claude", { autoMode: true, sessionUsed: 0.30, sessionMinutes: 210, weeklyUsed: 0.95, weeklyMinutes: 720 }) },
    { name: "5h Cooked + Weekly Hoarding (Codex Auto)", provider: "codex", snap: makeSnap("codex", { autoMode: true, sessionUsed: 1.0, sessionMinutes: 180, weeklyUsed: 0.10, weeklyMinutes: 5760 }) },
    { name: "5h last-hour nudge (Gemini Auto)", provider: "gemini", snap: makeSnap("gemini", { autoMode: true, sessionUsed: 0.42, sessionMinutes: 35, weeklyUsed: 0.35, weeklyMinutes: 5760 }) },
    { name: "Pinned healthy Full + On (Claude On)", provider: "claude", snap: makeSnap("claude", { autoMode: false, sessionUsed: 0.30, sessionMinutes: 210, weeklyUsed: 0.40, weeklyMinutes: 5760, numberMode: "on", countdownMode: "on" }) },
    { name: "Banked resets, 5d7h left (Codex On)", provider: "codex", snap: makeSnap("codex", { autoMode: false, creditsExpiryMinutes: 7627, sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.40, weeklyMinutes: 5760 }) },
    { name: "Banked resets, 2d4h left (Codex On)", provider: "codex", snap: makeSnap("codex", { autoMode: false, creditsExpiryMinutes: 3127, sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.40, weeklyMinutes: 5760 }) },
    { name: "Banked resets, 23h40 left (Codex On)", provider: "codex", snap: makeSnap("codex", { autoMode: false, creditsExpiryMinutes: 1420.5, sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.40, weeklyMinutes: 5760 }) },
    { name: "Banked resets, 12m left (Codex On)", provider: "codex", snap: makeSnap("codex", { autoMode: false, creditsExpiryMinutes: 12.5, sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.40, weeklyMinutes: 5760 }) },
    { name: "Drain (Codex Auto)", provider: "codex", snap: makeSnap("codex", { autoMode: true, drain: "running", sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.40, weeklyMinutes: 5760 }) },
    { name: "Drain offer (Gemini Auto)", provider: "gemini", snap: makeSnap("gemini", { autoMode: true, drain: "offered", ageMinutes: 90, sessionUsed: 0.42, sessionMinutes: 180, weeklyUsed: 0.35, weeklyMinutes: 5760 }) },
    { name: "Old reading (Codex On)", provider: "codex", snap: makeSnap("codex", { ageMinutes: 90, sessionUsed: 0.4, sessionMinutes: 180, weeklyUsed: 0.3, weeklyMinutes: 5760 }) },
    { name: "Pinned failed (Codex On)", provider: "codex", snap: makeSnap("codex", { autoMode: false, failed: true, sessionUsed: 0.40, sessionMinutes: 180, weeklyUsed: 0.30, weeklyMinutes: 5760 }) },
    { name: "Pinned reauth (Grok On)", provider: "grok", snap: (() => {
      const now = Date.now()
      const snap = Usage.snapshot("grok", {
        schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [],
        usageStatusText: "Sign-in expired",
        authHelpText: "Grok's saved sign-in expired. Start Grok to refresh it."
      }, now)
      const prefs = Settings.read({ providers: ["grok"], autoProviders: [] })
      const published = Visibility.publish(
        "grok",
        snap,
        prefs,
        { refreshHistory: {}, agentId: Usage.agentId },
        now
      )
      published.prefs = prefs
      return published
    })() },
    { name: "Auto stale (Gemini Auto)", provider: "gemini", snap: makeSnap("gemini", { autoMode: true, ageMinutes: 90, sessionUsed: 0.42, sessionMinutes: 180, weeklyUsed: 0.35, weeklyMinutes: 5760 }) }
  ]

  Rectangle {
    id: sheet
    color: Commons.Color.popups.background
    implicitWidth: col.implicitWidth + Style.space(24)
    implicitHeight: col.implicitHeight + Style.space(24)

    Column {
      id: col
      x: Style.space(12)
      y: Style.space(12)
      spacing: Style.space(8)

      Repeater {
        model: win.rows
        delegate: Row {
          id: row
          required property var modelData
          spacing: Style.space(12)

          Text {
            width: Style.space(260)
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: row.modelData.name
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          ProviderItem {
            anchors.verticalCenter: parent.verticalCenter
            bar: null
            provider: row.modelData.provider
            usage: row.modelData.snap
            preferences: row.modelData.snap.prefs
            gaugePalette: win.themeColors.palette
          }
        }
      }
    }
  }

  Timer {
    interval: 260
    running: true
    onTriggered: {
      sheet.grabToImage(result => {
        result.saveToFile(Quickshell.env("PANEL_OUTPUT") + "/pills.png")
        Qt.callLater(Qt.quit)
      })
    }
  }
}
