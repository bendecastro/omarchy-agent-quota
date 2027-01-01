import QtQuick
import Quickshell
import Quickshell.Io
import "Perf.js" as Perf
import "ShellState.js" as ShellState

// The real bar widget and records reader on three monitors: one bar reads, all show the same.
// ShellState.test.mjs covers the whole state model without Quickshell.
QtObject {
  id: root
  signal passed()
  property var steps: checks()
  readonly property int recordCount: 5
  readonly property string usageDir: Quickshell.env("HOME") + "/.local/state/omarchy/agents/usage/"
  readonly property FileView museRecord: FileView { path: root.usageDir + "muse.json"; blockAllReads: true }
  readonly property FileView claudeRecord: FileView { path: root.usageDir + "claude.json"; blockAllReads: true }
  readonly property FileView config: FileView {
    path: Quickshell.env("HOME") + "/.config/agent-quota/settings.conf"
    blockAllReads: true
    blockWrites: true
    printErrors: false
  }
  // The refresh stand-in in scripts/qml-test waits for this file.
  readonly property FileView finishRefresh: FileView { path: Quickshell.env("HOME") + "/finish-refresh"; printErrors: false }

  readonly property Process shell: Process {
    property int code: 0
    onExited: exitCode => code = exitCode
  }

  readonly property Timer next: Timer {
    interval: 10
    running: true
    onTriggered: {
      try {
        if (root.steps.next().done) root.passed()
        else restart()
      } catch (error) {
        console.error(error, error.stack)
        Qt.quit()
      }
    }
  }

  readonly property Component bar: QuotaWidget {
    property int publications: 0
    property bool wentBlank: false
    onProviderSnapshotsChanged: {
      publications++
      if (Object.values(providerSnapshots).some(reading => reading.setup)) wentBlank = true
    }
  }

  function check(ok, message) {
    if (!ok) throw new Error(message)
  }

  function* until(condition) {
    while (!condition()) yield
  }

  function* run(script) {
    shell.command = ["/usr/bin/sh", "-c", 'PATH=/usr/bin; cd "$HOME/.config/agent-quota" && ' + script]
    shell.running = true
    yield* until(() => !shell.running)
    check(shell.code === 0, "failed: " + script)
  }

  function expectParses(count, event, act) {
    const before = Perf.counts.parsed
    act()
    checkParses(count, event, before)
  }

  // Also waits for late file events, which could parse a record again.
  function* expectParsesOnceSettled(count, event, act, condition) {
    const before = Perf.counts.parsed
    act()
    yield* until(condition)
    const end = Date.now() + 60
    yield* until(() => Date.now() >= end)
    checkParses(count, event, before)
  }

  function checkParses(count, event, before) {
    const parsed = Perf.counts.parsed - before
    check(parsed === count, event + " parsed " + parsed + " records, not " + count)
  }

  function expectPublications(widgets, limit, event, act) {
    for (const widget of widgets) widget.publications = 0
    expectParses(recordCount, event, act)
    for (const widget of widgets)
      check(widget.publications <= limit, event + " published " + widget.publications + " times on one bar")
  }

  function shown(widget) {
    return JSON.stringify(Object.values(widget.providerSnapshots).map(reading => [reading.provider, reading.limitsFetchedAt, reading.windows.length]))
  }

  function expectSameReadings(widgets, event) {
    for (const widget of widgets) {
      check(!widget.wentBlank, event + ": a bar went blank")
      check(shown(widget) === shown(widgets[0]), event + ": bars disagree: " + shown(widget) + " and " + shown(widgets[0]))
    }
  }

  function* checks() {
    const widgets = []
    const add = () => widgets.push(bar.createObject(null))

    yield* expectParsesOnceSettled(recordCount, "starting three bars", () => {
      add()
      // Like Omarchy, inject after component completion.
      widgets[0].settings = { autoProviders: [], fontSize: 14 }
      widgets[0].wentBlank = false // it had nothing to show before its first read
      add()
      add()
    }, () => widgets.every(widget => widget.providerSnapshots.muse?.limitsFetchedAt))
    expectSameReadings(widgets, "start")
    yield* soon(() => widgets.every(w => w.shortcutChord === "SUPER + CTRL + Q"), "first hover missing shortcut")
    yield* run('test "$(wc -l < "$HOME/shortcut-reads")" = 1')
    config.reload()
    check(config.text().includes("font-size = 14") && widgets.every(w => w.baseFontSize === 14), "late injection was not migrated")

    const polls = [...widgets[0].data].filter(item => item && item.interval === 30000 && item.repeat === true)
    check(polls.length === 1 && polls[0].running, "the first bar runs no 30-second poll")
    expectPublications(widgets, 1, "one poll with three bars", () => polls[0].triggered())
    expectSameReadings(widgets, "poll")

    // At most twice: for the new readings, and for the bar's own new preferences.
    expectPublications(widgets, 2, "a new session-window setting", () => {
      config.setText(config.text() + "# keep\nmargin = 4\n")
      ShellState.host().syncSettings("sessionMode", "off")
    })
    expectSameReadings(widgets, "session-window setting")
    config.reload()
    check(config.text().includes("5-hour-window = off") && config.text().endsWith("# keep\nmargin = 4\n"), "panel overwrote an editor save")
    check(widgets.every(w => w.horizontalMargin === 4), "panel missed the new margin")

    config.setText(config.text() + "font-size = 16\ngrok = quite\n")
    const deadline = Date.now() + 2000
    yield* until(() => widgets.every(w => w.baseFontSize === 16) || Date.now() >= deadline)
    check(widgets.every(w => w.baseFontSize === 16 && w.settingsIssue?.text === "grok = quite"), "editor replacement was not shared")
    check(widgets.every(w => w.providerSnapshots.claude.weeklyPace.balanceStep === 2), "expected Hoarding before save")
    config.setText(config.text() + "unused-quota = off\n")
    yield* soon(() => widgets.every(w => w.providerSnapshots.claude.weeklyPace.balanceStep === 0), "pace save missed a bar")
    config.setText(config.text() + "unused-quota = on\n")
    yield* soon(() => widgets.every(w => w.providerSnapshots.claude.weeklyPace.balanceStep === 2), "surplus did not return")
    const today = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()]
    config.setText(config.text() + "days-off = " + today + "\n")
    yield* soon(() => widgets.every(w => w.providerSnapshots.claude.weeklyPace.balanceStep === 0), "days-off save missed a bar")
    config.setText(config.text() + "days-off = none\nunused-quota = off\n")
    yield* soon(() => widgets.every(w => w.preferences.daysOff.length === 0 && !w.preferences.unusedQuota), "pace settings not restored")
    const changedAt = Date.now() - 1000
    yield* expectParsesOnceSettled(1, "a changed record", () => {
      museRecord.setText(museRecord.text().replace(/"limitsFetchedAt":\d+/, '"limitsFetchedAt":' + changedAt))
    }, () => widgets.every(widget => widget.providerSnapshots.muse.limitsFetchedAt === changedAt))
    expectSameReadings(widgets, "record change")

    // A peer refreshes, and the host leaves while the process runs.
    const before = widgets[0].providerSnapshots.codex.limitsFetchedAt
    expectParses(1, "refreshing one provider from a peer", () => widgets[1].refreshUsage(true, "codex"))
    check(widgets[1].ownsRefresh && widgets.every(widget => widget.refreshing), "the peer's refresh does not show on every bar")
    expectParses(0, "adding a bar during a refresh", add)
    check(widgets[3].refreshing, "the added bar does not show the running refresh")
    expectSameReadings(widgets, "added bar")
    yield* expectParsesOnceSettled(recordCount, "the next host", () => widgets.shift().destroy(),
      () => ShellState.host() === widgets[0])
    check(widgets[0].ownsRefresh && ShellState.shared.running, "the peer lost its refresh when the host left")
    expectSameReadings(widgets, "host left")
    check(widgets.every(w => w.baseFontSize === 16 && w.preferences.sessionMode === "off"), "settings lost on hand-over")
    ShellState.host().syncSettings("detailMode", "on")
    config.reload()
    check(config.text().includes("percentages = on") && widgets.every(w => w.preferences.countdownMode === "on"), "new host did not save")
    finishRefresh.setText("now")
    yield* until(() => !ShellState.shared.running)
    check(widgets[0].providerSnapshots.codex.limitsFetchedAt > before, "the refreshed record does not show")
    check(ShellState.shared.feedback.codex === "updated", "the refresh ended as " + ShellState.shared.feedback.codex)
    expectSameReadings(widgets, "refresh ended")

    // A paused login keeps its last look after the bar that read it leaves, and still follows a save.
    config.setText(config.text() + "renew-claude = off\n")
    yield* soon(() => widgets.every(w => w.preferences.renewClaude === false), "renewal still on")
    const signedIn = claudeRecord.text()
    claudeRecord.setText(JSON.stringify(Object.assign(JSON.parse(signedIn), { limits: [], usageStatusText: "Limits paused" })))
    const heldStep = step => widgets.every(w => {
      const claude = w.providerSnapshots.claude
      return claude.paused && claude.weeklyPace?.balanceStep === step
    })
    yield* soon(() => heldStep(0), "a paused login lost its last look")
    widgets.shift().destroy()
    yield* soon(() => ShellState.host() === widgets[0], "no host after the reading bar left")
    config.setText(config.text() + "unused-quota = on\n")
    yield* soon(() => heldStep(2), "the last look died with the bar that read it")
    claudeRecord.setText(signedIn)
    config.setText(config.text() + "renew-claude = on\nunused-quota = off\n")
    yield* soon(() => widgets.every(w => w.preferences.renewClaude && !w.providerSnapshots.claude.paused), "the login did not recover")

    while (widgets.length) widgets.pop().destroy()
    yield* until(() => !ShellState.host())
    expectParses(recordCount, "the first bar after all had left", add)
    expectSameReadings(widgets, "first bar after all had left")
    yield* run('test "$(wc -l < "$HOME/shortcut-reads")" = 1 && touch "$HOME/unbound"')
    widgets[0].popupOpen = true
    yield* soon(() => widgets[0].shortcutChord === "", "panel did not reread removed shortcut")
    widgets[0].popupOpen = false

    // Each part below needs the real FileView: a stand-in cannot show links or permissions.
    function* coldStart(setup, settings) {
      while (widgets.length) widgets.pop().destroy()
      yield* until(() => !ShellState.host())
      yield* run(setup)
      ShellState.settingsText = ShellState.preferences = null
      add()
      if (settings) widgets[0].settings = settings
    }
    function* soon(condition, message) {
      const end = Date.now() + 2000
      yield* until(() => condition() || Date.now() >= end)
      check(condition(), message)
    }
    add()
    yield* run(`cd "${usageDir}" && sed -i 's/^{/{"usageStatusText":"Limits paused",/' claude.json grok.json`)
    add()
    widgets[0].refreshUsage(false, "")
    check(widgets.every(w => !w.refreshing && !w.refreshFeedback.grok), "background feedback on bars")
    widgets[1].refreshUsage(true, "grok")
    check(widgets.every(w => w.refreshing && w.refreshFeedback.grok === "running" && !w.refreshFeedback.claude), "click during renewal")
    check(widgets[0].ownsRefresh && !widgets[1].ownsRefresh, "renewals not shared")
    yield* soon(() => !ShellState.shared.running, "renewal lock not released")
    yield* run('test "$(sort "$HOME/renewed" | paste -sd, -)" = claude,grok')
    for (const id of ["claude", "grok"])
      check(widgets.every(w => !w.providerSnapshots[id].paused && w.refreshFeedback[id] === (id === "grok" ? "updated" : undefined)), "not renewed: " + id)

    yield* coldStart("rm settings.conf")
    yield* soon(() => widgets[0].preferences.providers.length === 5, "a bar without injected settings has no defaults")
    yield* run("grep -q '^font-size = 11$' settings.conf")

    yield* run("mkdir ../dotfiles && mv settings.conf ../dotfiles/quota.conf && ln -s ../dotfiles/quota.conf settings.conf")
    widgets[0].syncSettings("sessionMode", "off")
    yield* run("test -L settings.conf && grep -q '^5-hour-window = off$' ../dotfiles/quota.conf")

    yield* run("chmod 444 ../dotfiles/quota.conf")
    widgets[0].syncSettings("sessionMode", "bar")
    widgets[0].syncSettings()
    check(widgets[0].preferences.sessionMode === "off" && widgets[0].settingsIssue?.unsaved, "a change that could not be saved was applied or not reported")
    yield* run("grep -q '^5-hour-window = off$' settings.conf")

    yield* coldStart("chmod 000 ../dotfiles/quota.conf", { fontSize: 14 })
    yield* soon(() => widgets[0].baseFontSize === 14 && widgets[0].preferences.providers.length === 5,
      "a cold start on an unreadable file ignores the injected settings")
    yield* run("chmod 644 ../dotfiles/quota.conf")
    widgets[0].syncSettings()
    check(widgets[0].baseFontSize === 11 && widgets[0].preferences.sessionMode === "off", "the readable file was not picked up")
  }
}
