import QtQuick
import QtTest

SettingsPopup {
  id: panel
  activeTab: "settings"
  onToggleSetting: (key, value) => panel[key] = value
  TestEvent { id: events }

  function expect(row, action) {
    const target = cursorTarget
    if (!target || target.cursorRow !== row || (action && target.action !== action))
      throw new Error("expected " + row + " " + (action || "") + ", got " +
                      (target ? target.cursorRow + " " + target.action : "no target"))
  }

  function testRowOrder() {
    const rows = ["header", "codex", "claude", "gemini", "grok", "muse", "showPace",
                  "showResetCredits", "sessionMode", "numberMode", "countdownMode",
                  "iconPosition", "editSettingsFile"]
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

  function testPaceToggle() {
    navigate({ row: "showPace", action: "toggle" })
    expect("showPace", "toggle")
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (showPace) throw new Error("Enter did not toggle Pace bars")
    events.keyClickChar("j", 0, 0)
    expect("showResetCredits", "toggle")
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
    enabledProviders = ["claude", "codex", "gemini"]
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
      focusTarget.forceActiveFocus()
      testRowsMatchDrawnControls()
      testRowOrder()
      testProviderModes()
      testActionColumn()
      testPaceToggle()
      testPointer()
      testReorder()
      testRowsMatchDrawnControls()
      activeTab = "overview"
      expect("header", "overview")
      events.keyClickChar("j", 0, 0)
      expect("header", "overview")
      enabledProviders = []
      events.keyClickChar("h", 0, 0)
      expect("header", "settings")
      console.log("PASS SettingsPopup keyboard navigation")
    } catch (error) {
      console.error(error, error.stack)
    }
    Qt.quit()
  })
}
