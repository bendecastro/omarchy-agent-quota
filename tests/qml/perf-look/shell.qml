import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import "Perf.js" as Perf
import "ShellState.js" as ShellState

// Walks one set of bars through every journey, then prints one "PERF {json}" line.
ShellRoot {
  id: rig
  readonly property int monitors: Number(Quickshell.env("PERF_MONITORS"))
  readonly property int repeats: Number(Quickshell.env("PERF_REPEATS"))
  readonly property int polls: Number(Quickshell.env("PERF_POLLS"))
  property var steps: journeys()

  ElapsedTimer { id: clock }
  Timer { id: delay; onTriggered: rig.resume() }
  FileView {
    id: refreshStarted
    path: Quickshell.env("HOME") + "/refresh-started"
    blockAllReads: true
    printErrors: false
  }

  component StandInBar: QtObject {
    property color barForeground: Color.foreground
    property color urgent: Color.urgent
    property string fontFamily: "monospace"
    property int barSize: 26
    property string position: "top"
    property bool vertical: false
    property var activePopout: null
    function requestPopout(owner) { activePopout = owner }
    function releasePopout() { activePopout = null }
    function showTooltip() {}
    function hideTooltip() {}
  }

  Instantiator {
    id: hosts
    model: rig.monitors
    delegate: FloatingWindow {
      property alias widget: quota
      visible: true
      implicitWidth: 1200
      implicitHeight: 100
      // Away from the offscreen cursor, which would hover a pill at (0,0).
      QuotaWidget {
        id: quota
        x: 300
        y: 40
        bar: StandInBar {}
        // Every provider On: an Auto pill can hide and close the hover card.
        settings: ({ providers: ["claude", "codex", "gemini", "grok", "muse"], autoProviders: [] })
      }
    }
  }

  Timer { interval: 500; running: true; onTriggered: rig.resume() }

  function ms() { return clock.elapsedNs() / 1e6 }

  // The journeys are one generator: each yield waits until something calls resume().
  function resume(value) {
    try {
      if (steps.next(value).done) Qt.quit()
    } catch (error) {
      console.log("PERF-FAIL " + error.message)
      Qt.quit()
    }
  }

  function wait(time) {
    delay.interval = time
    delay.restart()
  }

  function* until(condition) {
    while (!condition()) yield wait(10)
  }

  function check(ok, message) {
    if (!ok) throw new Error(message)
  }

  function loaded(widget, matches) {
    const loader = [...widget.children].find(child => child.item && matches(child.item))
    return loader ? loader.item : null
  }
  function hoverCard(widget) { return loaded(widget, item => item.triggerMode === "hover") }
  function popup(widget) { return loaded(widget, item => item.activeTab !== undefined) }

  function findVisible(item, matches) {
    if (!item || !item.visible) return null
    if (matches(item)) return item
    for (const child of item.children) {
      const found = findVisible(child, matches)
      if (found) return found
    }
    return null
  }
  function showsText(widget, text) {
    return !!findVisible(popup(widget).contentItem[0].parent, item => item.text === text)
  }

  // Runs act and returns the milliseconds until a popup frame that shows the expected content.
  function* timeToFrame(act, isReady) {
    clock.restart()
    act()
    Perf.onFrame = () => {
      const elapsed = ms()
      if (!isReady()) return
      Perf.onFrame = null
      Qt.callLater(resume, elapsed)
    }
    return yield
  }

  // A hover card sends no frame signal offscreen, so render its content to an image instead.
  // The content, not the card: the card itself is still fading in.
  function* timeHover(widget) {
    const pill = findVisible(widget, item => item.isHovered !== undefined && item.provider !== undefined)
    widget.hoveredProvider = pill.provider
    widget.hoveredItem = pill
    clock.restart()
    widget.hoverOpen = true
    while (true) {
      const card = hoverCard(widget)
      const content = card ? card.contentItem[0] : null
      const window = content ? content.Window.window : null
      if (window && window.visible && content.width > 0 && content.height > 0
          && content.grabToImage(() => resume(ms()))) break
      yield wait(1)
    }
    const elapsed = yield
    check(hoverCard(widget).open, "the hover card closed while it was measured")
    return elapsed
  }

  function* closeAll(widget) {
    widget.close()
    yield* until(() => !(hoverCard(widget) && hoverCard(widget).visible) && !(popup(widget) && popup(widget).visible))
    yield* settle(widget)
  }

  // The shortcut lookup runs on every opening and its answer changes the popup's layout.
  function* settle(widget) {
    yield* until(() => !(popup(widget) && popup(widget).shortcutProcess.running))
    yield wait(100)
  }

  function* timeOverview(widget) {
    return yield* timeToFrame(() => widget.open(), () => popup(widget).activeTab === "overview" && showsText(widget, "Weekly"))
  }

  function countsSince(before) {
    const counts = {}
    for (const key in before) counts[key] = Perf.counts[key] - before[key]
    return counts
  }

  function* counted(result, name, widget, measure) {
    const before = Object.assign({}, Perf.counts)
    result.times[name] = [yield* measure]
    const counts = result.counts[name] = countsSince(before)
    const panel = popup(widget)
    if (panel) {
      check(panel.cursorButtons !== undefined, "SettingsPopup.qml has no cursorButtons to count")
      counts.buttons = panel.cursorButtons.length
    }
  }

  function* journeys() {
    const widgets = []
    for (let i = 0; i < monitors; i++) widgets.push(hosts.objectAt(i).widget)
    const widget = ShellState.host()
    check(widget === widgets[0] && ShellState.widgets().length === monitors, "not every bar registered")
    check(widget.visibleProviderCount === 5, "expected 5 pills, found " + widget.visibleProviderCount)

    const pollTimers = [...widget.data].filter(item => item && item.interval === 30000 && item.repeat === true)
    check(pollTimers.length === 1, "expected one 30-second poll timer in BarWidget.qml, found " + pollTimers.length)
    pollTimers[0].stop()

    const result = { counts: {}, times: {} }

    console.log("PERF-STEP hover card")
    yield* counted(result, "hoverFirst", widget, timeHover(widget))
    yield* closeAll(widget)
    result.times.hoverAgain = []
    for (let i = 0; i < repeats; i++) {
      result.times.hoverAgain.push(yield* timeHover(widget))
      yield* closeAll(widget)
    }

    console.log("PERF-STEP Overview")
    yield* counted(result, "overviewFirst", widget, timeOverview(widget))
    for (const key in Perf.counts)
      check(Perf.counts[key] > 0, "the " + key + " counter never fired; the counted function is no longer used")
    yield* closeAll(widget)
    result.times.overviewAgain = []
    for (let i = 0; i < repeats; i++) {
      result.times.overviewAgain.push(yield* timeOverview(widget))
      yield* closeAll(widget)
    }

    console.log("PERF-STEP other monitors")
    for (const other of widgets.slice(1)) {
      yield* timeHover(other)
      yield* closeAll(other)
      yield* timeOverview(other)
      yield* closeAll(other)
    }

    console.log("PERF-STEP poll")
    for (const each of widgets) check(hoverCard(each) && popup(each), "a card was not opened before the polls")
    result.times.poll = []
    for (let i = 0; i < polls; i++) {
      const before = Object.assign({}, Perf.counts)
      clock.restart()
      pollTimers[0].triggered()
      result.times.poll.push(ms())
      const counts = countsSince(before)
      check(!ShellState.shared.running, "a poll started a refresh")
      if (!result.counts.poll) result.counts.poll = counts
      check(JSON.stringify(counts) === JSON.stringify(result.counts.poll), "polls did different amounts of work")
      yield wait(20)
    }

    console.log("PERF-STEP Settings")
    yield* timeOverview(widget)
    yield* settle(widget)
    yield* counted(result, "settingsFirst", widget, timeToFrame(() => widget.handleOpenPopup("settings"),
      () => popup(widget).activeTab === "settings" && showsText(widget, popup(widget).strings.t("tab.settings"))))
    yield wait(100)
    widget.handleOpenPopup("overview")
    yield* settle(widget)

    // Last: the stand-in changes no record, so the next refresh would be held back for 3 minutes.
    console.log("PERF-STEP refresh")
    result.times.refresh = [yield* timeToFrame(() => widget.refreshUsage(true, ""),
      () => ShellState.shared.running && showsText(widget, popup(widget).strings.t("refresh.running")))]
    yield* until(() => { refreshStarted.reload(); return refreshStarted.text() !== "" })

    console.log("PERF " + JSON.stringify(result))
  }
}
