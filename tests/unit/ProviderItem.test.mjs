import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const Qt = { LeftButton: 1, RightButton: 2, MiddleButton: 4 }
const pill = vm.createContext({ Qt })
vm.runInContext(readFileSync(new URL('../../PillPress.js', import.meta.url), 'utf8'), pill)

test('pill presses toggle the requested tab, switch tabs or refresh without closing', () => {
  for (const popupOpen of [false, true]) {
    for (const popupTab of ['overview', 'settings']) {
      for (const [button, tab] of [[Qt.LeftButton, 'overview'], [Qt.RightButton, 'settings'], [Qt.MiddleButton, null]]) {
        const popup = { popupOpen, popupTab, closeHoverCard() {} }
        let refreshes = 0
        const item = {
          provider: 'codex', hoverChanged() {},
          overviewRequested: () => pill.openPopup(popup, 'overview'),
          settingsRequested: () => pill.openPopup(popup, 'settings'),
          refreshRequested: () => refreshes++,
        }
        pill.triggerPress(item, button)
        assert.equal(popup.popupTab, tab ?? popupTab)
        assert.equal(popup.popupOpen, tab ? !popupOpen || tab !== popupTab : popupOpen)
        assert.equal(refreshes, tab ? 0 : 1)
      }
    }
  }
})
