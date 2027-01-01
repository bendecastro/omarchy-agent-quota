import QtQuick
import Quickshell
import "Settings.js" as Settings
import "Usage.js" as Usage
import "Visibility.js" as Visibility
import "Labels.js" as Labels

SettingsPopup {
  id: panel
  open: true
  framed: true
  activeTab: "overview"
  palette: themeColors.palette
  readonly property ThemeColors themeColors: ThemeColors {}
  strings: QtObject {
    function t(key, fallback) {
      return Object.prototype.hasOwnProperty.call(Labels.labels, key) ? Labels.labels[key] : (fallback !== undefined ? fallback : key)
    }
  }

  property int index: 0
  readonly property var cases: [
    "overview",
    "overview-drain",
    "overview-stale",
    "overview-paused",
    "overview-weekly-cooked",
    "overview-setup",
    "overview-signin-waiting",
    "overview-signin",
    "overview-empty",
    "settings",
    "settings-focus",
    "overview-focus"
  ]
  readonly property string scenario: cases[index]

  function makeSnap(provider, opts) {
    const now = Date.now()
    const after = minutes => new Date(now + minutes * 60000).toISOString()
    const snap = Usage.snapshot(provider, {
      schemaVersion: 1,
      usageStatusText: opts.paused ? "Limits paused" : "",
      ready: true,
      tierLabel: opts.plan || "Plus",
      limitsFetchedAt: now - (opts.ageMinutes !== undefined ? opts.ageMinutes : 3) * 60000,
      resetCredits: opts.credits ? { available: opts.credits, nextExpiresAt: after(opts.creditsExpiryMinutes || 720) } : null,
      limits: opts.limits || [
        { label: "5-hour", percent: opts.sessionUsed !== undefined ? opts.sessionUsed : 0.42, resetsAt: after(opts.sessionMinutes || 180) },
        { label: "Weekly", percent: opts.weeklyUsed !== undefined ? opts.weeklyUsed : 0.35, resetsAt: after(opts.weeklyMinutes || 4 * 1440) }
      ]
    }, now)
    if (opts.authHelpText) snap.authHelpText = opts.authHelpText
    const refreshHistory = opts.paused ? { claude: { renewalFailures: 2 } } : {}
    if (opts.failed) {
      refreshHistory[Usage.agentId(provider)] = { failed: true, fetchedAt: snap.limitsFetchedAt, failures: 2 }
    }
    const drains = opts.drain ? Usage.drainsFromText(JSON.stringify({ [provider]: {
      state: opts.drain, until: after(1440), reset: after(opts.drain === "running" ? 1020 : -1)
    } }), now) : {}
    return Visibility.publish(
      provider,
      snap,
      {
        renewGrok: false,
        quietProviders: opts.quiet ? [provider] : [],
        autoMode: !!opts.autoMode,
        sessionMode: "full",
        numberMode: "auto",
        countdownMode: "auto"
      },
      { drains, refreshHistory: refreshHistory, agentId: Usage.agentId },
      now
    )
  }

  function applyScenario(name) {
    shortcutRecords = "SUPER + SHIFT + Q  → Quota\texec\tomarchy-shell shell toggle bc.agent-quota"
    refreshFeedback = ({})
    refreshing = false

    if (name !== "overview-signin" && name !== "overview-signin-waiting") {
      signIn = ({
        provider: "", reauth: false, stage: "", phase: "", status: "", progress: 0,
        code: "", url: "", needsPaste: false, pasteHint: "", checkingCode: false, error: ""
      })
    }
    if (name === "overview" || name === "overview-drain" || name === "overview-focus") {
      activeTab = "overview"
      preferences = Settings.parse("codex=auto\nclaude=on\ngemini=quiet\ngrok=off\nmuse=off").preferences
      providerSnapshots = {
        codex: makeSnap("codex", {
          drain: name === "overview-drain" ? "running" : "",
          autoMode: true, plan: "Plus", ageMinutes: 3,
          sessionUsed: 0.42, sessionMinutes: 35,
          weeklyUsed: 0.35, weeklyMinutes: 4 * 1440
        }),
        claude: makeSnap("claude", {
          autoMode: false, plan: "Max", ageMinutes: 3,
          drain: name === "overview-drain" ? "offered" : "",
          credits: 2, creditsExpiryMinutes: 720,
          sessionUsed: 0.18, sessionMinutes: 195,
          weeklyUsed: 0.12, weeklyMinutes: 5 * 1440
        }),
        gemini: makeSnap("gemini", {
          quiet: true, plan: "Pro", ageMinutes: 4,
          sessionUsed: 0.85, sessionMinutes: 45,
          weeklyUsed: 0.62, weeklyMinutes: 2 * 1440
        })
      }
      if (name === "overview-focus") {
        panel.navigate({ row: "codex", action: "refresh" })
      } else {
        panel.resetCursor()
      }
    } else if (name === "overview-paused") {
      activeTab = "overview"
      preferences = Settings.read({ providers: ["claude", "grok"] })
      providerSnapshots = {
        claude: makeSnap("claude", { autoMode: true, paused: true, ageMinutes: 90 }),
        grok: makeSnap("grok", { autoMode: true, paused: true, limits: [] })
      }
      panel.resetCursor()
    } else if (name === "overview-stale") {
      activeTab = "overview"
      preferences = Settings.read({
        providers: ["codex", "claude", "gemini"],
        autoProviders: ["codex", "claude"]
      })
      providerSnapshots = {
        codex: makeSnap("codex", {
          autoMode: true, plan: "Plus", ageMinutes: 90,
          sessionUsed: 0.42, sessionMinutes: 180,
          weeklyUsed: 0.35, weeklyMinutes: 4 * 1440
        }),
        claude: makeSnap("claude", {
          autoMode: true, plan: "Max", ageMinutes: 12,
          failed: true,
          authHelpText: "Open Claude to refresh your session.",
          limits: [
            { label: "5-hour", percent: 0.17, resetsAt: new Date(Date.now() + 212 * 60000).toISOString() },
            { label: "Weekly", percent: 1.0, resetsAt: new Date(Date.now() + 442 * 60000).toISOString() }
          ]
        }),
        gemini: makeSnap("gemini", {
          autoMode: false, plan: "Pro", ageMinutes: 2,
          sessionUsed: 0.30, sessionMinutes: 210,
          weeklyUsed: 0.40, weeklyMinutes: 3 * 1440
        })
      }
      panel.resetCursor()
    } else if (name === "overview-weekly-cooked") {
      activeTab = "overview"
      preferences = Settings.read({
        providers: ["claude", "codex", "gemini"],
        autoProviders: ["claude", "gemini"]
      })
      providerSnapshots = {
        claude: makeSnap("claude", {
          autoMode: true, plan: "Max", ageMinutes: 3,
          limits: [
            { label: "5-hour", percent: 0.17, resetsAt: new Date(Date.now() + 212 * 60000).toISOString() },
            { label: "Weekly", percent: 1.0, resetsAt: new Date(Date.now() + 442 * 60000).toISOString() },
            { label: "Fable Weekly", percent: 0.74, resetsAt: new Date(Date.now() + 442 * 60000).toISOString() }
          ]
        }),
        codex: makeSnap("codex", {
          autoMode: false, plan: "Plus", ageMinutes: 2,
          limits: [
            { label: "5-hour", percent: 0.85, resetsAt: new Date(Date.now() + 180 * 60000).toISOString() },
            { label: "Weekly", percent: 1.0, resetsAt: new Date(Date.now() + 1440 * 60000).toISOString() },
            { label: "Spark Weekly", percent: 1.0, resetsAt: new Date(Date.now() + 1440 * 60000).toISOString() }
          ]
        }),
        gemini: makeSnap("gemini", {
          autoMode: true, plan: "Pro", ageMinutes: 4,
          sessionUsed: 0.42, sessionMinutes: 180,
          weeklyUsed: 0.35, weeklyMinutes: 4 * 1440
        })
      }
      panel.resetCursor()
    } else if (name === "overview-setup") {
      activeTab = "overview"
      preferences = Settings.read({
        providers: ["claude", "grok", "muse"],
        autoProviders: ["claude", "grok", "muse"]
      })
      const now = Date.now()
      const setupSettings = { autoMode: true, sessionMode: "full", numberMode: "auto", countdownMode: "auto" }
      const pubState = { refreshHistory: {}, agentId: Usage.agentId }
      const grokSnap = Visibility.publish("grok", Usage.snapshot("grok", {
        schemaVersion: 1, ready: true, limitsFetchedAt: now, limits: [],
        usageStatusText: "Sign-in expired",
        authHelpText: "Grok's saved sign-in expired. Start Grok to refresh it."
      }, now), setupSettings, pubState, now)
      const museSnap = Visibility.publish("muse", Usage.snapshot("muse", null, now), setupSettings, pubState, now)
      providerSnapshots = {
        claude: makeSnap("claude", {
          autoMode: true, plan: "Max", ageMinutes: 3,
          sessionUsed: 0.30, sessionMinutes: 180,
          weeklyUsed: 0.40, weeklyMinutes: 4 * 1440
        }),
        grok: grokSnap,
        muse: museSnap
      }
      panel.resetCursor()
    } else if (name === "overview-signin-waiting") {
      activeTab = "overview"
      preferences = Settings.read({
        providers: ["claude", "grok", "muse"],
        autoProviders: ["claude", "grok", "muse"]
      })
      providerSnapshots = ({})
      signIn = {
        provider: "grok", reauth: true, stage: "running", phase: "signin",
        status: "Sign in to Grok again in the browser window that opens.", progress: 0,
        code: "", url: "",
        needsPaste: false, pasteHint: "", checkingCode: false, error: ""
      }
      panel.resetCursor()
    } else if (name === "overview-signin") {
      activeTab = "overview"
      preferences = Settings.read({
        providers: ["claude", "grok", "muse"],
        autoProviders: ["claude", "grok", "muse"]
      })
      providerSnapshots = ({})
      signIn = {
        provider: "grok", reauth: true, stage: "running", phase: "signin",
        status: "Sign in through your browser", progress: 0,
        code: "6B2N-EYT2", url: "https://accounts.x.ai/activate",
        needsPaste: false, pasteHint: "", checkingCode: false, error: ""
      }
      panel.resetCursor()
    } else if (name === "overview-empty") {
      activeTab = "overview"
      preferences = Settings.read({ providers: [], autoProviders: [] })
      providerSnapshots = ({})
      panel.resetCursor()
    } else if (name === "settings" || name === "settings-focus") {
      activeTab = "settings"
      preferences = Settings.parse("codex=auto\nclaude=off\ngemini=quiet\ngrok=on\nmuse=on\npercentages=on").preferences
      providerSnapshots = ({})
      settingsIssue = name === "settings-focus" ? Settings.parse("\n".repeat(8) + "grok = quite").issue : null
      if (name === "settings-focus") {
        panel.navigate({ row: "codex", action: "quiet" })
      } else {
        panel.resetCursor()
      }
    }
  }

  function findSurface() {
    let item = panel.contentItem[0]
    while (item && item.objectName !== "panelCard" && item.parent) item = item.parent
    return item || panel.contentItem[0].parent
  }

  readonly property Timer capture: Timer {
    id: capture
    interval: 260
    repeat: false
    onTriggered: {
      const surface = panel.findSurface()
      surface.grabToImage(result => {
        const saved = result.saveToFile(Quickshell.env("PANEL_OUTPUT") + "/" + panel.scenario + ".png")
        if (!saved || panel.index + 1 === panel.cases.length) {
          Qt.callLater(Qt.quit)
        } else {
          panel.index++
          panel.applyScenario(panel.scenario)
          capture.restart()
        }
      })
    }
  }

  Component.onCompleted: {
    applyScenario(scenario)
    capture.start()
  }
}
