import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Run the QML JavaScript without starting Quickshell or polling live providers.
const source = readFileSync(new URL('../../ProviderItem.qml', import.meta.url), 'utf8')
function provider() {
  const root = vm.createContext({ provider: 'codex', shown: true, snapshotChanged() {} })
  root.root = root
  root.Usage = vm.createContext({})
  vm.runInContext(readFileSync(new URL('../../Usage.js', import.meta.url), 'utf8'), root.Usage)
  const methods = source.match(/^  function \w+\(.*?\) \{[^]*?^  }/gm)
  vm.runInContext(methods.join('\n'), root)
  return root
}

test('pill reads limitsFetchedAt independently of updatedAt and clears it on read failures', () => {
  const item = provider()
  for (const text of ['', '{', '{"updatedAt":"bad"}']) {
    item.readUsage('{"limitsFetchedAt":1234,"limitsStale":true,"updatedAt":"bad"}')
    assert.equal(item.usage.limitsFetchedAt, 1234)
    assert.equal(item.usage.limitsStale, true)
    item.readUsage(text)
    assert.equal(item.usage.limitsFetchedAt, undefined)
    if (text === '{') assert.equal(item.usage.tooltip, 'Invalid usage record')
  }
})

test('forwarded pill presses toggle Overview, switch tabs and refresh without closing', () => {
  const item = provider()
  const widget = readFileSync(new URL('../../BarWidget.qml', import.meta.url), 'utf8')
  const popup = vm.createContext({ popupOpen: true, popupTab: 'overview', closeHoverCard() {} })
  vm.runInContext(widget.match(/^  function handleOpenPopup[^]*?^  }/m)[0], popup)
  let refreshes = 0
  Object.assign(item, {
    Qt: { LeftButton: 1, RightButton: 2, MiddleButton: 4 }, hoverChanged() {},
    overviewRequested: () => popup.handleOpenPopup('overview'),
    settingsRequested: () => popup.handleOpenPopup('settings'),
    refreshRequested: () => refreshes++,
  })
  item.triggerPress(2)
  assert.equal(popup.popupTab, 'settings')
  item.triggerPress(4)
  assert.equal(refreshes, 1)
  assert.equal(popup.popupOpen, true)
  item.triggerPress(1)
  assert.equal(popup.popupTab, 'overview')
  assert.equal(popup.popupOpen, true)
  item.triggerPress(1)
  assert.equal(popup.popupOpen, false)
})
