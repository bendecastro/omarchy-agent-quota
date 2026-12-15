import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const check = fileURLToPath(new URL('../../scripts/check-privacy.mjs', import.meta.url))

test('privacy check rejects planted values in tracked files without printing them', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'quota-privacy-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  execFileSync('git', ['init', '-q'], { cwd })
  const plant = value => writeFileSync(join(cwd, 'example'), value)
  plant('test@example.invalid')
  execFileSync('git', ['add', 'example'], { cwd })
  const run = () => spawnSync(process.execPath, [check], { cwd, encoding: 'utf8' })
  assert.equal(run().status, 0)
  for (const value of ['test@' + 'example.org', ['eyJhbGciOiJub25lIn0', 'eyJpZCI6MX0', 'signature'].join('.'),
    'sk-' + 'sample'.repeat(5), ...['access_token', 'refreshToken', 'token', 'id_token'].map(key => JSON.stringify({ [key]: 'example' }))]) {
    plant(value)
    const result = run()
    assert.equal(result.status, 1)
    assert.match(result.stderr, /example:1/)
    assert.ok(!result.stderr.includes(value))
  }
})
