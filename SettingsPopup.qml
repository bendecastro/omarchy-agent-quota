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
  property var palette: null
  yielding: root.inSignIn && root.signIn.stage === "running" && root.signIn.phase === "signin"
    && (root.signIn.url !== "" || root.signIn.code !== "")
    && !root.signIn.needsPaste && !root.signIn.checkingCode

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
  readonly property var orderedProviders: enabledProviders.concat(
    Settings.supportedProviders.filter(id => !enabledProviders.includes(id)))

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
        // Reserve the same middle column for Auto and Gauge.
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

  property var signIn: SignIn.initial()
  readonly property bool inSignIn: signIn.stage !== ""
  readonly property bool signInReady: signIn.code !== "" || signIn.url !== "" || signIn.needsPaste
  readonly property bool signInBusy: inSignIn && signIn.stage === "running" && signIn.phase !== "get"
    && (!signInReady || signIn.checkingCode)
  readonly property bool pasteLinkShown: inSignIn && signIn.stage === "running" && signIn.phase === "signin"
    && signInReady && signIn.provider === "claude" && !signIn.needsPaste && !signIn.checkingCode
  readonly property var signInActions: {
    if (!inSignIn) return []
    const list = []
    if (signIn.stage === "running" && signIn.phase === "signin") {
      if (pasteLinkShown) list.push("paste")
      if (signIn.url !== "" && !signIn.checkingCode) list.push("reopen")
    } else if (signIn.stage === "error") {
      list.push("retry")
    }
    return list
  }

  readonly property Process signInProcess: Process {
    id: signInProcess
    running: false
    stdinEnabled: true
    stdout: SplitParser { onRead: line => root.handleSignInLine(line) }
    onExited: root.signIn = SignIn.exited(root.signIn, root.t("signin.unfinished", "Sign-in did not finish. Try again."))
  }

  function startSignIn(provider, reauth) {
    const cmd = SignIn.command(provider, reauth)
    if (!cmd) return
    if (signInProcess.running) signInProcess.signal(15)
    signIn = SignIn.start(provider, reauth)
    signInProcess.command = cmd
    signInProcess.running = true
    resetCursor()
  }

  function cancelSignIn() {
    if (signInProcess.running) signInProcess.signal(15)
    signIn = SignIn.initial()
    resetCursor()
  }

  function handleSignInLine(line) {
    const res = SignIn.parseLine(signIn, line)
    const provider = signIn.provider
    signIn = res.state
    if (res.openUrl) Util.execArgv(SignIn.openUrlCommand(res.openUrl))
    else if (res.focusBrowser) Util.execArgv(SignIn.focusBrowserCommand())
    if (res.finished) {
      if (provider) refreshProvider(provider)
      setActiveTab("overview")
      resetCursor()
    }
  }

  function submitSignInCode(code) {
    if (!signInProcess.running || code.trim() === "") return
    signInProcess.write(code.trim() + "\n")
    signIn = SignIn.submitCode(signIn)
    keys.forceActiveFocus()
  }

  function openSignInPaste() {
    signIn = Object.assign({}, signIn, { phase: "signin", checkingCode: false, needsPaste: true })
  }

  function reopenSignInUrl() {
    const cmd = SignIn.openUrlCommand(signIn.url)
    if (cmd) Util.execArgv(cmd)
  }

  function runSetup(provider, snap) {
    startSignIn(provider, Card.setupAction(snap) === "reauth")
  }

  Component.onDestruction: {
    if (signInProcess.running) signInProcess.signal(15)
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
  property var cursor: ({ row: "header", action: activeTab === "settings" ? "overview" : "settings", goal: null })
  readonly property var cursorRows: PanelCursor.layout({
    activeTab: inSignIn ? "signin" : activeTab,
    shortcutAction, orderedProviders, enabledProviders, modeChoices,
    setupProviders: enabledProviders.filter(id => Card.setupAction(snapshotFor(id)) !== ""),
    signInActions,
    displayOptions: [],
    settings: [sessionChoices, detailChoices].map(group =>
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
    if (inSignIn) {
      navigate({ row: "header", action: "cancel" })
    } else {
      navigate({ row: "header", action: activeTab === "settings" ? "overview" : "settings" })
    }
  }

  onActiveTabChanged: resetCursor()

  focusTarget: keys

  PanelKeyCatcher {
    id: keys
    blocked: pasteField.visible && pasteField.activeFocus
    Connections {
      target: root
      function onOpenChanged() {
        if (root.open) {
          if (root.signIn.stage !== "running") root.signIn = SignIn.initial()
          root.resetCursor()
        }
      }
    }
    onMoveRequested: (dx, dy) => root.navigate({ dx, dy })
    onActivateRequested: if (root.cursorTarget && root.cursorTarget.enabled) root.cursorTarget.clicked()
    onTabRequested: if (!root.inSignIn) root.setActiveTab(root.activeTab === "overview" ? "settings" : "overview")
    onCloseRequested: if (root.inSignIn) root.cancelSignIn(); else root.close()
  }

  contentWidth: fittedContentWidth(Style.space(350))
  contentHeight: fittedContentHeight(column.implicitHeight)

  Column {
    id: column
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

        Image {
          readonly property int iconSize: root.signIn.provider ? Card.iconSize(root.signIn.provider) : 14
          anchors.verticalCenter: parent.verticalCenter
          width: iconSize
          height: iconSize
          source: root.signIn.provider ? Qt.resolvedUrl("assets/" + root.signIn.provider + ".svg") : ""
          sourceSize.width: iconSize * 2
          sourceSize.height: iconSize * 2
          fillMode: Image.PreserveAspectFit
          smooth: true
          mipmap: true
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
          text: root.signIn.stage === "error"
            ? root.t("signin.back", "Back")
            : root.t("signin.cancel", "Cancel")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.cancelSignIn()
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
        visible: root.signInBusy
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
            running: root.signInBusy && !Style.reduceMotion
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
        visible: root.signIn.stage === "running" && root.signIn.phase === "get"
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
        visible: root.signIn.stage === "running" && root.signIn.phase === "signin" && root.signInReady && !root.signIn.checkingCode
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
          visible: root.signIn.code !== ""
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
          visible: root.signIn.needsPaste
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
              function submit() { root.submitSignInCode(text); text = "" }
              Keys.onReturnPressed: event => { submit(); event.accepted = true }
              Keys.onEnterPressed: event => { submit(); event.accepted = true }
              Keys.onEscapePressed: event => { root.cancelSignIn(); event.accepted = true }
              onVisibleChanged: if (visible) forceActiveFocus()
              Connections {
                target: root
                function onSignInChanged() {
                  if (!root.signIn.needsPaste || root.signIn.stage !== "running") pasteField.text = ""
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
          visible: root.pasteLinkShown
          text: root.t("signin.pasteCodeLink", "Paste a code")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.openSignInPaste()
        }

        CursorButton {
          cursorRow: "signin:reopen"
          action: "reopen"
          visible: root.signIn.url !== "" && !root.signIn.checkingCode
          text: root.t("signin.reopenSignIn", "Open the sign-in page again")
          bordered: true
          fontSize: Style.font.caption
          horizontalPadding: Style.space(7)
          verticalPadding: Style.space(3)
          onClicked: root.reopenSignInUrl()
        }
      }

      Column {
        visible: root.signIn.stage === "error"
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
          onClicked: root.startSignIn(root.signIn.provider, root.signIn.reauth)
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
          readonly property var cardWindows: snap && !snap.error && Array.isArray(snap.windows) ? snap.windows : []
          readonly property var cardExtraLines: snap && !snap.error && Array.isArray(snap.extraLines) ? snap.extraLines : []
          readonly property bool isDegraded: !!(snap && (snap.stale || snap.failed))
          readonly property string setupKind: Card.setupAction(snap)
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
              isAuto: root.providerMode(overviewCard.modelData) === "auto"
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
            text: overviewCard.isDegraded
              ? Card.blocker(overviewCard.snap, overviewUpdate.age, root.t)
              : overviewCard.setupKind !== ""
                ? ""
                : overviewCard.cardWindows.length === 0
                  ? Card.statusSummary(overviewCard.snap, root.t)
                  : ""
            color: Commons.Color.popups.text
            opacity: 0.68
            wrapMode: Text.WordWrap
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }

          Item {
            visible: overviewCard.setupKind !== ""
            width: overviewCard.width
            height: setupButton.implicitHeight

            CursorButton {
              id: setupButton
              x: 23
              cursorRow: overviewCard.modelData + ":setup"
              action: "setup"
              bordered: true
              text: overviewCard.setupKind === "reauth"
                ? root.t("overview.signInAgain", "Sign in again")
                : root.t("overview.setupProvider", "Set up %1").arg(root.t("provider." + overviewCard.modelData, overviewCard.modelData))
              fontSize: Style.font.caption
              horizontalPadding: Style.space(7)
              verticalPadding: Style.space(3)
              onClicked: root.runSetup(overviewCard.modelData, overviewCard.snap)
            }
          }

          Repeater {
            model: overviewCard.cardWindows
            delegate: Item {
              id: winRow
              required property var modelData
              readonly property var winPace: Card.paceForWindow(overviewCard.snap, modelData)
              readonly property bool driver: Card.isDriver(overviewCard.snap, modelData, root.providerMode(overviewCard.modelData) === "auto")
              readonly property bool blocked: Card.isBlocked(overviewCard.snap, modelData)
              readonly property bool calmPercent: Card.isCalmPercent(overviewCard.snap, modelData, root.providerMode(overviewCard.modelData) === "auto")
              readonly property bool calmPace: !!(winPace && !winPace.color && !driver && !blocked)
              width: overviewCard.width
              height: 18
              opacity: overviewCard.isDegraded || winRow.blocked ? 0.6 : 1.0

              Text {
                anchors.left: parent.left
                anchors.leftMargin: 23
                y: (18 - height) / 2
                textFormat: Text.PlainText
                text: winRow.modelData.label
                color: Commons.Color.popups.text
                opacity: winRow.driver || winRow.blocked || overviewCard.isDegraded ? 1.0 : 0.72
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
                font.bold: winRow.driver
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
                  opacity: winRow.calmPercent && !winRow.blocked && !overviewCard.isDegraded ? 0.72 : 1.0
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body
                  font.bold: !winRow.calmPercent
                }

                Text {
                  visible: winRow.modelData.resetText !== ""
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: "(" + winRow.modelData.resetText + ")"
                  color: Commons.Color.popups.text
                  opacity: winRow.blocked || overviewCard.isDegraded ? 0.85 : 0.7
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }

                PaceGauge {
                  size: PaceGauge.Card
                  fallbackColor: Commons.Color.popups.text
                  visible: winRow.winPace !== null || winRow.blocked
                  opacity: winRow.winPace !== null ? (winRow.calmPace ? 0.72 : 1.0) : 0
                  anchors.verticalCenter: parent.verticalCenter
                  pace: winRow.winPace
                  palette: root.palette
                }

                Text {
                  visible: text !== "" || (overviewCard.isDegraded && overviewCard.cardWindows.some(w => w.left === 0))
                  width: Math.ceil(root.paceLabelMetrics.advanceWidth)
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: Pace.label(winRow.modelData.left, winRow.winPace, root.t, winRow.blocked)
                  color: Pace.color(winRow.winPace ? winRow.winPace.color : winRow.modelData.color, Commons.Color, Commons.Color.popups.text, root.palette)
                  opacity: winRow.calmPace ? 0.72 : 1.0
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }
              }
            }
          }

          Repeater {
            model: overviewCard.cardExtraLines
            delegate: Text {
              required property string modelData
              readonly property bool exhausted: /— 0% left\b/.test(modelData)
              width: overviewCard.width
              leftPadding: 23
              textFormat: Text.PlainText
              text: modelData
              color: exhausted ? Commons.Color.urgent : Commons.Color.popups.text
              opacity: overviewCard.isDegraded ? 0.6 : exhausted ? 1.0 : 0.65
              elide: Text.ElideRight
              font.family: Style.font.family
              font.pixelSize: Style.font.caption
            }
          }

          PanelSeparator {
            visible: overviewCard.index < root.enabledProviders.length - 1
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

    Column {
      id: settingsTab
      visible: !root.inSignIn && root.activeTab === "settings"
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

    PanelSeparator {}

    PanelSectionHeader {
      text: root.t("section.display", "Display")
    }

    ChoiceRow {
      id: sessionChoices
      cursorRow: "sessionMode"
      label: root.t("setting.sessionMode", "5-hour window")
      choices: [
        { value: "full", text: root.t("session.full", "Full") },
        { value: "bar", text: root.t("session.bar", "Gauge") },
        { value: "off", text: root.t("session.off", "Off") }
      ]
      current: root.preferences.sessionMode
      onChosen: value => root.change("sessionMode", value)
    }

    ChoiceRow {
      id: detailChoices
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
