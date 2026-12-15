import QtQuick

Item {
  id: target
  property var bar: null
  property var registeredBar: null

  function syncClickRegistration() {
    if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(target)
    registeredBar = target.bar
    if (registeredBar && registeredBar.registerClickTarget) registeredBar.registerClickTarget(target)
  }

  onBarChanged: syncClickRegistration()
  Component.onCompleted: syncClickRegistration()
  Component.onDestruction: if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(target)
}
