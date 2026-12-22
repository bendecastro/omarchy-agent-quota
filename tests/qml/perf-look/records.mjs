// Writes one made-up usage record per agent and prints their size, read back from the files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const [dir, size] = process.argv.slice(2)
const now = Date.now()
const hour = 3600000
const { bytes, limitCount } = { normal: { bytes: 6000, limitCount: 2 }, most: { bytes: 60000, limitCount: 8 } }[size]
// Over 180 s, or the manual refresh is skipped; under 300 s, or a poll starts one of its own.
const ageMs = 182000

const sizes = ['claude', 'codex', 'agy', 'grok', 'muse'].map((id, agentIndex) => {
  const limits = Array.from({ length: limitCount }, (_, i) => {
    const label = ['Session (5-hour)', 'Weekly (7-day)', 'Fable Weekly'][i] ?? `Model ${i} Weekly`
    return { label, title: label, percent: (agentIndex * 2 + i + 1) / 20, resetsAt: new Date(now + (i ? 60 : 3) * hour).toISOString() }
  })
  const record = { schemaVersion: 1, id, ready: true, tierLabel: 'Plan', limits, limitsStale: false, limitsFetchedAt: now - ageMs, activeDates: [] }
  const entry = JSON.stringify(new Date(now).toISOString().slice(0, 10)).length + 1
  const days = Math.ceil((bytes - JSON.stringify(record).length) / entry)
  record.activeDates = Array.from({ length: days }, (_, day) => new Date(now - day * 24 * hour).toISOString().slice(0, 10))
  mkdirSync(dir, { recursive: true })
  const path = `${dir}/${id}.json`
  writeFileSync(path, JSON.stringify(record))
  const text = readFileSync(path, 'utf8')
  return { bytes: Buffer.byteLength(text), limits: JSON.parse(text).limits.length }
})
const range = key => [...new Set([Math.min(...sizes.map(s => s[key])), Math.max(...sizes.map(s => s[key]))])].join('-')
console.log(`${sizes.length} records of ${range('bytes')} bytes with ${range('limits')} limits each`)
