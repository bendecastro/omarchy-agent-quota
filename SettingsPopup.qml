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
import "SignIn.js" as SignIn

KeyboardPanel {
  id: root

  property var strings: null
  property string activeTab: "overview"
  property bool refreshing: false
  property var refreshFeedback: ({})
  property var providerSnapshots: ({})
  property var preferences: Settings.read()
  property var settingsIssue: null
  property var palette: null
  yielding: root.signInView.yielding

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
  signal refreshProvider(string provider)

  readonly property var enabledProviders: preferences.providers
  readonly property var orderedProviders: preferences.providerOrder

  readonly property var modeChoices: [
    { value: "on", text: root.t("mode.on", "On") },
    { value: "auto", text: root.t("mode.auto", "Auto") },
    { value: "off", text: root.t("mode.off", "Off") }
  ]
  readonly property var providerChoices: [modeChoices[0],
    { value: "auto", text: modeChoices[1].text, tooltip: root.t("mode.autoHint", "Show when there's something to act on.") },
    { value: "quiet", text: root.t("mode.quiet", "Quiet"),
      tooltip: root.t("mode.quietHint", "Show only when running out after recent use,\nor about to waste a lot on the week's last day.\nA running drain still shows.") }, modeChoices[2]]
  readonly property var sessionChoices: [
    { value: "full", text: root.t("session.full", "Full") },
    { value: "bar", text: root.t("session.bar", "Gauge") },
    { value: "off", text: root.t("session.off", "Off") }
  ]

  component CursorButton: Button {
    id: control
    required property string cursorRow
    required property string action
    // A replacement delegate can complete before the old one is destroyed. Prefer the new one.
    Component.onCompleted: root.cursorButtons = [control, ...root.cursorButtons]
    Component.onDestruction: root.cursorButtons = root.cursorButtons.filter(button => button !== control)
    hasCursor: root.cursorTarget === control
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
    spacing: Style.space(choices.length === 4 ? 4 : 6)

    Repeater {
      model: buttons.choices
      delegate: CursorButton {
        cursorRow: buttons.cursorRow
        action: modelData.value
        required property int index
        required property var modelData
        text: modelData.text
        tooltipText: modelData.tooltip || ""
        bordered: true
        selected: buttons.current === modelData.value
        fontSize: Style.font.caption
        horizontalPadding: Style.space(6)
        verticalPadding: Style.space(4)
        // Reserve the same middle column for Auto and Gauge.
        width: Style.space(buttons.choices.length === 4 ? [32, 46, 54, 38][index] : index === 1 ? 68 : 38)
        onClicked: buttons.chosen(modelData.value)
      }
    }
  }

  component ChoiceRow: Item {
    id: choiceRow
    required property string label
    required property string cursorRow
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

    Text {
      visible: choiceRow.current === ""
      anchors.right: controls.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      text: root.t("setting.mixed", "mixed")
      color: Commons.Color.popups.text
      opacity: 0.65
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }

    ChoiceButtons {
      id: controls
      cursorRow: choiceRow.cursorRow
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

  property var signIn: SignIn.initial()
  readonly property var signInView: SignIn.view(signIn)
  readonly property bool inSignIn: signInView.active

  signal signInAction(string kind, var payload)

  function runSetup(provider, snap) {
    signInAction("start", { provider, reauth: Card.setupAction(snap) === "reauth" })
  }

  onInSignInChanged: resetCursor(cursorActive)

  readonly property TextMetrics paceLabelMetrics: TextMetrics {
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
    text: root.t("overview.tokenmaxxing", "Tokenmaxxing")
  }

  property bool cursorActive: false
  property var cursorButtons: []
  property var cursor: ({ row: "header", action: activeTab === "settings" ? "overview" : "settings", goal: null })
  readonly property var cursorRows: PanelCursor.layout({
    activeTab: inSignIn ? "signin" : activeTab,
    shortcutAction, orderedProviders, enabledProviders, modeChoices: providerChoices,
    setupProviders: enabledProviders.filter(id => Card.setupAction(snapshotFor(id)) !== ""),
    signInActions: signInView.actions,
    settings: [{ row: "sessionMode", choices: sessionChoices }, { row: "detailMode", choices: modeChoices }]
  })
  readonly property var cursorItem: PanelCursor.target(cursorRows, cursor.row, cursor.action)
  readonly property Item cursorTarget: cursorActive && cursorItem ? buttonFor(cursorItem) : null
  onCursorItemChanged: if (!cursorItem) cursorActive = false

  function buttonFor(item) {
    return cursorButtons.find(button => button && button.cursorRow === item.row && button.action === item.action) || null
  }

  function centerX(item) {
    var button = buttonFor(item)
    return button ? button.mapToItem(headerControls, button.width / 2, 0).x : NaN
  }

  function navigate(key) {
    if (key.row === undefined && !cursorTarget) {
      resetCursor()
      cursorActive = true
      return
    }
    cursor = PanelCursor.next({ rows: cursorRows, cursor, centerX }, key)
    cursorActive = true
  }

  function pointCursor(control) {
    navigate({ row: control.cursorRow, action: control.action })
  }

  function resetCursor(active = false) {
    cursor = { row: "header", action: inSignIn ? "cancel" : activeTab === "settings" ? "overview" : "settings", goal: null }
    cursorActive = active
  }

  onActiveTabChanged: resetCursor(cursorActive)

  focusTarget: keys

  PanelKeyCatcher {
    id: keys
    blocked: pasteField.visible && pasteField.activeFocus
    Connections {
      target: root
      function onOpenChanged() {
        if (root.open) {
          if (root.signInView.showError) root.signInAction("clearError", {})
          root.resetCursor()
          pointer.lastSpot = Qt.point(-1, -1)
        }
      }
    }
    onMoveRequested: (dx, dy) => root.navigate({ dx, dy })
    onActivateRequested: if (root.cursorTarget && root.cursorTarget.enabled) root.cursorTarget.clicked()
    onTabRequested: if (!root.inSignIn) root.setActiveTab(root.activeTab === "overview" ? "settings" : "overview")
    onCloseRequested: if (root.inSignIn) root.signInAction("cancel", {}); else root.close()
  }

  contentWidth: fittedContentWidth(Style.space(350))
  contentHeight: fittedContentHeight(column.implicitHeight)

  Column {
    id: column
    HoverHandler {
      id: pointer
      property point lastSpot: Qt.point(-1, -1)
      onPointChanged: {
        const spot = point.scenePosition
        if (spot.x === lastSpot.x && spot.y === lastSpot.y) return
        const first = lastSpot.x < 0
        lastSpot = spot
        if (first || !hovered) return
        for (const button of root.cursorButtons) {
          if (button && button.visible && button.enabled && button.contains(button.mapFromItem(null, spot))) {
            root.pointCursor(button)
            break
          }
        }
      }
    }
    width: parent.width
    spacing: Style.space(8)

    Item {
      width: parent.width
      height: Math.max(titleText.implicitHeight, signInHeader.implicitHeight, headerControls.implicitHeight)

      Text {
        id: titleText
        visible: !root.inSignIn
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: root.activeTab === "settings" ? root.t("tab.settings", "Settings") : root.t("title", "Agent Quota")
        color: Commons.Color.popups.text
        font.family: Style.font.family
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }

      Row {
        id: signInHeader
        visible: root.inSignIn
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(8)

        ProviderIcon {
          provider: root.signIn.provider || ""
          anchors.verticalCenter: parent.verticalCenter
        }

        Column {
          anchors.verticalCenter: parent.verticalCenter
          spacing: 1

          Text {
            textFormat: Text.PlainText
            text: root.signIn.provider ? root.t("provider." + root.signIn.provider, root.signIn.provider) : ""
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.subtitle
            font.bold: true
          }

          Text {
            textFormat: Text.PlainText
            text: root.signIn.reauth
              ? root.t("signin.signingInAgain", "Signing in again")
              : root.t("signin.settingUp", "Setting up")
            color: Commons.Color.popups.text
            opacity: 0.65
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
        }
      }

      Row {
        id: headerControls
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(4)

        CursorButton {
          cursorRow: "header"
          action: "cancel"
          visible: root.inSignIn
          text: root.signInView.showError
            ? root.t("signin.back", "Back")
            : root.t("signin.cancel", "Cancel")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.signInAction("cancel", {})
        }

        CursorButton {
          cursorRow: "header"
          action: "refresh"
          id: refreshButton
          visible: !root.inSignIn
          enabled: root.enabledProviders.length > 0
          opacity: enabled ? 1 : 0.35
          readonly property var results: Object.values(root.refreshFeedback)
          width: height + Style.space(4)
          height: overviewButton.implicitHeight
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
          bordered: false
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.refreshAll()
        }

        CursorButton {
          cursorRow: "header"
          id: settingsIconButton
          action: "settings"
          visible: !root.inSignIn && root.activeTab === "overview"
          iconText: "\uf013"
          iconSize: Style.font.body
          bordered: false
          width: refreshButton.width
          height: refreshButton.height
          tooltipText: root.t("tab.settings", "Settings")
          fontSize: Style.font.caption
          horizontalPadding: Style.space(6)
          verticalPadding: Style.space(3)
          onClicked: root.setActiveTab("settings")
        }

        CursorButton {
          cursorRow: "header"
          id: overviewButton
          action: "overview"
          visible: !root.inSignIn && root.activeTab === "settings"
          text: root.t("tab.overview", "Overview")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.setActiveTab("overview")
        }
      }
    }

    PanelSeparator {}

    Column {
      id: signInTab
      visible: root.inSignIn
      width: parent.width
      spacing: Style.space(10)

      Row {
        visible: root.signInView.busy
        width: parent.width
        spacing: Style.space(8)

        Text {
          id: signInSpinner
          anchors.verticalCenter: parent.verticalCenter
          text: "\uf021"
          color: Commons.Color.accent
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          opacity: Style.reduceMotion ? 0.65 : 1
          RotationAnimator on rotation {
            from: 0
            to: 360
            duration: Style.duration(900)
            running: root.signInView.busy && !Style.reduceMotion
            loops: Animation.Infinite
          }
        }

        Text {
          width: Math.max(0, parent.width - signInSpinner.implicitWidth - parent.spacing)
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: root.signIn.checkingCode
            ? root.t("signin.checkingCode", "Checking code…")
            : root.signIn.phase === "signin"
              ? root.t("signin.openingPage", "Opening sign-in page…")
              : (root.signIn.status || root.t("signin.starting", "Starting sign-in…"))
          color: Commons.Color.popups.text
          opacity: 0.85
          wrapMode: Text.WordWrap
          font.family: Style.font.family
          font.pixelSize: Style.font.body
        }
      }

      Column {
        visible: root.signInView.showDownload
        width: parent.width
        spacing: Style.space(6)

        Text {
          width: parent.width
          textFormat: Text.PlainText
          text: root.signIn.status || root.t("signin.starting", "Starting sign-in…")
          color: Commons.Color.popups.text
          opacity: 0.72
          wrapMode: Text.WordWrap
          font.family: Style.font.family
          font.pixelSize: Style.font.body
        }

        Rectangle {
          width: parent.width
          height: Style.space(6)
          radius: height / 2
          color: Qt.alpha(Commons.Color.popups.text, 0.16)

          Rectangle {
            width: Math.max(parent.height, parent.width * root.signIn.progress)
            height: parent.height
            radius: height / 2
            color: Commons.Color.accent
          }
        }
      }

      Column {
        visible: root.signInView.showBrowser
        width: parent.width
        spacing: Style.space(10)

        Text {
          width: parent.width
          textFormat: Text.PlainText
          text: root.t("signin.loginBrowser", "Log in through your browser")
          color: Commons.Color.popups.text
          wrapMode: Text.WordWrap
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          font.bold: true
        }

        Column {
          visible: root.signInView.showCode
          width: parent.width
          spacing: Style.space(4)

          Text {
            textFormat: Text.PlainText
            text: root.t("signin.confirmCode", "Confirm this code in your browser")
            color: Commons.Color.popups.text
            opacity: 0.68
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Text {
            textFormat: Text.PlainText
            text: root.signIn.code
            color: Commons.Color.accent
            font.family: Style.font.family
            font.pixelSize: Style.font.display
            font.bold: true
            font.letterSpacing: 2
          }
        }

        Column {
          visible: root.signInView.showPaste
          width: parent.width
          spacing: Style.space(6)

          Text {
            width: parent.width
            textFormat: Text.PlainText
            text: root.signIn.pasteHint || root.t("signin.pasteCode", "Paste the code from your browser")
            color: Commons.Color.popups.text
            opacity: 0.68
            wrapMode: Text.WordWrap
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Row {
            width: parent.width
            spacing: Style.space(6)

            TextField {
              id: pasteField
              width: Math.max(0, parent.width - pasteSubmit.implicitWidth - parent.spacing)
              placeholderText: root.t("signin.placeholderCode", "Paste code")
              password: true
              foreground: Commons.Color.popups.text
              font.family: Style.font.family
              font.pixelSize: Style.font.body
              function submit() { root.signInAction("submitCode", { code: text }); text = ""; keys.forceActiveFocus() }
              Keys.onReturnPressed: event => { submit(); event.accepted = true }
              Keys.onEnterPressed: event => { submit(); event.accepted = true }
              Keys.onEscapePressed: event => { root.signInAction("cancel", {}); event.accepted = true }
              onVisibleChanged: if (visible) forceActiveFocus()
              Connections {
                target: root
                function onSignInViewChanged() {
                  if (!root.signInView.showPaste) pasteField.text = ""
                }
              }
            }

            Button {
              id: pasteSubmit
              text: root.t("signin.submit", "Submit")
              bordered: true
              enabled: pasteField.text.trim() !== ""
              fontSize: Style.font.caption
              horizontalPadding: Style.space(8)
              verticalPadding: Style.space(4)
              onClicked: pasteField.submit()
            }
          }
        }

        CursorButton {
          cursorRow: "signin:paste"
          action: "paste"
          visible: root.signInView.showPasteLink
          text: root.t("signin.pasteCodeLink", "Paste a code")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.signInAction("openPaste", {})
        }

        CursorButton {
          cursorRow: "signin:reopen"
          action: "reopen"
          visible: root.signInView.showReopen
          text: root.t("signin.reopenSignIn", "Open the sign-in page again")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.signInAction("reopenUrl", {})
        }
      }

      Column {
        visible: root.signInView.showError
        width: parent.width
        spacing: Style.space(8)

        Text {
          width: parent.width
          textFormat: Text.PlainText
          text: root.signIn.error || root.t("signin.unfinished", "Sign-in did not finish. Try again.")
          color: Commons.Color.urgent
          wrapMode: Text.WordWrap
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }

        CursorButton {
          cursorRow: "signin:retry"
          action: "retry"
          text: root.t("signin.tryAgain", "Try again")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.signInAction("start", { provider: root.signIn.provider, reauth: root.signIn.reauth })
        }
      }
    }

    Column {
      id: overviewTab
      visible: !root.inSignIn && root.activeTab === "overview"
      width: parent.width
      spacing: Style.space(8)

      Repeater {
        model: root.enabledProviders
        delegate: Column {
          id: overviewCard
          required property int index
          required property string modelData
          readonly property var snap: root.snapshotFor(modelData)
          readonly property var card: {
            const s = root.strings
            return Card.present(overviewCard.snap, {
              providerMode: Settings.providerMode(root.preferences, overviewCard.modelData),
              overview: true,
              age: overviewUpdate.age,
              t: (key, fallback) => s ? s.t(key) : fallback,
              paceLabel: Pace.label
            })
          }
          width: overviewTab.width
          spacing: Style.space(4)

          TapHandler {
            acceptedButtons: Qt.MiddleButton
            onTapped: root.refreshProvider(overviewCard.modelData)
          }

          Item {
            width: overviewCard.width
            height: Math.max(headerItem.implicitHeight, providerRefresh.implicitHeight)

            ProviderHeader {
              id: headerItem
              anchors.left: parent.left
              anchors.right: providerRefresh.left
              anchors.rightMargin: Style.space(4)
              anchors.verticalCenter: parent.verticalCenter
              provider: overviewCard.modelData
              snapshot: overviewCard.snap
              providerMode: Settings.providerMode(root.preferences, overviewCard.modelData)
              overview: true
              translate: root.t
            }

            CursorButton {
              id: providerRefresh
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              cursorRow: overviewCard.modelData
              action: "refresh"
              bordered: false
              iconText: "\uf021"
              iconSize: Style.font.caption
              horizontalPadding: Style.space(4)
              verticalPadding: Style.space(2)
              tooltipText: root.t("refreshProvider", "Refresh %1").arg(root.t("provider." + overviewCard.modelData, overviewCard.modelData))
              opacity: providerRefresh.hot || (overviewCard.snap && (overviewCard.snap.stale || overviewCard.snap.failed)) ? 1.0 : 0.35
              onClicked: root.refreshProvider(overviewCard.modelData)
            }
          }

          UpdateLabel {
            id: overviewUpdate
            leftPadding: 23
            strings: root.strings
            snapshot: overviewCard.snap
            feedback: root.refreshFeedback
            provider: overviewCard.modelData
          }

          Text {
            visible: text !== ""
            width: overviewCard.width
            leftPadding: 23
            textFormat: Text.PlainText
            text: overviewCard.card.summaryText
            color: Commons.Color.popups.text
            opacity: 0.68
            wrapMode: Text.WordWrap
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Item {
            visible: overviewCard.card.setupAction !== ""
            width: overviewCard.width
            height: setupButton.implicitHeight

            CursorButton {
              id: setupButton
              x: 23
              cursorRow: overviewCard.modelData + ":setup"
              action: "setup"
              bordered: true
              text: overviewCard.card.setupAction === "reauth"
                ? root.t("overview.signInAgain", "Sign in again")
                : root.t("overview.setupProvider", "Set up %1").arg(root.t("provider." + overviewCard.modelData, overviewCard.modelData))
              fontSize: Style.font.caption
              horizontalPadding: Style.space(7)
              verticalPadding: Style.space(3)
              onClicked: root.runSetup(overviewCard.modelData, overviewCard.snap)
            }
          }

          Repeater {
            model: overviewCard.card.rows
            delegate: Item {
              id: winRow
              required property var modelData
              width: overviewCard.width
              height: 18
              opacity: winRow.modelData.dimmed ? 0.6 : 1.0

              Text {
                anchors.left: parent.left
                anchors.leftMargin: 23
                y: (18 - height) / 2
                textFormat: Text.PlainText
                text: winRow.modelData.label
                color: Commons.Color.popups.text
                opacity: winRow.modelData.labelOpacity
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
                font.bold: winRow.modelData.labelBold
              }

              Row {
                anchors.right: parent.right
                y: (18 - height) / 2
                spacing: Style.space(6)

                Text {
                  visible: text !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: winRow.modelData.leftIcon || ""
                  color: Pace.color(winRow.modelData.percentColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
                  opacity: winRow.modelData.percentOpacity
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body + Card.ICON_GROW
                }

                Text {
                  visible: text !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: winRow.modelData.leftText
                  color: Pace.color(winRow.modelData.percentColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
                  opacity: winRow.modelData.percentOpacity
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body
                  font.bold: winRow.modelData.percentBold
                }

                Text {
                  visible: winRow.modelData.resetText !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: "(" + winRow.modelData.resetText + ")"
                  color: Pace.color(winRow.modelData.resetColorRole, Commons.Color)
                  opacity: winRow.modelData.resetOpacity
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }

                PaceGauge {
                  size: PaceGauge.Card
                  fallbackColor: Commons.Color.popups.text
                  visible: winRow.modelData.paceVisible
                  opacity: winRow.modelData.paceGaugeOpacity
                  anchors.verticalCenter: parent.verticalCenter
                  pace: winRow.modelData.pace
                  gaugePalette: root.palette
                }

                Text {
                  visible: winRow.modelData.paceLabelVisible
                  width: Math.ceil(root.paceLabelMetrics.advanceWidth)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: winRow.modelData.paceLabel
                  color: Pace.color(winRow.modelData.paceColorRole, Commons.Color, Commons.Color.popups.text, root.palette)
                  opacity: winRow.modelData.paceLabelOpacity
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }
              }
            }
          }

          Repeater {
            model: overviewCard.card.extraLines
            delegate: Text {
              required property var modelData
              width: overviewCard.width
              leftPadding: 23
              textFormat: Text.PlainText
              text: modelData.text
              color: modelData.colorRole === "urgent" ? Commons.Color.urgent : Commons.Color.popups.text
              opacity: modelData.opacity
              elide: Text.ElideRight
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }
          }

          // Provider divider: 10 px above (card spacing 4 + 6) and 15 px below (tab spacing 8 + 7),
          // against 4 px between rows, so the divider closes a provider and the next one starts clear.
          Item {
            visible: overviewCard.index < root.enabledProviders.length - 1
            width: overviewCard.width
            height: Style.space(6) + 1 + Style.space(7)

            PanelSeparator {
              y: Style.space(6)
            }
          }
        }
      }

      Column {
        visible: root.enabledProviders.length === 0
        width: overviewTab.width
        spacing: Style.space(8)

        Text {
          width: parent.width
          textFormat: Text.PlainText
          text: root.t("overview.noProviders", "No providers enabled. Choose providers in Settings to track your AI quotas.")
          wrapMode: Text.WordWrap
          color: Commons.Color.popups.text
          opacity: 0.72
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }

        CursorButton {
          cursorRow: "emptySettings"
          action: "settings"
          bordered: true
          text: root.t("overview.openSettings", "Open Settings")
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(4)
          onClicked: root.setActiveTab("settings")
        }
      }
    }

    // Built when Settings is first shown, then kept: most openings only show Overview.
    Loader {
      // Not `visible`, which is also false while a parent is hidden.
      readonly property bool shown: !root.inSignIn && root.activeTab === "settings"
      active: shown || item !== null
      visible: shown
      width: parent.width
      sourceComponent: Component {
        Column {
          id: settingsTab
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
              readonly property string mode: Settings.providerMode(root.preferences, modelData)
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

                  ProviderIcon {
                    provider: providerRow.modelData
                    anchors.centerIn: parent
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
                  choices: root.providerChoices
                  current: providerRow.mode
                  onChosen: value => root.change("providerMode", { id: providerRow.modelData, mode: value })
                }
              }
            }
          }

          PanelSeparator {}

          PanelSectionHeader {
            text: root.t("section.display", "Display")
          }

          ChoiceRow {
            cursorRow: "sessionMode"
            label: root.t("setting.sessionMode", "5-hour window")
            choices: root.sessionChoices
            current: root.preferences.sessionMode
            onChosen: value => root.change("sessionMode", value)
          }

          ChoiceRow {
            cursorRow: "detailMode"
            label: root.t("setting.detailMode", "Bar details")
            current: root.preferences.numberMode === root.preferences.countdownMode ? root.preferences.numberMode : ""
            onChosen: value => root.change("detailMode", value)
          }

          PanelSeparator {}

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

          Text {
            visible: !!root.settingsIssue
            width: settingsTab.width
            text: !root.settingsIssue ? ""
              : root.settingsIssue.unsaved ? root.t("settingsUnsaved", "Not changed: the settings file can't be saved")
              : root.t("settingsIssue", "Line %1 not understood: %2").arg(root.settingsIssue.line).arg(root.settingsIssue.text)
            textFormat: Text.PlainText
            elide: Text.ElideRight
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.body
          }

          CursorButton {
            cursorRow: "editSettingsFile"
            action: "edit"
            width: settingsTab.width
            bordered: true
            text: root.t("editSettingsFile", "Edit settings file")
            onClicked: {
              Util.execArgv(Settings.editSettingsCommand(Quickshell.env("XDG_CONFIG_HOME"), Quickshell.env("HOME")))
              root.close()
            }
          }
        }
      }
    }
  }
}
