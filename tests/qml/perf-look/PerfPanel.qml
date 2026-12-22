import QtQuick
import "Perf.js" as Perf

// OffscreenPanel that hides when closed, so opening it again has to draw again.
OffscreenPanel {
  property Item anchorItem
  property QtObject bar
  property var owner
  function close() { owner.close() }
  // Away from the offscreen cursor, which sits at (0,0).
  x: 400
  y: 200
  visible: open
  onFrameSwapped: Perf.frameDrawn()
}
