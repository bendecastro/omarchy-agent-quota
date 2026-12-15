pragma ComponentBehavior: Bound
import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "PanelCursor.js" as PanelCursor
import "Pace.js" as Pace

KeyboardPanel {
  id: root

  property var strings: null
  property string activeTab: "overview"
  property bool refreshing: false
  property var refreshFeedback: ({})
  property var providerSnapshots: ({})
  property var allProviders: ["codex", "claude", "gemini", "grok", "muse"]
  property var enabledProviders: ["codex", "claude", "gemini"]
  property var autoProviders: []
  property bool showPace: true
  property string numberMode: "auto"
  property string countdownMode: "auto"
  property string iconPosition: "center"
  property string sessionMode: "full"
  property bool showResetCredits: true

  signal setActiveTab(string tab)
  signal setProviderMode(string id, string mode)
  signal moveProvider(string id, int delta)
  signal toggleSetting(string key, bool value)
  signal setNumberMode(string mode)
  signal setCountdownMode(string mode)
  signal setIconPosition(string position)
  signal setSessionMode(string mode)
  signal refreshAll()

  component MiniPaceGauge: Column {
    id: miniGauge
    property var pace: null
    width: 10
    spacing: 1

    Repeater {
      model: 5
      delegate: Rectangle {
        required property int index
        readonly property int step: miniGauge.pace ? miniGauge.pace.balanceStep : 0
        readonly property bool filled: miniGauge.pace !== null && (
          step > 0 ? (index <= 2 && index >= 2 - step)
          : step < 0 ? (index >= 2 && index <= 2 - step)
          : (index === 2)
        )
        anchors.horizontalCenter: parent ? parent.horizontalCenter : undefined
        width: filled ? (6 + Math.abs(index - 2) * 2) : 3
        height: 1.5
        radius: 1
        color: filled ? miniGauge.pace.color : Commons.Color.popups.text
        opacity: filled ? 1 : 0.22
      }
    }
  }

  readonly property var orderedProviders: {
    var list = []
    var enabled = Array.isArray(enabledProviders) ? enabledProviders : []
    for (var i = 0; i < enabled.length; i++) {
      if (allProviders.indexOf(enabled[i]) !== -1 && list.indexOf(enabled[i]) === -1) {
        list.push(enabled[i])
      }
    }
    for (var j = 0; j < allProviders.length; j++) {
      if (list.indexOf(allProviders[j]) === -1) list.push(allProviders[j])
    }
    return list
  }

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

  function statusSummary(snap) {
    if (!snap || !snap.tooltip) return t("overview.empty", "No quota data yet")
    var lines = String(snap.tooltip).split("\n")
    for (var i = lines.length - 1; i >= 0; i--) {
      var line = lines[i].trim()
      if (line !== "") return line
    }
    return t("overview.empty", "No quota data yet")
  }

  function paceForWindow(snap, label) {
    if (!snap) return null
    if (String(label || "").toLowerCase().indexOf("week") !== -1) return snap.weeklyPace || null
    return snap.sessionPace || null
  }

  function paceLabel(left, pace, isWeekly) {
    const label = Pace.label(left, pace, root.t)
    if (label || !pace) return label
    return pace.affordablePerHour != null ? pace.affordablePerHour.toFixed(isWeekly ? 2 : 1) + "%/h" : ""
  }

  readonly property TextMetrics paceLabelMetrics: TextMetrics {
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
    text: root.t("overview.tokenmaxxing", "Tokenmaxxing")
  }

  function providerMode(id) {
    var enabled = Array.isArray(enabledProviders) ? enabledProviders : []
    if (enabled.indexOf(id) === -1) return "off"
    var auto = Array.isArray(autoProviders) ? autoProviders : []
    return auto.indexOf(id) !== -1 ? "auto" : "on"
  }

  property var cursorButtons: []
  property var cursor: ({ row: "header", action: activeTab, goal: null })
  readonly property var cursorRows: PanelCursor.layout({
    activeTab, orderedProviders, enabledProviders, modeChoices, displayOptions,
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
          readonly property var cardWindows: snap && Array.isArray(snap.windows) ? snap.windows : []
          width: overviewTab.width
          spacing: Style.space(4)

          Item {
            width: overviewCard.width
            height: 22

            Row {
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(6)

              Item {
                anchors.verticalCenter: parent.verticalCenter
                width: 17
                height: 17

                Image {
                  readonly property int iconSize: overviewCard.modelData === "gemini" ? 17 : (overviewCard.modelData === "muse" ? 16 : 14)
                  anchors.centerIn: parent
                  width: iconSize
                  height: iconSize
                  source: Qt.resolvedUrl("assets/" + overviewCard.modelData + ".svg")
                  sourceSize.width: iconSize * 2
                  sourceSize.height: iconSize * 2
                  fillMode: Image.PreserveAspectFit
                  smooth: true
                  mipmap: true
                }
              }

              Text {
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: root.t("provider." + overviewCard.modelData, overviewCard.modelData)
                color: Commons.Color.popups.text
                font.family: Style.font.family
                font.pixelSize: Style.font.body
                font.bold: true
              }

              Text {
                visible: root.providerMode(overviewCard.modelData) === "auto"
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: overviewCard.snap && overviewCard.snap.shownOnBar === false
                  ? root.t("overview.autoHidden", "Auto · hidden")
                  : root.t("overview.auto", "Auto")
                color: Commons.Color.popups.text
                opacity: 0.55
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }
            }

            Row {
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(6)

              Text {
                visible: overviewCard.snap !== null && overviewCard.snap.resetCredits !== null
                textFormat: Text.PlainText
                text: overviewCard.snap && overviewCard.snap.resetCredits
                  ? ("\u27F3" + overviewCard.snap.resetCredits.count
                    + (overviewCard.snap.resetCredits.expiryText ? " (" + overviewCard.snap.resetCredits.expiryText + ")" : ""))
                  : ""
                color: Commons.Color.popups.text
                opacity: 0.78
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }

              Text {
                visible: overviewCard.snap !== null && overviewCard.snap.stale === true
                textFormat: Text.PlainText
                text: root.t("overview.stale", "Stale")
                color: Commons.Color.urgent
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }
            }
          }

          UpdateLabel {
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
              readonly property bool isWeekly: String(modelData.label || "").toLowerCase().indexOf("week") !== -1
              readonly property var winPace: root.paceForWindow(overviewCard.snap, modelData.label)
              width: overviewCard.width
              height: 18

              Text {
                anchors.left: parent.left
                anchors.leftMargin: 23
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: winRow.modelData.label
                color: Commons.Color.popups.text
                opacity: 0.72
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }

              Row {
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                spacing: Style.space(6)

                Text {
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: winRow.modelData.left + "%"
                  color: winRow.modelData.color !== "" ? winRow.modelData.color : Commons.Color.popups.text
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body
                  font.bold: true
                }

                Text {
                  visible: winRow.modelData.resetText !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: "(" + winRow.modelData.resetText + ")"
                  color: winRow.modelData.resetColor !== "" ? winRow.modelData.resetColor : Commons.Color.popups.text
                  opacity: winRow.modelData.resetColor !== "" ? 1.0 : 0.7
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }

                MiniPaceGauge {
                  visible: winRow.winPace !== null
                  anchors.verticalCenter: parent.verticalCenter
                  pace: winRow.winPace
                }

                Text {
                  visible: text !== ""
                  width: Math.ceil(root.paceLabelMetrics.advanceWidth)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: root.paceLabel(winRow.modelData.left, winRow.winPace, winRow.isWeekly)
                  color: winRow.winPace ? winRow.winPace.color : (winRow.modelData.color || Commons.Color.popups.text)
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
            text: root.statusSummary(overviewCard.snap)
            color: Commons.Color.popups.text
            opacity: 0.68
            elide: Text.ElideRight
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
            onClicked: if (enabled) root.moveProvider(providerRow.modelData, -1)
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
            onClicked: if (enabled) root.moveProvider(providerRow.modelData, 1)
          }

          ChoiceButtons {
            cursorRow: providerRow.modelData
            anchors.verticalCenter: parent.verticalCenter
            current: providerRow.mode
            onChosen: value => root.setProviderMode(providerRow.modelData, value)
          }
        }
      }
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
          checked: root[optionRow.modelData.key]
        }

        onClicked: root.toggleSetting(optionRow.modelData.key, !optionSwitch.checked)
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
      current: root.sessionMode
      onChosen: value => root.setSessionMode(value)
    }

    ChoiceRow {
      id: numberChoices
      cursorRow: "numberMode"
      label: root.t("setting.numberMode", "Percentages")
      current: root.numberMode
      onChosen: value => root.setNumberMode(value)
    }

    ChoiceRow {
      id: countdownChoices
      cursorRow: "countdownMode"
      label: root.t("setting.countdownMode", "Reset countdowns")
      current: root.countdownMode
      onChosen: value => root.setCountdownMode(value)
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
      current: root.iconPosition
      onChosen: value => root.setIconPosition(value)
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
