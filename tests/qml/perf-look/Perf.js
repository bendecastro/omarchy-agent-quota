.pragma library
// A library is loaded once per process, so the bars on every monitor share these counters.
var counts = { parsed: 0, publishAll: 0, publish: 0, present: 0 }
var onFrame = null

function hit(name) { counts[name]++ }
function frameDrawn() { if (onFrame) onFrame() }
