// report.mjs <samples file> <minimum runs> <tree label>...
// Each line of the samples file: {"pass": "count" | "timed", "tree": <index>, "size": "normal" | "most", "result": <PERF line>}
import { readFileSync } from 'node:fs'

const [file, minimumRuns, ...trees] = process.argv.slice(2)
const samples = readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line))
const sizes = ['normal', 'most']
const countSteps = [['poll', 'one poll'], ['hoverFirst', 'hover card, first'], ['overviewFirst', 'Overview, first'], ['settingsFirst', 'Settings, first']]
const journeys = [
  ['poll', 'one poll', 16],
  ['hoverFirst', 'hover card, first', 100], ['hoverAgain', 'hover card, again', 100],
  ['overviewFirst', 'Overview, first', 100], ['overviewAgain', 'Overview, again', 100],
  ['refresh', '"Refreshing…" drawn', 100], ['settingsFirst', 'Settings, first', null],
]

function table(header, rows) {
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map(row => String(row[i]).length)))
  for (const row of [header, ...rows])
    console.log('  ' + row.map((cell, i) => i < 3 ? String(cell).padEnd(widths[i]) : String(cell).padStart(widths[i])).join('  ').trimEnd())
}

const select = (pass, tree, size) => samples.filter(s => s.pass === pass && s.tree === tree && s.size === size).map(s => s.result)

const countRows = []
const timeRows = []
let exitCode = 0
for (const size of sizes) {
  for (const [step, name] of countSteps) {
    trees.forEach((label, tree) => {
      const [{ counts }] = select('count', tree, size)
      const { parsed, publishAll, publish, present, buttons = '-' } = counts[step]
      countRows.push([size, name, label, parsed, publishAll, publish, present, buttons])
      for (const timed of select('timed', tree, size)) {
        if (JSON.stringify(timed.counts[step]) === JSON.stringify(counts[step])) continue
        console.error(`perf-look: ${label}, ${size}: a timed run did different work from the count run (${name})`)
        process.exit(1)
      }
    })
  }
  for (const [journey, name, target] of journeys) {
    trees.forEach((label, tree) => {
      const runs = select('timed', tree, size)
      const goal = target ? `${target} ms` : 'none'
      if (runs.length < minimumRuns) {
        exitCode = 3
        timeRows.push([size, name, label, goal, '-', '-', '-', '-', 'not measured'])
        return
      }
      const times = runs.flatMap(run => run.times[journey]).sort((a, b) => a - b)
      const n = times.length
      const median = (times[Math.floor((n - 1) / 2)] + times[Math.ceil((n - 1) / 2)]) / 2
      const p95 = times[Math.ceil(n * 0.95) - 1]
      const max = times[n - 1]
      timeRows.push([size, name, label, goal, ...[median, p95, max].map(ms => ms.toFixed(1)), n, target ? (max <= target ? 'met' : 'missed') : '-'])
    })
  }
}

console.log('\nWork done (does not depend on how busy the machine is)')
table(['size', 'step', 'code', 'parsed', 'publishAll', 'publish', 'Card.present', 'popup buttons'], countRows)
console.log('\nTime in milliseconds ("met" means every sample is within the target)')
table(['size', 'step', 'code', 'target', 'median', '95th', 'max', 'samples', 'result'], timeRows)
process.exitCode = exitCode
