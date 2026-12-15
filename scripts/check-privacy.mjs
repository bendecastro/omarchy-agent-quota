import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const email = /[\w.%+-]+@([\w-]+(?:\.[\w-]+)+)/gi
const jwt = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/
const key = /\bsk-[\w-]{8,}/
const tokenField = /\b(?:(?:access|refresh|id|auth|api|bearer)[_-]?)?token["']?\s*[:=]\s*["']?[^\s"',}\]]/i

// Report only locations: CI logs are public too.
const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
for (const path of paths.split('\0').filter(Boolean)) {
  const lines = readFileSync(path, 'utf8').split('\n')
  lines.forEach((line, index) => {
    const address = Array.from(line.matchAll(email)).some(match => !/\.invalid$/i.test(match[1]))
    if (address || jwt.test(line) || key.test(line) || tokenField.test(line)) {
      console.error(`${path}:${index + 1}: possible personal data or credential`)
      process.exitCode = 1
    }
  })
}
