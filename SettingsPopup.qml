pragma ComponentBehavior: Bound
import QtQuick
import "Settings.js" as Settings
import Quickshell
import Quickshell.Io
import "Shortcut.js" as Shortcut
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "PanelCursor.js" as PanelCursor
import "Pace.js" as Pace
import "Card.js" as Card

KeyboardPanel {
  id: root

  property var strings: null
  property string activeTab: "overview"
  property bool refreshing: false
  property var refreshFeedback: ({})
  property var providerSnapshots: ({})
  property var preferences: Settings.read()

  property string shortcutRecords: ""
  readonly property var shortcut: Shortcut.parse(shortcutRecords)
  readonly property string shortcutChord: shortcut ? shortcut.chords.join(" / ") : ""
  readonly property string shortcutAction: !shortcut ? "" : shortcut.line ? "setup" : "edit"

  // KeyboardPanel's default property takes visual items only, so hold the Process in a property.
  readonly property Process shortcutProcess: Process {
    id: shortcutProcess
    running: root.open
    command: ["omarchy-menu-keybindings", "--records"]
    stdout: StdioCollector { id: shortcutOutput; waitForEnd: true }
    onExited: (code, status) => {
      root.shortcutRecords = code === 0 && status === 0 ? shortcutOutput.text : ""
    }
  }

  function editShortcut() {
    const path = Quickshell.env("HOME") + "/.config/hypr/bindings.lua"
    if (shortcut.line) {
      // Pass the line as data. The editor takes focus, so report the result outside the panel.
      Util.execArgv(["bash", "-c",
        'if command -v wl-copy >/dev/null && printf %s "$1" | wl-copy; then title=$2; else title=$3; fi; '
        + 'notify-send "$title" "$1"; exec omarchy-launch-editor "$4"',
        "shortcut", shortcut.line, t("shortcut.copied", "Copied shortcut — paste into bindings.lua"),
        t("shortcut.manual", "Copy this line into bindings.lua"), path])
    } else {
      Util.execArgv(["omarchy-launch-editor", path])
    }
    close()
  }

  signal setActiveTab(string tab)
  signal change(string key, var value)
  signal refreshAll()

  readonly property var enabledProviders: preferences.providers
  readonly property var orderedProviders: enabledProviders.concat(
    Settings.supportedProviders.filter(id => !enabledProviders.includes(id)))

  readonly property var displayOptions: [
    { key: "showPace", labelKey: "setting.showPace", fallback: "Pace bars" },
    { key: "showResetCredits", labelKey: "setting.showResetCredits", fallback: "Banked reset credits" }
  ]

  readonly property var modeChoices: [
    { value: "on", text: root.t("mode.on", "On") },
    { value: "auto", text: root.t("mode.auto", "Auto") },
    { value: "off", text: root.t("mode.off", "Off") }
  ]

  component CursorButton: Button {
    id: control
    required property string cursorRow
    required property string action
    // A replacement delegate can complete before the old one is destroyed. Prefer the new one.
    Component.onCompleted: root.cursorButtons = [control, ...root.cursorButtons]
    Component.onDestruction: root.cursorButtons = root.cursorButtons.filter(button => button !== control)
    hasCursor: root.cursorTarget === control
    onHovered: hovered => { if (hovered) root.pointCursor(control) }
    onClicked: root.pointCursor(control)

    Rectangle {
      visible: control.hasCursor
      anchors.fill: parent
      anchors.margins: -border.width
      radius: control.radius + border.width
      color: "transparent"
      border.width: Math.max(Style.focusBorderWidth, Style.space(2))
      border.color: Style.focusStateColor(control.foreground, control.accent)
    }
  }

  component ChoiceButtons: Row {
    required property string cursorRow
    id: buttons
    property var choices: root.modeChoices
    required property var current
    signal chosen(var value)
    spacing: Style.space(6)

    Repeater {
      model: buttons.choices
      delegate: CursorButton {
        cursorRow: buttons.cursorRow
        action: modelData.value
        required property int index
        required property var modelData
        text: modelData.text
        bordered: true
        selected: buttons.current === modelData.value
        fontSize: Style.font.caption
        horizontalPadding: Style.space(6)
        verticalPadding: Style.space(4)
        // Reserve the same middle column for Auto and Bar only.
        width: buttons.choices.length === 3 ? Style.space(index === 1 ? 68 : 38) : implicitWidth
        onClicked: buttons.chosen(modelData.value)
      }
    }
  }

  component ChoiceRow: Item {
    id: choiceRow
    required property string label
    property alias cursorRow: controls.cursorRow
    property alias choices: controls.choices
    required property var current
    signal chosen(var value)
    width: parent.width
    height: Math.max(Style.space(28), controls.implicitHeight)

    Text {
      anchors.left: parent.left
      anchors.right: controls.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: choiceRow.label
      color: Commons.Color.popups.text
      font.family: Style.font.family
      font.pixelSize: Style.font.body
      elide: Text.ElideRight
    }

    ChoiceButtons {
      id: controls
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      current: choiceRow.current
      onChosen: value => choiceRow.chosen(value)
    }
  }

  function t(key, fallback) {
    return strings ? strings.t(key) : fallback
  }

  function snapshotFor(id) {
    return providerSnapshots && providerSnapshots[id] ? providerSnapshots[id] : null
  }

  readonly property TextMetrics paceLabelMetrics: TextMetrics {
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
    text: root.t("overview.tokenmaxxing", "Tokenmaxxing")
  }

  function providerMode(id) {
    if (!enabledProviders.includes(id)) return "off"
    return preferences.autoProviders.includes(id) ? "auto" : "on"
  }

  property var cursorButtons: []
  property var cursor: ({ row: "header", action: activeTab, goal: null })
  readonly property var cursorRows: PanelCursor.layout({
    activeTab, shortcutAction, orderedProviders, enabledProviders, modeChoices, displayOptions,
    settings: [sessionChoices, numberChoices, countdownChoices, iconChoices].map(group =>
      ({ row: group.cursorRow, choices: group.choices }))
  })
  readonly property Item cursorTarget: buttonFor(PanelCursor.target(cursorRows, cursor.row, cursor.action))

  function buttonFor(item) {
    return cursorButtons.find(button => button && button.cursorRow === item.row && button.action === item.action) || null
  }

  function centerX(item) {
    var button = buttonFor(item)
    return button ? button.mapToItem(headerControls, button.width / 2, 0).x : NaN
  }

  function navigate(key) {
    cursor = PanelCursor.next({ rows: cursorRows, cursor, centerX }, key)
  }

  function pointCursor(control) {
    navigate({ row: control.cursorRow, action: control.action })
  }

  function resetCursor() {
    navigate({ row: "header", action: activeTab })
  }

  onActiveTabChanged: resetCursor()

  focusTarget: keys

  PanelKeyCatcher {
    id: keys
    Connections {
      target: root
      function onOpenChanged() { if (root.open) root.resetCursor() }
    }
    onMoveRequested: (dx, dy) => root.navigate({ dx, dy })
    onActivateRequested: if (root.cursorTarget && root.cursorTarget.enabled) root.cursorTarget.clicked()
    onTabRequested: root.setActiveTab(root.activeTab === "overview" ? "settings" : "overview")
    onCloseRequested: root.close()
  }

  contentWidth: fittedContentWidth(Style.space(350))
  contentHeight: fittedContentHeight(column.implicitHeight)

  Column {
    id: column
    width: parent.width
    spacing: Style.space(8)

    Item {
      width: parent.width
      height: Math.max(titleText.implicitHeight, headerControls.implicitHeight)

      Text {
        id: titleText
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: root.t("title", "BC Agent Quota")
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }

      Row {
        id: headerControls
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(4)

        CursorButton {
          cursorRow: "header"
          action: "overview"
          text: root.t("tab.overview", "Overview")
          bordered: true
          selected: root.activeTab === "overview"
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.setActiveTab("overview")
        }

        CursorButton {
          cursorRow: "header"
          id: settingsButton
          action: "settings"
          text: root.t("tab.settings", "Settings")
          bordered: true
          selected: root.activeTab === "settings"
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.setActiveTab("settings")
        }

        CursorButton {
          cursorRow: "header"
          action: "refresh"
          id: refreshButton
          enabled: root.enabledProviders.length > 0
          opacity: enabled ? 1 : 0.35
          readonly property var results: Object.values(root.refreshFeedback)
          width: height + Style.space(4)
          height: settingsButton.height
          tooltipText: root.t("refreshAll", "Refresh")
          Text {
            anchors.centerIn: parent
            text: ""
            color: root.refreshing || !refreshButton.results.length ? refreshButton.foreground
              : refreshButton.results.includes("failed") ? Commons.Color.urgent : refreshButton.accent
            font.family: refreshButton.fontFamily
            font.pixelSize: Style.font.body
            opacity: root.refreshing && Style.reduceMotion ? 0.65 : 1
            RotationAnimator on rotation {
              from: 0
              to: 360
              duration: Style.duration(900)
              running: root.refreshing && !Style.reduceMotion
              loops: Animation.Infinite
              alwaysRunToEnd: true
            }
          }
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.refreshAll()
        }
      }
    }

    PanelSeparator {}

    Column {
      id: overviewTab
      visible: root.activeTab === "overview"
      width: parent.width
      spacing: Style.space(8)

      Repeater {
        model: root.enabledProviders
        delegate: Column {
          id: overviewCard
          required property int index
          required property string modelData
          readonly property var snap: root.snapshotFor(modelData)
          readonly property var cardWindows: snap && !snap.stale && !snap.failed && !snap.error && Array.isArray(snap.windows) ? snap.windows : []
          width: overviewTab.width
          spacing: Style.space(4)

          ProviderHeader {
            width: overviewCard.width
            provider: overviewCard.modelData
            snapshot: overviewCard.snap
            isAuto: root.providerMode(overviewCard.modelData) === "auto"
            overview: true
            translate: root.t
          }

          UpdateLabel {
            id: updated
            strings: root.strings
            snapshot: overviewCard.snap
            feedback: root.refreshFeedback
            provider: overviewCard.modelData
          }

          Repeater {
            model: overviewCard.cardWindows
            delegate: Item {
              id: winRow
              required property var modelData
              readonly property var winPace: Card.paceForWindow(overviewCard.snap, modelData)
              width: overviewCard.width
              height: 18 + explanation.implicitHeight

              Text {
                id: explanation
                y: 18
                width: winRow.width
                leftPadding: 23
                textFormat: Text.PlainText
                text: Card.why(overviewCard.snap, winRow.modelData, overviewCard.snap.authHelpText ? updated.age : "", root.t)
                wrapMode: Text.WordWrap
                color: Commons.Color.popups.text
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }

              Text {
                anchors.left: parent.left
                anchors.leftMargin: 23
                y: (18 - height) / 2
                textFormat: Text.PlainText
                text: winRow.modelData.label
                color: Commons.Color.popups.text
                opacity: 0.72
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }

              Row {
                anchors.right: parent.right
                y: (18 - height) / 2
                spacing: Style.space(6)

                Text {
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: winRow.modelData.left + "%"
                  color: Pace.color(winRow.modelData.color, Commons.Color)
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body
                  font.bold: true
                }

                Text {
                  visible: winRow.modelData.resetText !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: "(" + winRow.modelData.resetText + ")"
                  color: Commons.Color.popups.text
                  opacity: 0.7
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }

                PaceGauge {
                  size: PaceGauge.Card
                  fallbackColor: Commons.Color.popups.text
                  visible: winRow.winPace !== null
                  anchors.verticalCenter: parent.verticalCenter
                  pace: winRow.winPace
                }

                Text {
                  visible: text !== ""
                  width: Math.ceil(root.paceLabelMetrics.advanceWidth)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: Pace.label(winRow.modelData.left, winRow.winPace, root.t)
                  color: Pace.color(winRow.winPace ? winRow.winPace.color : winRow.modelData.color, Commons.Color)
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }
              }
            }
          }

          Text {
            visible: overviewCard.cardWindows.length === 0
            width: overviewCard.width
            leftPadding: 23
            textFormat: Text.PlainText
            text: Card.statusSummary(overviewCard.snap, root.t)
            color: Commons.Color.popups.text
            opacity: 0.68
            wrapMode: Text.WordWrap
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          PanelSeparator {
            visible: overviewCard.index < root.enabledProviders.length - 1
          }
        }
      }
    }

    Column {
      id: settingsTab
      visible: root.activeTab === "settings"
      width: parent.width
      spacing: Style.space(8)

      PanelSectionHeader {
        text: root.t("section.providers", "Providers")
      }

    Repeater {
      model: root.orderedProviders
      delegate: Item {
        id: providerRow
        required property string modelData
        readonly property var actions: root.cursorRows.find(line => line[0].row === modelData) || []
        readonly property string mode: root.providerMode(modelData)
        readonly property bool isEnabled: mode !== "off"

        width: column.width
        height: 28

        Row {
          anchors.left: parent.left
          anchors.verticalCenter: parent.verticalCenter
          spacing: Style.space(8)

          Item {
            anchors.verticalCenter: parent.verticalCenter
            width: 17
            height: 17

            Image {
              readonly property int iconSize: providerRow.modelData === "gemini" ? 17 : (providerRow.modelData === "muse" ? 16 : 14)
              anchors.centerIn: parent
              width: iconSize
              height: iconSize
              source: Qt.resolvedUrl("assets/" + providerRow.modelData + ".svg")
              sourceSize.width: iconSize * 2
              sourceSize.height: iconSize * 2
              fillMode: Image.PreserveAspectFit
              smooth: true
              mipmap: true
              opacity: providerRow.isEnabled ? 1.0 : 0.45
            }
          }

          Text {
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: root.t("provider." + providerRow.modelData, providerRow.modelData)
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            opacity: providerRow.isEnabled ? 1.0 : 0.45
          }
        }

        Row {
          anchors.right: parent.right
          anchors.verticalCenter: parent.verticalCenter
          spacing: Style.space(4)

          CursorButton {
            cursorRow: providerRow.modelData
            action: "up"
            anchors.verticalCenter: parent.verticalCenter
            readonly property var arrow: providerRow.actions.find(item => item.action === action)
            visible: !!arrow
            enabled: !!arrow && arrow.enabled
            opacity: enabled ? 1.0 : 0.35
            text: "\u2191"
            bordered: true
            fontSize: Style.font.caption
            horizontalPadding: Style.space(6)
            verticalPadding: Style.space(2)
            onClicked: if (enabled) root.change("moveProvider", { id: providerRow.modelData, delta: -1 })
          }

          CursorButton {
            cursorRow: providerRow.modelData
            action: "down"
            anchors.verticalCenter: parent.verticalCenter
            readonly property var arrow: providerRow.actions.find(item => item.action === action)
            visible: !!arrow
            enabled: !!arrow && arrow.enabled
            opacity: enabled ? 1.0 : 0.35
            text: "\u2193"
            bordered: true
            fontSize: Style.font.caption
            horizontalPadding: Style.space(6)
            verticalPadding: Style.space(2)
            onClicked: if (enabled) root.change("moveProvider", { id: providerRow.modelData, delta: 1 })
          }

          ChoiceButtons {
            cursorRow: providerRow.modelData
            anchors.verticalCenter: parent.verticalCenter
            current: providerRow.mode
            onChosen: value => root.change("providerMode", { id: providerRow.modelData, mode: value })
          }
        }
      }
    }

    Text {
      width: settingsTab.width
      textFormat: Text.PlainText
      text: root.t("setting.autoPromise", "Hidden on Auto means the latest reading is fresh and, at the pace you have been working, your quota lasts to the reset. A sudden burst can outrun it until the next check.")
      wrapMode: Text.WordWrap
      color: Commons.Color.popups.text
      opacity: 0.78
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    PanelSeparator {}

    PanelSectionHeader {
      text: root.t("section.display", "Display")
    }

    Repeater {
      model: root.displayOptions
      delegate: CursorButton {
        id: optionRow
        cursorRow: modelData.key
        action: "toggle"
        required property var modelData
        width: settingsTab.width
        height: 26

        Text {
          anchors.left: parent.left
          anchors.right: optionSwitch.left
          anchors.rightMargin: Style.space(8)
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.t(optionRow.modelData.labelKey, optionRow.modelData.fallback)
          color: Commons.Color.popups.text
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          elide: Text.ElideRight
        }

        ToggleSwitch {
          id: optionSwitch
          anchors.right: parent.right
          anchors.verticalCenter: parent.verticalCenter
          trackHeight: 18
          interactive: false
          checked: root.preferences[optionRow.modelData.key]
        }

        onClicked: root.change(optionRow.modelData.key, !optionSwitch.checked)
      }
    }

    PanelSeparator {}

    ChoiceRow {
      id: sessionChoices
      cursorRow: "sessionMode"
      label: root.t("setting.sessionMode", "5-hour window")
      choices: [
        { value: "full", text: root.t("session.full", "On") },
        { value: "bar", text: root.t("session.bar", "Bar only") },
        { value: "off", text: root.t("session.off", "Off") }
      ]
      current: root.preferences.sessionMode
      onChosen: value => root.change("sessionMode", value)
    }

    ChoiceRow {
      id: numberChoices
      cursorRow: "numberMode"
      label: root.t("setting.numberMode", "Percentages")
      current: root.preferences.numberMode
      onChosen: value => root.change("numberMode", value)
    }

    ChoiceRow {
      id: countdownChoices
      cursorRow: "countdownMode"
      label: root.t("setting.countdownMode", "Reset countdowns")
      current: root.preferences.countdownMode
      onChosen: value => root.change("countdownMode", value)
    }

    PanelSeparator {}

    ChoiceRow {
      id: iconChoices
      cursorRow: "iconPosition"
      label: root.t("setting.iconPosition", "Provider logo")
      choices: [
        { value: "left", text: root.t("iconPosition.left", "Start") },
        { value: "center", text: root.t("iconPosition.center", "Center") }
      ]
      current: root.preferences.iconPosition
      onChosen: value => root.change("iconPosition", value)
    }

    Item {
      visible: !!root.shortcut
      width: settingsTab.width
      height: Math.max(shortcutLabel.implicitHeight, shortcutButton.implicitHeight)

      Text {
        id: shortcutLabel
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        text: root.t("shortcut.label", "Keyboard shortcut")
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.body
      }

      CursorButton {
        id: shortcutButton
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        cursorRow: "shortcut"
        action: root.shortcutAction
        bordered: true
        fontSize: Style.font.caption
        horizontalPadding: Style.space(6)
        width: Math.min(implicitWidth, parent.width - shortcutLabel.width - Style.space(8))
        text: root.shortcutChord || root.t("shortcut.setup", "Set up…")
        tooltipText: root.shortcutChord
        onClicked: root.editShortcut()
      }

      Text {
        visible: root.shortcutAction === "setup"
        anchors.right: shortcutButton.left
        anchors.rightMargin: Style.space(6)
        anchors.verticalCenter: parent.verticalCenter
        text: root.t("shortcut.unbound", "Not set:")
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }
    }

    CursorButton {
      cursorRow: "editSettingsFile"
      action: "edit"
      width: settingsTab.width
      bordered: true
      text: root.t("editSettingsFile", "Edit settings file")
      onClicked: {
        Util.execArgv(["omarchy-launch-editor", Quickshell.env("HOME") + "/.config/omarchy/shell.json"])
        root.close()
      }
    }
    }
  }
}
