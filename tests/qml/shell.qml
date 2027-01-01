import "Settings.js" as Settings
import "SignIn.js" as SignIn
import "Pace.js" as Pace
import QtQuick
import QtTest
import Quickshell
import Quickshell.Io
import qs.Commons as Commons

SettingsPopup {
  id: panel
  open: false
  activeTab: "settings"
  preferences: Settings.read({ providers: ["codex", "claude", "gemini"] })
  palette: themeColors.palette
  readonly property ThemeColors themeColors: ThemeColors {}
  onChange: (key, value) => preferences = Settings.parse(Settings.change(Settings.format(preferences), key, value)).preferences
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
        revealCursor(panel, "settings")
        events.keyClickChar("j", 0, 0)
        expect("emptySettings", "settings")
        switchedTab = ""
        events.keyClick(Qt.Key_Enter, 0, 0)
        if (switchedTab !== "settings") throw new Error("emptySettings Enter did not open settings: " + switchedTab)
        events.keyClickChar("k", 0, 0)
        expect("header", "settings")
        firstSwitchTimer.start()
        return
      } catch (error) {
        console.error(error, error.stack)
      }
      Qt.quit()
    }
  }

  // A popup that starts on Overview, so the Settings tab is first shown by a switch.
  // Created once the other checks are done, without a parent: it takes the keys from this window.
  component OverviewFirst: SettingsPopup {
    property var frameHeights: ({ overview: [], settings: [] })
    readonly property TestEvent events: TestEvent {}
    open: false
    activeTab: "overview"
    preferences: Settings.read({ providers: ["codex", "claude", "gemini"] })
    shortcutRecords: "SUPER + A  → Other\texec\tother"
    onSetActiveTab: tab => activeTab = tab
    onFrameSwapped: frameHeights[activeTab].push(contentHeight)
  }
  readonly property Component overviewFirst: OverviewFirst {}
  property OverviewFirst fresh: null
  readonly property Timer firstSwitchTimer: Timer {
    interval: 10
    repeat: false // sending a key runs due timers, which would start the next step inside this one
    property var switches: [popup => popup.events.keyClick(Qt.Key_Tab, 0, 0), popup => popup.events.keyClick(Qt.Key_Enter, 0, 0), clickSettings]
    onTriggered: {
      try {
        if (!fresh) {
          fresh = overviewFirst.createObject(null)
          testSignInWithoutSettings(fresh) // before any frame, so the header is laid out again before a click
        }
        fresh.update()
        if (!fresh.active || fresh.frameHeights[fresh.activeTab].length < 3) return restart()
        if (fresh.activeTab === "overview") {
          testFirstSwitch(fresh, switches[0])
          return restart()
        }
        testSwitchingBack(fresh)
        fresh.destroy()
        fresh = null
        switches.shift()
        if (switches.length) return restart()
        testFileChangeAfterFailedReload()
        return
      } catch (error) {
        console.error(error, error.stack)
      }
      Qt.quit()
    }
  }

  function clickSettings(popup) {
    const gear = popup.cursorButtons.find(button => button.cursorRow === "header" && button.action === "settings")
    popup.events.mouseClick(gear, gear.width / 2, gear.height / 2, Qt.LeftButton, 0, 0)
  }

  function testSignInWithoutSettings(popup) {
    popup.signIn = Object.assign(SignIn.initial(), { provider: "claude", stage: "error", error: "Failed" })
    testRowsMatchDrawnControls(popup)
    if (popup.cursorTarget) throw new Error("highlighted on sign-in open")
    popup.navigate({ dx: 0, dy: 1 })
    expect("header", "cancel", popup)
    popup.navigate({ dx: 0, dy: 1 })
    expect("signin:retry", "retry", popup)
    popup.signIn = SignIn.initial()
  }

  function testFirstSwitch(popup, switchToSettings) {
    testOverviewBuildsNoSettings(popup)
    popup.focusTarget.forceActiveFocus()
    expect("header", "settings", popup)
    testRowsMatchDrawnControls(popup)
    switchToSettings(popup)

    if (popup.activeTab !== "settings") throw new Error("did not switch to Settings")
    expect("header", "overview", popup)
    testRowsMatchDrawnControls(popup)
    testRowOrder(popup)
  }

  function testSwitchingBack(popup) {
    // One height in every Settings frame, the first included: none shows the tab half built.
    if (new Set(popup.frameHeights.settings).size !== 1) throw new Error("popup height jumped: " + popup.frameHeights.settings)
    const built = popup.cursorButtons
    for (const tab of ["overview", "settings"]) {
      popup.events.keyClick(Qt.Key_Tab, 0, 0)
      if (popup.activeTab !== tab) throw new Error("Tab key did not switch to " + tab)
      testRowsMatchDrawnControls(popup)
    }
    if (popup.cursorButtons !== built) throw new Error("switching back built controls again")
    testRowOrder(popup)
  }

  function testOverviewBuildsNoSettings(popup) {
    const name = button => button.cursorRow + "/" + button.action
    const overviewOrSignIn = /^header\/|\/refresh$|:setup\/|^emptySettings\/|^signin:/
    const early = popup.cursorButtons.map(name).filter(target => !overviewOrSignIn.test(target))
    if (early.length) throw new Error("Overview built Settings controls: " + early)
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

  readonly property var fileHistory: ({})
  property int publications: 0
  readonly property RecordsReader fileReader: RecordsReader {
    onSnapshotsChanged: {
      panel.publications++
      if (snapshots.codex?.limitsFetchedAt !== 5678) return
      if (!threeBars) threeBars = threeBarsComponent.createObject(panel)
    }
    usageDir: Quickshell.env("USAGE_DIR")
    paceHistory: panel.fileHistory
  }
  property ThreeBars threeBars: null
  readonly property Component threeBarsComponent: ThreeBars {
    onPassed: {
      console.log("PASS SettingsPopup keyboard navigation and shared readings")
      Qt.quit()
    }
  }
  readonly property FileView codexRecord: FileView { path: Quickshell.env("USAGE_DIR") + "codex.json" }

  readonly property ProviderItem pill: ProviderItem {
    parent: panel.focusTarget
    usage: ({ setup: false, error: false, stale: false, idle: false, shownOnBar: true,
      windows: [{}], resetCredits: null, sessionPace: null, weeklyPace: null,
      pillLayout: { sessions: [], weekly: [], showSessionPace: false, showWeeklyPace: false,
        question: false } })
  }

  readonly property ProviderHeader pausedHeader: ProviderHeader {
    provider: "claude"; providerMode: "on"; overview: true
    snapshot: null; translate: (key, fallback) => fallback
  }
  function testSessionSeparators() {
    function visibleText(item) {
      if (!item.visible) return []
      if (typeof item.text === "string") return [item.text]
      return [].concat(...Array.from(item.children, visibleText))
    }
    for (const renewal of ["", "due", "failed"]) {
      pausedHeader.snapshot = { paused: true, stale: true, renewal }
      if (visibleText(pausedHeader).includes("Stale") !== (renewal === "failed")) throw new Error("wrong paused tag: " + renewal)
    }
    const hidden = { window: { left: 70, resetText: "" }, showNumber: false, showCountdown: false }
    const number = { window: { left: 10, resetText: "" }, showNumber: true, showCountdown: false }
    const countdown = { window: { resetText: "15m" }, showNumber: false, showCountdown: true }
    for (const [sessions, expected] of [
        [[hidden, number], "10%"],
        [[hidden, number, hidden, countdown], "10%/(15m)"],
        [[hidden, countdown], "(15m)"]]) {
      pill.usage = Object.assign({}, pill.usage, { pillLayout: Object.assign({}, pill.usage.pillLayout, { sessions }) })
      const actual = visibleText(pill).join("")
      if (actual !== expected) throw new Error("expected " + expected + ", got " + actual)
    }
  }

  // Over a dark wallpaper a clear bar turns only barForeground light; foreground stays the light theme's dark text.
  function testPillSurface() {
    const background = Commons.Color.bar.background
    Commons.Color.bar.background = "white"
    for (const [barForeground, light] of [["white", false], ["black", true]]) {
      pill.bar = { foreground: "black", barForeground }
      if (!Qt.colorEqual(pill.labelColor, barForeground)) throw new Error("pill text ignores the wallpaper")
      if (Commons.Util.luminance(pill.barSurface) >= 0.5 !== light) throw new Error("logo ignores the wallpaper")
      const warning = Pace.color("warning", Commons.Color, "", null, pill.pillSurface)
      if ((warning !== Commons.Color.warning) !== light) throw new Error("warning on " + barForeground + " text became " + warning)
    }
    pill.bar = null
    Commons.Color.bar.background = background
  }

  function testSharedHistory() {
    const now = Date.now()
    const limits = [{ label: "Weekly", percent: .5, resetsAt: new Date(now + 3600000).toISOString() }]
    for (const limitsFetchedAt of [now - 60000, now])
      reader.readUsage("codex", JSON.stringify({ schemaVersion: 1, ready: true, limits, limitsFetchedAt }))
    if (Object.values(history)[0]?.entries.length !== 2) throw new Error("lost shared pace history")
  }

  function testReloadUsage() {
    const providers = Settings.supportedProviders
    const agentFor = p => p === "gemini" ? "agy" : p
    const allAgents = providers.map(agentFor).sort()
    if (fileReader.count !== providers.length)
      throw new Error("expected " + providers.length + " watched files, got " + fileReader.count)
    const all = fileReader.reloadUsage(providers, "")
    if (JSON.stringify(Object.keys(all).sort()) !== JSON.stringify(allAgents))
      throw new Error("expected all agents, got " + Object.keys(all).sort())
    if (JSON.stringify(Object.keys(fileReader.snapshots).sort()) !== JSON.stringify([...providers].sort()))
      throw new Error("expected snapshots for all providers, got " + Object.keys(fileReader.snapshots).sort())
    if (!all.claude.setup || all.claude.limitsFetchedAt !== undefined || all.claude.tooltip === "Invalid usage record")
      throw new Error("empty JSON claude.json unexpected: " + JSON.stringify(all.claude))
    if (all.grok.tooltip !== "Invalid usage record" || all.grok.limitsFetchedAt !== undefined)
      throw new Error("invalid JSON grok.json unexpected: " + JSON.stringify(all.grok))
    if (!all.muse.setup || all.muse.limitsFetchedAt !== undefined)
      throw new Error("missing muse.json unexpected: " + JSON.stringify(all.muse))
    const subset = fileReader.reloadUsage(["gemini", "codex"], "")
    if (JSON.stringify(Object.keys(subset).sort()) !== JSON.stringify(["agy", "codex"]))
      throw new Error("expected only enabled agents, got " + Object.keys(subset).sort())
    if (subset.agy.limitsFetchedAt !== 1234 || !subset.agy.limitsStale)
      throw new Error("gemini -> agy fixture mismatch: " + JSON.stringify(subset.agy))
    if (Object.keys(fileReader.reloadUsage(["gemini", "codex"], "agy")).join() !== "agy")
      throw new Error("onlyAgent agy filter failed")
    if (Object.keys(fileReader.reloadUsage(["gemini", "codex"], "grok")).length !== 0)
      throw new Error("onlyAgent disabled provider should return empty")
    for (let mask = (1 << providers.length) - 1; mask >= 0; mask--) {
      const enabled = providers.filter((_, i) => mask & (1 << i))
      const expectedAgents = enabled.map(agentFor)
      for (const only of ["", ...allAgents]) {
        const expected = only ? expectedAgents.filter(agent => agent === only) : expectedAgents
        const before = fileReader.snapshots
        publications = 0
        const records = fileReader.reloadUsage(enabled, only)
        const actual = Object.keys(records)
        if (JSON.stringify(actual) !== JSON.stringify(expected))
          throw new Error("reloadUsage mismatch for " + enabled + " / " + only + ": " + actual)
        if (publications !== (expected.length ? 1 : 0))
          throw new Error("re-reading [" + expected + "] published " + publications + " times")
        for (const provider of providers) {
          const agent = agentFor(provider)
          if (fileReader.snapshots[provider] !== (expected.includes(agent) ? records[agent] : before[provider]))
            throw new Error("re-reading [" + expected + "] left the wrong snapshot for " + provider)
        }
      }
    }
    // Verify monitorSession toggle reloads real cached file content.
    fileReader.preferences = { sessionMode: "full" }
    fileReader.reloadUsage(["codex"], "codex")
    const monitored = fileReader.snapshots.codex
    if (!monitored.stale || JSON.stringify(monitored.windows.map(w => w.kind)) !== JSON.stringify(["session", "weekly"]))
      throw new Error("expected stale session+weekly with monitorSession=true: " + JSON.stringify(monitored))
    fileReader.preferences = { sessionMode: "off" }
    const unmonitored = fileReader.snapshots.codex
    if (unmonitored.stale || JSON.stringify(unmonitored.windows.map(w => w.kind)) !== JSON.stringify(["weekly"]))
      throw new Error("expected fresh weekly-only with monitorSession=false: " + JSON.stringify(unmonitored))
    fileReader.preferences = { sessionMode: "full" }
    const remonitored = fileReader.snapshots.codex
    if (!remonitored.stale || JSON.stringify(remonitored.windows.map(w => w.kind)) !== JSON.stringify(["session", "weekly"]))
      throw new Error("expected monitorSession=true toggle to reload codex: " + JSON.stringify(remonitored))
  }

  // Starts the last checks, in ThreeBars.qml: the file change must publish even though the re-read before it threw.
  function testFileChangeAfterFailedReload() {
    let failed = false
    try { fileReader.reloadUsage(["codex", "unknown"], "") } catch (error) { failed = true }
    if (!failed) throw new Error("re-reading an unknown provider should throw")
    console.log("Waiting for a changed codex.json to publish")
    codexRecord.setText('{"limitsFetchedAt":5678}')
  }

  function expect(row, action, popup = panel) {
    const target = popup.cursorTarget
    if (!target || target.cursorRow !== row || (action && target.action !== action))
      throw new Error("expected " + row + " " + (action || "") + ", got " +
                      (target ? target.cursorRow + " " + target.action : "no target"))
  }

  function testRowOrder(popup = panel) {
    const rows = ["header", "codex", "claude", "gemini", "grok", "muse", "sessionMode",
                  "detailMode", "shortcut", "editSettingsFile"]
    expect(rows[0], "", popup)
    for (let i = 1; i < rows.length; i++) {
      popup.events.keyClickChar("j", 0, 0)
      expect(rows[i], "", popup)
    }
    for (let i = rows.length - 2; i >= 0; i--) {
      popup.events.keyClickChar("k", 0, 0)
      expect(rows[i], "", popup)
    }
    if (popup.cursorRows.length !== rows.length) throw new Error("unexpected row count: " + popup.cursorRows.length)
  }

  function drawnTargets(popup = panel) {
    const shown = button => {
      for (let item = button; item; item = item.parent) if (!item.visible) return false
      return true
    }
    return popup.cursorButtons
      .filter(button => button && shown(button) && (button.enabled || button.action === "up" || button.action === "down"))
      .map(button => button.cursorRow + "/" + button.action)
      .sort()
  }

  function testRowsMatchDrawnControls(popup = panel) {
    const model = [].concat(...popup.cursorRows).map(item => item.row + "/" + item.action).sort()
    const drawn = drawnTargets(popup)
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
    revealCursor(panel, "overview")
    navigate({ row: "shortcut", action: "setup" })
    expect("shortcut", "setup")
    if (cursorTarget.text !== "Set up…") throw new Error("missing setup action")
    resetCursor(true)
  }

  function testProviderModes() {
    for (const button of cursorButtons.filter(b => b.visible && b.cursorRow === "codex")) {
      if (!!button.tooltipText !== ["auto", "quiet"].includes(button.action)) throw new Error("wrong tooltip: " + button.action)
    }
    navigate({ row: "codex", action: "on" })
    expect("codex", "on")
    events.keyClickChar("l", 0, 0)
    expect("codex", "auto")
    events.keyClickChar("l", 0, 0)
    expect("codex", "quiet")
    events.keyClick(Qt.Key_Enter, 0, 0)
    if (Settings.providerMode(preferences, "codex") !== "quiet") throw new Error("Quiet not selected")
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
    preferences = Object.assign({}, preferences, { numberMode: "on", countdownMode: "off" })
    const detail = cursorButtons.filter(b => b.cursorRow === "detailMode")
    if (detail.some(b => b.selected) || !detail[0].parent.parent.children.some(c => c.text === "mixed" && c.visible))
      throw new Error("missing mixed indicator")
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

  function revealCursor(popup, action) {
    if (popup.cursorTarget || popup.cursorButtons.some(b => b.hasCursor)) throw new Error("unexpected cursor before first arrow")
    let activated = false
    for (const button of popup.cursorButtons) button.clicked.connect(() => activated = true)
    for (const key of [Qt.Key_Enter, Qt.Key_Space]) popup.events.keyClick(key, 0, 0)
    if (activated) throw new Error("hidden cursor activated")
    popup.events.keyClick(Qt.Key_Down, 0, 0)
    expect("header", action, popup)
    if (!popup.cursorTarget.hasCursor) throw new Error("first arrow did not reveal cursor")
  }

  function testPointer() {
    navigate({ row: "codex", action: "auto" })
    const autoButton = cursorTarget
    resetCursor()
    events.mouseMove(autoButton, 2, 2, 0, Qt.NoButton, 0)
    events.mouseMove(autoButton, 5, 5, 0, Qt.NoButton, 0)
    expect("codex", "auto")
    const rest = autoButton.mapToItem(null, 5, 5)
    const before = preferences
    preferences = Settings.parse("claude=off\ncodex=auto\ngemini=quiet").preferences
    const moved = cursorButtons.find(b => b.cursorRow === "claude" && b.action === "auto")
    for (let item = moved; item; item = item.parent) if (item.forceLayout) item.forceLayout()
    const under = moved.mapFromItem(null, rest.x, rest.y)
    if (!moved.contains(under)) throw new Error("no other button slid under the resting pointer")
    events.mouseMove(moved, under.x, under.y, 0, Qt.NoButton, 0)
    expect("codex", "auto")
    preferences = before
    resetCursor()
    cursorButtons.find(b => b.cursorRow === "codex" && b.action === "auto").clicked()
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
      testReloadUsage()
      testSessionSeparators()
      focusTarget.forceActiveFocus()
      revealCursor(panel, "overview")
      testRowsMatchDrawnControls()
      testShortcut()
      testRowOrder()
      testProviderModes()
      testActionColumn()
      testDetailMode()
      testPillSurface()
      testPointer()
      testReorder()
      testRowsMatchDrawnControls()
      activeTab = "overview"
      expect("header", "settings")
      providerSnapshots = { claude: { setup: true, windows: [] } }
      navigate({ row: "claude:setup", action: "setup" })
      expect("claude:setup", "setup")
      signIn = Object.assign(SignIn.initial(), { provider: "claude", stage: "error", error: "Failed" })
      expect("header", "cancel")
      signIn = SignIn.initial()
      navigate({ row: "claude:setup", action: "setup" })
      providerSnapshots = ({})
      revealCursor(panel, "settings")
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
