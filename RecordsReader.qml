pragma ComponentBehavior: Bound
import QtQml.Models
import Quickshell.Io
import "Settings.js" as Settings
import "Usage.js" as Usage

Instantiator {
  id: root
  required property string usageDir
  property var snapshots: ({})
  property var paceHistory: ({})
  property bool monitorSession: true
  // Set only while reloadUsage runs, so a re-read publishes once.
  property var collectedSnapshots: null

  model: Settings.supportedProviders
  delegate: FileView {
    required property string modelData
    readonly property bool monitored: root.monitorSession
    onMonitoredChanged: if (loaded) root.readUsage(modelData, text())
    path: root.usageDir + Usage.agentId(modelData) + ".json"
    // The shared poll needs the new timestamp before deciding which agents to fetch.
    blockAllReads: true
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.readUsage(modelData, text())
    onLoadFailed: root.readUsage(modelData, "")
  }

  function readUsage(provider, text) {
    const next = collectedSnapshots || Object.assign({}, snapshots)
    next[provider] = Usage.snapshotFromText(provider, text, Date.now(), paceHistory, monitorSession)
    if (!collectedSnapshots) snapshots = next
  }

  function reloadUsage(enabled, onlyAgent) {
    const records = {}
    const collected = {}
    collectedSnapshots = collected
    try {
      for (const provider of enabled) {
        const agent = Usage.agentId(provider)
        if (onlyAgent && agent !== onlyAgent) continue
        const file = objectAt(Settings.supportedProviders.indexOf(provider))
        file.reload()
        file.text() // Finish the blocking read and deliver loaded/loadFailed before sampling.
        records[agent] = collected[provider] || snapshots[provider] || Usage.snapshot(provider, null, Date.now())
      }
    } finally {
      collectedSnapshots = null
      if (Object.keys(collected).length) snapshots = Object.assign({}, snapshots, collected)
    }
    return records
  }
}
