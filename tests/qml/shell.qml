import "Settings.js" as Settings
import QtQuick
import QtTest
import Quickshell

SettingsPopup {
  id: panel
  open: false
  activeTab: "settings"
  preferences: Settings.read({ providers: ["codex", "claude", "gemini"] })
  palette: themeColors.palette
  readonly property ThemeColors themeColors: ThemeColors {}
  onChange: (key, value) => preferences = Settings.apply(preferences, { key, value }).next
  property string refreshedProvider: ""
  onRefreshProvider: provider => refreshedProvider = provider
  property string switchedTab: ""
  onSetActiveTab: tab => switchedTab = tab
  readonly property TestEvent events: TestEvent {}
  readonly property Timer overviewClickTimer: Timer {
    interval: 30
    repeat: false
    onTriggered: {
      try {
        function findOverviewCard(item) {
          if (!item) return null
          if (item.snap !== undefined && typeof item.modelData === "string" && item.width > 0 && item.height > 0) return item
          const kids = item.children || item
          for (let i = 0; i < (kids && kids.length ? kids.length : 0); i++) {
            const found = findOverviewCard(kids[i])
            if (found) return found
          }
          return null
        }
        const card = findOverviewCard(panel.contentItem)
        if (!card) throw new Error("missing Overview card")
        events.mouseClick(card, card.width / 2, card.height / 2, Qt.MiddleButton, 0, 0)
        if (refreshedProvider !== card.modelData) throw new Error("middle-click did not refresh " + card.modelData + ": " + refreshedProvider)
        if (themeColors.palette.green !== Quickshell.env("EXPECTED_GREEN")) throw new Error("wrong theme green: " + themeColors.palette.green)
        if (themeColors.palette.magenta !== Quickshell.env("EXPECTED_MAGENTA")) throw new Error("wrong theme magenta: " + themeColors.palette.magenta)
        // Overview empty state
        preferences = Settings.read({ providers: [] })
        testRowsMatchDrawnControls()
        events.keyClickChar("j", 0, 0)
        expect("emptySettings", "settings")
        switchedTab = ""
        events.keyClick(Qt.Key_Enter, 0, 0)
        if (switchedTab !== "settings") throw new Error("emptySettings Enter did not open settings: " + switchedTab)
        events.keyClickChar("k", 0, 0)
        expect("header", "settings")
        console.log("PASS SettingsPopup keyboard navigation")
      } catch (error) {
        console.error(error, error.stack)
      }
      Qt.quit()
    }
  }

  readonly property UpdateLabel freshUpdate: UpdateLabel {
    parent: panel.focusTarget
    visible: false
    strings: QtObject { function t(key) { return key === "refresh.age" ? "Updated %1 ago" : key } }
    provider: "codex"
    feedback: ({})
    snapshot: ({ failed: false, stale: false, limitsFetchedAt: Date.now() - 180000 })
  }

  readonly property UpdateLabel oldUpdate: UpdateLabel {
    parent: panel.focusTarget
    visible: false
    strings: QtObject { function t(key) { return key === "refresh.age" ? "Updated %1 ago" : key } }
    provider: "codex"
    feedback: ({})
    snapshot: ({ failed: false, stale: false, limitsFetchedAt: Date.now() - 16 * 60000 })
  }

  readonly property UpdateLabel staleWithWindowsUpdate: UpdateLabel {
    parent: panel.focusTarget
    visible: false
    strings: QtObject { function t(key) { return key === "refresh.age" ? "Updated %1 ago" : key } }
    provider: "codex"
    feedback: ({})
    snapshot: ({ stale: true, windows: [{}], limitsFetchedAt: Date.now() - 90 * 60000 })
  }

  readonly property UpdateLabel failedUpdate: UpdateLabel {
    parent: panel.focusTarget
    visible: false
    strings: QtObject { function t(key) { return key === "refresh.age" ? "Updated %1 ago" : key } }
    provider: "codex"
    feedback: ({ codex: "failed" })
    snapshot: ({ failed: true, limitsFetchedAt: Date.now() - 180000 })
  }

  readonly property var history: ({})
  readonly property RecordsReader reader: RecordsReader {
    usageDir: ""
    model: 0
    paceHistory: panel.history
  }

  readonly property ProviderItem pill: ProviderItem {
    parent: panel.focusTarget
    usage: ({ setup: false, error: false, stale: false, idle: false, shownOnBar: true,
      windows: [{}], resetCredits: null, sessionPace: null, weeklyPace: null,
      pillLayout: { sessions: [], weekly: [], showSessionPace: false, showWeeklyPace: false,
        question: false, compact: false, hasLeftSection: true, hasRightSection: false } })
  }

  function testSessionSeparators() {
    function visibleText(item) {
      if (!item.visible) return []
      if (typeof item.text === "string") return [item.text]
      return [].concat(...Array.from(item.children, visibleText))
    }
    const hidden = { window: { left: 70, resetText: "" }, showNumber: false, showCountdown: false }
    const number = { window: { left: 10, resetText: "" }, showNumber: true, showCountdown: false }
    const countdown = { window: { resetText: "15m" }, showNumber: false, showCountdown: true }
    for (const iconPosition of ["left", "center"]) {
      pill.preferences = Settings.read({ iconPosition })
      for (const [sessions, expected] of [
          [[hidden, number], "10%"],
          [[hidden, number, hidden, countdown], "10%/(15m)"],
          [[hidden, countdown], "(15m)"]]) {
        pill.usage = Object.assign({}, pill.usage, { pillLayout: Object.assign({}, pill.usage.pillLayout, { sessions }) })
        const actual = visibleText(pill).join("")
        if (actual !== expected) throw new Error(iconPosition + ": expected " + expected + ", got " + actual)
      }
    }
  }

  function testSharedHistory() {
    const now = Date.now()
    const limits = [{ label: "Weekly", percent: .5, resetsAt: new Date(now + 3600000).toISOString() }]
    for (const limitsFetchedAt of [now - 60000, now])
      reader.readUsage("codex", JSON.stringify({ schemaVersion: 1, ready: true, limits, limitsFetchedAt }))
    if (Object.values(history)[0]?.entries.length !== 2) throw new Error("lost shared pace history")
  }

  function expect(row, action) {
    const target = cursorTarget
    if (!target || target.cursorRow !== row || (action && target.action !== action))
      throw new Error("expected " + row + " " + (action || "") + ", got " +
                      (target ? target.cursorRow + " " + target.action : "no target"))
  }

  function testRowOrder() {
    const rows = ["header", "codex", "claude", "gemini", "grok", "muse", "sessionMode",
                  "detailMode", "shortcut", "editSettingsFile"]
    expect(rows[0])
    for (let i = 1; i < rows.length; i++) {
      events.keyClickChar("j", 0, 0)
      expect(rows[i])
    }
    for (let i = rows.length - 2; i >= 0; i--) {
      events.keyClickChar("k", 0, 0)
      expect(rows[i])
    }
    if (cursorRows.length !== rows.length) throw new Error("unexpected row count: " + cursorRows.length)
  }

  function drawnTargets() {
    const shown = button => {
      for (let item = button; item; item = item.parent) if (!item.visible) return false
      return true
    }
    return cursorButtons
      .filter(button => button && shown(button) && (button.enabled || button.action === "up" || button.action === "down"))
      .map(button => button.cursorRow + "/" + button.action)
      .sort()
  }

  function testRowsMatchDrawnControls() {
    const model = [].concat(...cursorRows).map(item => item.row + "/" + item.action).sort()
    const drawn = drawnTargets()
    if (JSON.stringify(model) !== JSON.stringify(drawn))
      throw new Error("cursor rows differ from drawn controls\nmodel: " + model + "\ndrawn: " + drawn)
  }

  function testShortcut() {
    shortcutRecords = "unknown format"
    testRowsMatchDrawnControls()
    if (drawnTargets().some(target => target.startsWith("shortcut/"))) throw new Error("unexpected shortcut")
    shortcutRecords = "SUPER CTRL + Q  → Quota\texec\tomarchy-shell shell toggle bc.agent-quota"
    testRowsMatchDrawnControls()
    navigate({ row: "shortcut", action: "edit" })
    expect("shortcut", "edit")
    if (cursorTarget.text !== "SUPER + CTRL + Q") throw new Error("missing bound chord")
    shortcutRecords = "SUPER + A  → Other\texec\tother"
    testRowsMatchDrawnControls()
    expect("shortcut", "setup")
    if (cursorTarget.text !== "Set up…") throw new Error("missing setup action")
    resetCursor()
  }

  function testProviderModes() {
    navigate({ row: "codex", action: "on" })
    expect("codex", "on")
    events.keyClickChar("l", 0, 0)
    expect("codex", "auto")
    events.keyClickChar("l", 0, 0)
    expect("codex", "off")
  }

  function testActionColumn() {
    navigate({ row: "codex", action: "auto" })
    expect("codex", "auto")
    events.keyClickChar("j", 0, 0)
    expect("claude", "auto")
  }

  function testDetailMode() {
    navigate({ row: "detailMode", action: "off" })
    expect("detailMode", "off")
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (preferences.numberMode !== "off" || preferences.countdownMode !== "off")
      throw new Error("Enter did not set detailMode off: " + preferences.numberMode + "/" + preferences.countdownMode)
    navigate({ row: "detailMode", action: "auto" })
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (preferences.numberMode !== "auto" || preferences.countdownMode !== "auto")
      throw new Error("Enter did not set detailMode auto: " + preferences.numberMode + "/" + preferences.countdownMode)
  }

  function testPointer() {
    navigate({ row: "codex", action: "auto" })
    const autoButton = cursorTarget
    resetCursor()
    autoButton.hovered(true)
    expect("codex", "auto")
    autoButton.hovered(false)
    expect("codex", "auto")
    resetCursor()
    autoButton.clicked()
    expect("codex", "auto")
  }

  function testReorder() {
    navigate({ row: "claude", action: "up" })
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (preferences.providers[0] !== "claude") throw new Error("Enter did not move Claude up")
    expect("claude", "up")
    if (cursorTarget.enabled) throw new Error("first provider can still move up")
    let activated = false
    cursorTarget.clicked.connect(() => activated = true)
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (activated) throw new Error("disabled arrow activated")
    events.keyClickChar("j", 0, 0)
    expect("codex", "up")
  }

  onActiveChanged: if (active) Qt.callLater(() => {
    try {
      if (freshUpdate.text !== "") throw new Error("fresh reading should stay quiet, got: " + freshUpdate.text)
      if (oldUpdate.text !== "Updated 16m ago") throw new Error("missing old age: " + oldUpdate.text)
      if (staleWithWindowsUpdate.text !== "") throw new Error("stale card with windows should omit duplicate age, got: " + staleWithWindowsUpdate.text)
      if (failedUpdate.text !== "Updated 3m ago") throw new Error("missing age: " + failedUpdate.text)
      testSharedHistory()
      testSessionSeparators()
      focusTarget.forceActiveFocus()
      testRowsMatchDrawnControls()
      testShortcut()
      testRowOrder()
      testProviderModes()
      testActionColumn()
      testDetailMode()
      testPointer()
      testReorder()
      testRowsMatchDrawnControls()
      activeTab = "overview"
      expect("header", "settings")
      testRowsMatchDrawnControls()
      events.keyClickChar("j", 0, 0)
      expect(preferences.providers[0], "refresh")
      refreshedProvider = ""
      events.keyClick(Qt.Key_Enter, 0, 0)
      if (refreshedProvider !== preferences.providers[0])
        throw new Error("Enter did not refresh " + preferences.providers[0] + ": " + refreshedProvider)
      refreshedProvider = ""
      overviewClickTimer.start()
      return
    } catch (error) {
      console.error(error, error.stack)
    }
    Qt.quit()
  })
}
