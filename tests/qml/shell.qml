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

  function testProviderModes() {
    cursorRow = "codex"
    cursorAction = "on"
    expect("codex", "on")
    events.keyClickChar("l", 0, 0)
    expect("codex", "auto")
    events.keyClickChar("l", 0, 0)
    expect("codex", "off")
  }

  function testActionColumn() {
    cursorRow = "codex"
    cursorAction = "auto"
    expect("codex", "auto")
    events.keyClickChar("j", 0, 0)
    expect("claude", "auto")
  }

  function testPaceToggle() {
    cursorRow = "showPace"
    cursorAction = "toggle"
    expect("showPace", "toggle")
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (showPace) throw new Error("Enter did not toggle Pace bars")
    events.keyClickChar("j", 0, 0)
    expect("showResetCredits", "toggle")
  }

  onActiveChanged: if (active) Qt.callLater(() => {
    try {
      focusTarget.forceActiveFocus()
      testRowOrder()
      testProviderModes()
      testActionColumn()
      testPaceToggle()
      console.log("PASS SettingsPopup keyboard navigation")
    } catch (error) {
      console.error(error, error.stack)
    }
    Qt.quit()
  })
}
