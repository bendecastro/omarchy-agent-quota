// Blocking checks of the Omarchy Plugin Marketplace submission CI, run on what git ships.
// Source: omacom/omarchy-plugin-marketplace scripts/build-catalog.mjs (required manifest
// fields, field limits, root README/LICENSE/preview, preview limits, no symlinks) and
// SECURITY.md "Deterministic findings". Checked 2026-12-22; re-read them before submitting.
// The maintainer review and the non-blocking compatibility check are not covered here.
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'

const problems = []
const fail = message => problems.push(message)

// `git ls-files -s` gives mode and path; a release is the tracked tree, not the folder.
const tracked = execFileSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8' })
  .split('\0').filter(Boolean)
  .map(line => ({ mode: line.split(' ')[0], path: line.slice(line.indexOf('\t') + 1) }))
const paths = new Set(tracked.map(file => file.path))

for (const file of tracked) if (file.mode === '120000') fail(`${file.path}: symlinks are rejected`)

let manifest = {}
try {
  manifest = JSON.parse(readFileSync('manifest.json', 'utf8'))
} catch (error) {
  fail(`manifest.json: ${error.message}`)
}
if (manifest.schemaVersion !== 1) fail('manifest.json: schemaVersion must be 1')
const limits = { id: 128, name: 120, version: 64, author: 120, description: 500, license: 120 }
for (const [field, limit] of Object.entries(limits)) {
  const value = manifest[field]
  const required = field !== 'license'
  if (value === undefined && !required) continue
  if (typeof value !== 'string' || !value.trim()) fail(`manifest.json: ${field} must be a non-empty string`)
  else if (value.length > limit) fail(`manifest.json: ${field} is ${value.length} characters; the limit is ${limit}`)
}
if (/^omarchy\./.test(manifest.id ?? '')) fail('manifest.json: ids starting with omarchy. are reserved')
const entryFor = { 'bar-widget': 'barWidget' }
for (const kind of manifest.kinds ?? []) {
  const entry = manifest.entryPoints?.[entryFor[kind] ?? kind]
  if (!entry) fail(`manifest.json: kind ${kind} has no entry point`)
  else if (entry.startsWith('/') || entry.includes('..') || !paths.has(entry)) {
    fail(`manifest.json: entry point ${entry} is not a tracked relative path`)
  }
}

const root = [...paths].filter(path => !path.includes('/'))
const has = pattern => root.find(path => pattern.test(path))
if (!has(/^readme(\..*)?$/i)) fail('root README is missing')
if (!has(/^(licen[cs]e|copying)(\..*)?$/i)) fail('root LICENSE is missing')
const previews = root.filter(path => /^preview\.(png|jpe?g|webp|avif|gif)$/i.test(path))
if (!previews.length) fail('root preview.{png,jpg,jpeg,webp,avif,gif} is missing')
for (const preview of previews) {
  if (statSync(preview).size > 50 * 1024 * 1024) fail(`${preview}: over 50 MB`)
  const size = imageSize(readFileSync(preview))
  if (size && size.width * size.height > 40_000_000) fail(`${preview}: over 40 megapixels`)
}

const security = [
  [/\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/, 'downloads piped to a shell'],
  [/cargo\s+install\s+[^\n]*--git(?![^\n]*--(rev|tag))/, 'unpinned cargo git install'],
  [/NOPASSWD:\s*ALL/, 'wildcard NOPASSWD sudoers rule'],
]
// Skip this file: it holds the patterns.
for (const path of paths) {
  if (/\.(png|gif|jpe?g|webp|avif)$/i.test(path) || path === 'scripts/check-marketplace.mjs') continue
  readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
    for (const [pattern, reason] of security) if (pattern.test(line)) fail(`${path}:${index + 1}: ${reason}`)
  })
}

// PNG and GIF headers only; other formats are not checked for pixel count.
function imageSize(bytes) {
  if (bytes.toString('ascii', 1, 4) === 'PNG') return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
  if (bytes.toString('ascii', 0, 3) === 'GIF') return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) }
  return null
}

for (const problem of problems) console.error(problem)
process.exitCode = problems.length ? 1 : 0
