import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'

const SignIn = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../SignIn.js', import.meta.url), 'utf8'), SignIn)

test('command wraps omarchy-agent-account-add --events in setsid process group', () => {
  const grok = Array.from(SignIn.command('grok', true))
  assert.equal(grok[0], 'setsid')
  assert.equal(grok[1], 'bash')
  assert.equal(grok[2], '-c')
  assert.deepEqual(
    grok.slice(4),
    ['signin', 'omarchy-agent-account-add', '--events', '--reauth', ':primary', 'grok'],
  )
  assert.deepEqual(
    Array.from(SignIn.command('gemini', false)).slice(4),
    ['signin', 'omarchy-agent-account-add', '--events', 'agy'],
  )
  assert.deepEqual(
    Array.from(SignIn.command('muse', false)).slice(4),
    ['signin', 'omarchy-agent-account-add', '--events', 'muse'],
  )
  assert.equal(SignIn.command('unknown', false), null)
  assert.equal(SignIn.command('', true), null)
})

test('command wrapper forwards stdin and kills grandchildren on SIGTERM', async () => {
  const cmd = Array.from(SignIn.command('grok', true))
  const prefix = cmd.slice(0, 4) // setsid, bash, -c, script

  const echoChild = spawn(
    prefix[0],
    [...prefix.slice(1), 'signin', 'bash', '-c', 'IFS= read -r line && printf "got:%s\\n" "$line"'],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  )
  const echoed = await new Promise((resolve, reject) => {
    let out = ''
    echoChild.stdout.on('data', chunk => { out += chunk.toString() })
    echoChild.on('error', reject)
    echoChild.on('close', code => code === 0 ? resolve(out) : reject(new Error(`exit ${code}`)))
    echoChild.stdin.end('paste-123\n')
  })
  assert.equal(echoed, 'got:paste-123\n')

  const child = spawn(
    prefix[0],
    [...prefix.slice(1), 'signin', 'bash', '-c', 'sleep 30 & pid=$!; echo "$pid"; wait "$pid"'],
    { stdio: ['ignore', 'pipe', 'ignore'] },
  )
  let grandchildPid = 0
  try {
    grandchildPid = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for grandchild pid')), 3000)
      let buf = ''
      child.stdout.on('data', chunk => {
        buf += chunk.toString()
        const m = buf.match(/^(\d+)\s/)
        if (m) {
          clearTimeout(timer)
          resolve(Number(m[1]))
        }
      })
      child.on('error', err => { clearTimeout(timer); reject(err) })
    })
    assert.ok(grandchildPid > 0)
    process.kill(grandchildPid, 0) // alive before SIGTERM

    const exited = new Promise(resolve => child.once('exit', resolve))
    child.kill('SIGTERM')
    let exitTimer
    await Promise.race([
      exited,
      new Promise((_, reject) => { exitTimer = setTimeout(() => reject(new Error('wrapper did not exit')), 3000) }),
    ]).finally(() => clearTimeout(exitTimer))

    let dead = false
    const deadline = Date.now() + 2000
    while (Date.now() < deadline) {
      try {
        process.kill(grandchildPid, 0)
      } catch (err) {
        if (err && err.code === 'ESRCH') { dead = true; break }
      }
      await new Promise(r => setTimeout(r, 30))
    }
    assert.equal(dead, true, `grandchild ${grandchildPid} still alive after SIGTERM`)
  } finally {
    try { child.kill('SIGKILL') } catch {}
    if (grandchildPid > 0) {
      try { process.kill(grandchildPid, 'SIGKILL') } catch {}
    }
  }
})

test('printsPage is true only for muse', () => {
  for (const [id, expected] of [['claude', false], ['codex', false], ['gemini', false], ['grok', false], ['muse', true]]) {
    assert.equal(SignIn.printsPage(id), expected, id)
  }
})

test('parseLine strips ANSI and handles @@omarchy events, device codes, paste prompts, and URLs', () => {
  let state = SignIn.start('grok', true)
  assert.equal(state.stage, 'running')
  assert.equal(state.phase, '')

  let res = SignIn.parseLine(state, '\u001b[32m@@omarchy progress 50 100 1024 downloading\u001b[0m')
  state = res.state
  assert.equal(state.phase, 'get')
  assert.equal(state.progress, 0.5)
  assert.equal(res.openUrl, '')
  assert.equal(res.finished, false)

  res = SignIn.parseLine(state, '@@omarchy progress 200 100 0 installing')
  state = res.state
  assert.equal(state.progress, 1)

  res = SignIn.parseLine(state, '@@omarchy status Sign in through your browser')
  state = res.state
  assert.equal(state.phase, 'signin')
  assert.equal(state.status, 'Sign in through your browser')

  res = SignIn.parseLine(state, '  \u001b[1m6B2N-EYT2\u001b[0m  ')
  state = res.state
  assert.equal(state.code, '6B2N-EYT2')

  res = SignIn.parseLine(state, 'Enter code: ABCD-1234')
  state = res.state
  assert.equal(state.code, 'ABCD-1234')

  res = SignIn.parseLine(state, 'Open https://accounts.x.ai/activate to confirm')
  state = res.state
  assert.equal(state.url, 'https://accounts.x.ai/activate')
  assert.equal(res.openUrl, '') // grok opens browser itself
  assert.equal(res.focusBrowser, true)

  // Second URL never replaces first URL or refocuses browser.
  res = SignIn.parseLine(state, 'See https://example.invalid/other')
  state = res.state
  assert.equal(state.url, 'https://accounts.x.ai/activate')
  assert.equal(res.focusBrowser, false)

  // Trailing sentence/wrapping punctuation is stripped, and bare "https://." is ignored.
  res = SignIn.parseLine(SignIn.start('grok', true), 'Visit (https://accounts.x.ai/activate).')
  assert.equal(res.state.url, 'https://accounts.x.ai/activate')
  assert.equal(res.focusBrowser, true)
  res = SignIn.parseLine(SignIn.start('grok', true), 'Placeholder https://.')
  assert.equal(res.state.url, '')
  assert.equal(res.focusBrowser, false)

  res = SignIn.parseLine(state, '@@omarchy paste Paste the code from Google')
  state = res.state
  assert.equal(state.needsPaste, true)
  assert.equal(state.pasteHint, 'Paste the code from Google')

  state = SignIn.submitCode(state)
  assert.equal(state.needsPaste, false)
  assert.equal(state.checkingCode, true)

  res = SignIn.parseLine(state, 'Invalid, please paste code again')
  state = res.state
  assert.equal(state.needsPaste, true)
  assert.equal(state.checkingCode, false)

  res = SignIn.parseLine(state, '@@omarchy done Signed in')
  assert.equal(res.finished, true)
  assert.equal(res.state.stage, '')
  assert.equal(res.state.code, '')

  // Error event.
  const errState = SignIn.parseLine(SignIn.start('codex', false), '@@omarchy error Network failed').state
  assert.equal(errState.stage, 'error')
  assert.equal(errState.error, 'Network failed')
})

test('parseLine emits openUrl once only for muse', () => {
  let state = SignIn.start('muse', false)
  let res = SignIn.parseLine(state, 'Go to https://muse.example.invalid/login')
  assert.equal(res.openUrl, 'https://muse.example.invalid/login')
  assert.equal(res.focusBrowser, false)
  state = res.state
  res = SignIn.parseLine(state, 'Fallback https://muse.example.invalid/other')
  assert.equal(res.openUrl, '')
  assert.equal(res.focusBrowser, false)
})

test('exited moves running sign-in to error and leaves other stages alone', () => {
  const running = SignIn.start('grok', true)
  const failed = SignIn.exited(running, 'Sign-in did not finish.')
  assert.equal(failed.stage, 'error')
  assert.equal(failed.error, 'Sign-in did not finish.')

  const idle = SignIn.initial()
  assert.deepEqual(structuredClone(SignIn.exited(idle, 'x')), structuredClone(idle))
  assert.deepEqual(structuredClone(SignIn.exited(failed, 'other')), structuredClone(failed))
})

test('focusBrowserCommand and openUrlCommand pass URL as data and try desktop-entry stem patterns', () => {
  const focusCmd = Array.from(SignIn.focusBrowserCommand())
  assert.equal(focusCmd[0], 'bash')
  assert.equal(focusCmd[1], '-c')
  assert.match(focusCmd[2], /omarchy-cmd-default-browser/)
  assert.match(focusCmd[2], /omarchy-hyprland-focus-app/)
  for (const pat of ['^${s}$', '^${short}$', '^${short%-browser}$', '^${short%-bin}$', '^${short%-stable}$', '^${s%-browser}$', '^${s%-bin}$', '^${s%-stable}$']) {
    assert.ok(focusCmd[2].includes(pat), `missing pattern ${pat}`)
  }

  assert.equal(SignIn.openUrlCommand(''), null)
  const openCmd = Array.from(SignIn.openUrlCommand('https://accounts.x.ai/activate'))
  assert.equal(openCmd[0], 'bash')
  assert.equal(openCmd[1], '-c')
  assert.match(openCmd[2], /omarchy-launch-browser "\$1"/)
  assert.equal(openCmd[3], 'open-signin')
  assert.equal(openCmd[4], 'https://accounts.x.ai/activate')

  const dir = mkdtempSync(join(tmpdir(), 'quota-signin-'))
  try {
    const log = join(dir, 'calls.log')
    const writeStub = (name, body) => {
      const p = join(dir, name)
      writeFileSync(p, `#!/usr/bin/env bash\n${body}\n`)
      chmodSync(p, 0o755)
    }
    writeStub('omarchy-cmd-default-browser', 'echo helium.desktop')
    writeStub('omarchy-launch-browser', `printf 'launch:%s\\n' "$1" >> "${log}"`)
    writeStub('omarchy-hyprland-focus-app', `printf 'focus:%s\\n' "$1" >> "${log}"\n[[ "$1" == "^helium$" ]]`)

    execFileSync(openCmd[0], openCmd.slice(1), {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HYPRLAND_INSTANCE_SIGNATURE: 'test' },
    })
    assert.equal(
      readFileSync(log, 'utf8'),
      'launch:https://accounts.x.ai/activate\nfocus:^helium$\n',
    )

    writeFileSync(log, '')
    writeStub('omarchy-cmd-default-browser', 'echo org.example.foo-browser.desktop')
    writeStub('omarchy-hyprland-focus-app', `printf 'focus:%s\\n' "$1" >> "${log}"\n[[ "$1" == "^foo$" ]]`)
    execFileSync(focusCmd[0], focusCmd.slice(1), {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HYPRLAND_INSTANCE_SIGNATURE: 'test' },
    })
    assert.equal(
      readFileSync(log, 'utf8'),
      [
        'focus:^org.example.foo-browser$',
        'focus:^foo-browser$',
        'focus:^foo$',
        '',
      ].join('\n'),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

const plain = v => JSON.parse(JSON.stringify(v))

test('createSession and reduce handle start, cancel, exited, and stopping races without duplicate stopProcess', () => {
  const idle = SignIn.createSession()
  assert.deepEqual(plain(idle), {
    state: plain(SignIn.initial()),
    stopping: false,
    pending: null,
  })

  // Invalid provider in idle is a no-op.
  const invalid = SignIn.reduce(idle, { type: 'start', provider: 'unknown', reauth: false, processRunning: false })
  assert.deepEqual(plain(invalid.session), plain(idle))
  assert.deepEqual(plain(invalid.effects), [])

  // Valid start when process is stopped starts immediately.
  const started = SignIn.reduce(idle, { type: 'start', provider: 'grok', reauth: true, processRunning: false })
  assert.equal(started.session.state.stage, 'running')
  assert.equal(started.session.state.provider, 'grok')
  assert.equal(started.session.state.reauth, true)
  assert.equal(started.session.stopping, false)
  assert.equal(started.session.pending, null)
  assert.deepEqual(plain(started.effects), [
    { type: 'startProcess', cmd: plain(SignIn.command('grok', true)) },
  ])

  // Cancel while running stops process and enters stopping-cancel.
  const cancelled = SignIn.reduce(started.session, { type: 'cancel', processRunning: true })
  assert.equal(cancelled.session.stopping, true)
  assert.equal(cancelled.session.pending, null)
  assert.equal(cancelled.session.state.stage, '')
  assert.deepEqual(plain(cancelled.effects), [{ type: 'stopProcess' }])

  // Repeated cancel while stopping emits NO duplicate stopProcess.
  const cancelledAgain = SignIn.reduce(cancelled.session, { type: 'cancel', processRunning: true })
  assert.equal(cancelledAgain.session.stopping, true)
  assert.equal(cancelledAgain.session.pending, null)
  assert.deepEqual(plain(cancelledAgain.effects), [])

  // Start while stopping-cancel queues replacement (stopping-replace) with NO duplicate stopProcess.
  const queued = SignIn.reduce(cancelled.session, { type: 'start', provider: 'claude', reauth: false, processRunning: true })
  assert.equal(queued.session.stopping, true)
  assert.equal(queued.session.state.provider, 'claude')
  assert.equal(queued.session.state.stage, 'running')
  assert.deepEqual(plain(queued.session.pending), { cmd: plain(SignIn.command('claude', false)) })
  assert.deepEqual(plain(queued.effects), [])

  // Second start while stopping-replace replaces pending command with NO extra stopProcess.
  const requeued = SignIn.reduce(queued.session, { type: 'start', provider: 'muse', reauth: true, processRunning: false })
  assert.equal(requeued.session.stopping, true)
  assert.equal(requeued.session.state.provider, 'muse')
  assert.equal(requeued.session.state.reauth, true)
  assert.deepEqual(plain(requeued.session.pending), { cmd: plain(SignIn.command('muse', true)) })
  assert.deepEqual(plain(requeued.effects), [])

  // Exit in stopping-replace clears stopping/pending and starts queued replacement.
  const replaced = SignIn.reduce(requeued.session, { type: 'exited', fallbackError: 'ignored' })
  assert.equal(replaced.session.stopping, false)
  assert.equal(replaced.session.pending, null)
  assert.equal(replaced.session.state.stage, 'running')
  assert.equal(replaced.session.state.provider, 'muse')
  assert.deepEqual(plain(replaced.effects), [
    { type: 'startProcess', cmd: plain(SignIn.command('muse', true)) },
  ])

  // Cancel then exit in stopping-cancel returns to idle with no error.
  const stopAgain = SignIn.reduce(replaced.session, { type: 'cancel', processRunning: true })
  const stopped = SignIn.reduce(stopAgain.session, { type: 'exited', fallbackError: 'should not show' })
  assert.deepEqual(plain(stopped.session), plain(idle))
  assert.deepEqual(plain(stopped.effects), [])

  // Unexpected exit while running moves to error with fallbackError.
  const crashed = SignIn.reduce(replaced.session, { type: 'exited', fallbackError: 'Boom' })
  assert.equal(crashed.session.state.stage, 'error')
  assert.equal(crashed.session.state.error, 'Boom')
  assert.deepEqual(plain(crashed.effects), [])

  // Start / cancel in error and post-done idle with processRunning: true enter stopping states.
  const errRestart = SignIn.reduce(crashed.session, { type: 'start', provider: 'codex', reauth: false, processRunning: true })
  assert.equal(errRestart.session.stopping, true)
  assert.deepEqual(plain(errRestart.session.pending), { cmd: plain(SignIn.command('codex', false)) })
  assert.deepEqual(plain(errRestart.effects), [{ type: 'stopProcess' }])

  const errCancel = SignIn.reduce(crashed.session, { type: 'cancel', processRunning: true })
  assert.equal(errCancel.session.stopping, true)
  assert.equal(errCancel.session.pending, null)
  assert.deepEqual(plain(errCancel.effects), [{ type: 'stopProcess' }])

  const idleRestart = SignIn.reduce(idle, { type: 'start', provider: 'gemini', reauth: false, processRunning: true })
  assert.equal(idleRestart.session.stopping, true)
  assert.deepEqual(plain(idleRestart.session.pending), { cmd: plain(SignIn.command('gemini', false)) })
  assert.deepEqual(plain(idleRestart.effects), [{ type: 'stopProcess' }])

  const idleCancel = SignIn.reduce(idle, { type: 'cancel', processRunning: true })
  assert.equal(idleCancel.session.stopping, true)
  assert.equal(idleCancel.session.pending, null)
  assert.deepEqual(plain(idleCancel.effects), [{ type: 'stopProcess' }])
})

test('reduce handles line, submitCode, openPaste, reopenUrl, and clearError across running/idle/error/stopping states', () => {
  const idle = SignIn.createSession()

  // @@omarchy tagged early return: URL/code/paste code in status payload are NOT parsed.
  let s = SignIn.reduce(idle, { type: 'start', provider: 'claude', reauth: false, processRunning: false }).session
  let r = SignIn.reduce(s, { type: 'line', text: '@@omarchy status Visit https://example.invalid/ignored ABCD-1234 paste code' })
  assert.equal(r.session.state.phase, 'signin')
  assert.equal(r.session.state.url, '')
  assert.equal(r.session.state.code, '')
  assert.equal(r.session.state.needsPaste, false)
  assert.deepEqual(plain(r.effects), [])

  // @@omarchy key aliases paste.
  r = SignIn.reduce(r.session, { type: 'line', text: '@@omarchy key Enter API key' })
  assert.equal(r.session.state.phase, 'signin')
  assert.equal(r.session.state.needsPaste, true)
  assert.equal(r.session.state.checkingCode, false)
  assert.equal(r.session.state.pasteHint, 'Enter API key')

  // @@omarchy progress during running-paste sets phase='get' while preserving needsPaste=true.
  r = SignIn.reduce(r.session, { type: 'line', text: '@@omarchy progress 25 100 downloading' })
  assert.equal(r.session.state.phase, 'get')
  assert.equal(r.session.state.progress, 0.25)
  assert.equal(r.session.state.needsPaste, true)

  // openPaste restores phase='signin', needsPaste=true, checkingCode=false.
  r = SignIn.reduce(r.session, { type: 'openPaste' })
  assert.equal(r.session.state.phase, 'signin')
  assert.equal(r.session.state.needsPaste, true)
  assert.equal(r.session.state.checkingCode, false)

  // submitCode guards: !processRunning and empty/whitespace/null/undefined are no-ops.
  for (const [code, processRunning] of [['abc', false], ['', true], ['   ', true], [null, true], [undefined, true]]) {
    const noop = SignIn.reduce(r.session, { type: 'submitCode', code, processRunning })
    assert.deepEqual(plain(noop.session), plain(r.session))
    assert.deepEqual(plain(noop.effects), [])
  }

  // Valid submitCode (including non-string coerced via String(code ?? '').trim()).
  r = SignIn.reduce(r.session, { type: 'submitCode', code: '  tok-42  ', processRunning: true })
  assert.equal(r.session.state.needsPaste, false)
  assert.equal(r.session.state.checkingCode, true)
  assert.deepEqual(plain(r.effects), [{ type: 'writeStdin', text: 'tok-42\n' }])

  // Numeric code coerced.
  const numSubmit = SignIn.reduce(r.session, { type: 'submitCode', code: 12345, processRunning: true })
  assert.deepEqual(plain(numSubmit.effects), [{ type: 'writeStdin', text: '12345\n' }])

  // @@omarchy progress during running-checking keeps checkingCode=true.
  r = SignIn.reduce(r.session, { type: 'line', text: '@@omarchy progress 50 100 verifying' })
  assert.equal(r.session.state.phase, 'get')
  assert.equal(r.session.state.checkingCode, true)

  // First URL in running-checking emits focusBrowser for non-muse and leaves phase unchanged.
  r = SignIn.reduce(r.session, { type: 'line', text: 'Open https://claude.example.invalid/auth' })
  assert.equal(r.session.state.phase, 'get')
  assert.equal(r.session.state.url, 'https://claude.example.invalid/auth')
  assert.equal(r.session.state.checkingCode, true)
  assert.deepEqual(plain(r.effects), [{ type: 'focusBrowser', cmd: plain(SignIn.focusBrowserCommand()) }])

  // reopenUrl emits openUrl regardless of phase whenever state.url is set.
  r = SignIn.reduce(r.session, { type: 'reopenUrl' })
  assert.deepEqual(plain(r.effects), [{
    type: 'openUrl',
    url: 'https://claude.example.invalid/auth',
    cmd: plain(SignIn.openUrlCommand('https://claude.example.invalid/auth')),
  }])

  // First URL in running-init, running-get, running-paste, and running-signin-ready (after device code).
  const museInit = SignIn.reduce(idle, { type: 'start', provider: 'muse', reauth: false, processRunning: false }).session
  const museUrl = SignIn.reduce(museInit, { type: 'line', text: 'Open https://muse.example.invalid/1' })
  assert.equal(museUrl.session.state.phase, '')
  assert.equal(museUrl.session.state.url, 'https://muse.example.invalid/1')
  assert.deepEqual(plain(museUrl.effects), [{
    type: 'openUrl',
    url: 'https://muse.example.invalid/1',
    cmd: plain(SignIn.openUrlCommand('https://muse.example.invalid/1')),
  }])

  const getBase = SignIn.reduce(museInit, { type: 'line', text: '@@omarchy progress 10 100 fetch' }).session
  const getUrl = SignIn.reduce(getBase, { type: 'line', text: 'See https://muse.example.invalid/get' })
  assert.equal(getUrl.session.state.phase, 'get')
  assert.equal(getUrl.session.state.url, 'https://muse.example.invalid/get')

  const pasteBase = SignIn.reduce(museInit, { type: 'openPaste' }).session
  const pasteUrl = SignIn.reduce(pasteBase, { type: 'line', text: 'See https://muse.example.invalid/paste' })
  assert.equal(pasteUrl.session.state.phase, 'signin')
  assert.equal(pasteUrl.session.state.needsPaste, true)
  assert.equal(pasteUrl.session.state.url, 'https://muse.example.invalid/paste')

  const codeBase = SignIn.reduce(museInit, { type: 'line', text: 'ABCD-1234' }).session
  assert.equal(codeBase.state.phase, 'signin')
  assert.equal(codeBase.state.url, '')
  const afterCodeUrl = SignIn.reduce(codeBase, { type: 'line', text: 'Visit https://muse.example.invalid/code' })
  assert.equal(afterCodeUrl.session.state.url, 'https://muse.example.invalid/code')
  assert.equal(afterCodeUrl.effects[0].type, 'openUrl')
  const secondUrl = SignIn.reduce(afterCodeUrl.session, { type: 'line', text: 'Ignore https://muse.example.invalid/2' })
  assert.equal(secondUrl.session.state.url, 'https://muse.example.invalid/code')
  assert.deepEqual(plain(secondUrl.effects), [])

  // @@omarchy done captures provider BEFORE resetting state to initial().
  const done = SignIn.reduce(afterCodeUrl.session, { type: 'line', text: '@@omarchy done ok' })
  assert.deepEqual(plain(done.session), plain(idle))
  assert.deepEqual(plain(done.effects), [{ type: 'finished', provider: 'muse' }])

  // Late stdout / submitCode / openPaste in idle, error, stopping-cancel, stopping-replace are ignored.
  const errWithUrl = SignIn.reduce(afterCodeUrl.session, { type: 'line', text: '@@omarchy error Boom' }).session
  assert.equal(errWithUrl.state.stage, 'error')
  assert.equal(errWithUrl.state.url, 'https://muse.example.invalid/code')
  const stoppingCancel = SignIn.reduce(afterCodeUrl.session, { type: 'cancel', processRunning: true }).session
  const stoppingReplace = SignIn.reduce(afterCodeUrl.session, { type: 'start', provider: 'grok', reauth: false, processRunning: true }).session

  for (const blocked of [idle, errWithUrl, stoppingCancel, stoppingReplace]) {
    for (const ev of [
      { type: 'line', text: '@@omarchy done late' },
      { type: 'line', text: 'https://late.example.invalid/' },
      { type: 'submitCode', code: 'secret', processRunning: true },
      { type: 'openPaste' },
    ]) {
      const ignored = SignIn.reduce(blocked, ev)
      assert.deepEqual(plain(ignored.session), plain(blocked), `${ev.type}`)
      assert.deepEqual(plain(ignored.effects), [], `${ev.type}`)
    }
  }

  // reopenUrl still works in error when url is set, no-op in stopping-* and idle.
  const errReopen = SignIn.reduce(errWithUrl, { type: 'reopenUrl' })
  assert.deepEqual(plain(errReopen.effects), [{
    type: 'openUrl',
    url: 'https://muse.example.invalid/code',
    cmd: plain(SignIn.openUrlCommand('https://muse.example.invalid/code')),
  }])
  for (const blocked of [idle, stoppingCancel, stoppingReplace]) {
    assert.deepEqual(plain(SignIn.reduce(blocked, { type: 'reopenUrl' }).effects), [])
  }

  // clearError resets error -> idle, leaves running/stopping untouched.
  const cleared = SignIn.reduce(errWithUrl, { type: 'clearError' })
  assert.deepEqual(plain(cleared.session), plain(idle))
  assert.deepEqual(plain(cleared.effects), [])
  for (const kept of [afterCodeUrl.session, stoppingCancel, stoppingReplace]) {
    assert.deepEqual(plain(SignIn.reduce(kept, { type: 'clearError' }).session), plain(kept))
  }
})

test('view projects visibility, yielding, busy, provider paste link, and actions across the bounded state domain', () => {
  const base = SignIn.initial()
  assert.deepEqual(plain(SignIn.view(base)), {
    active: false,
    busy: false,
    ready: false,
    yielding: false,
    showDownload: false,
    showBrowser: false,
    showCode: false,
    showPaste: false,
    showPasteLink: false,
    showReopen: false,
    showError: false,
    actions: [],
  })

  // running-init with url stays busy: true (not blank body) and showReopen: false.
  const initWithUrl = { ...base, provider: 'muse', stage: 'running', phase: '', url: 'https://muse.example.invalid/x' }
  assert.deepEqual(plain(SignIn.view(initWithUrl)), {
    active: true,
    busy: true,
    ready: true,
    yielding: false,
    showDownload: false,
    showBrowser: false,
    showCode: false,
    showPaste: false,
    showPasteLink: false,
    showReopen: false,
    showError: false,
    actions: [],
  })

  // Claude with ready browser signin shows paste link BEFORE reopen.
  const claudeReady = {
    ...base,
    provider: 'claude',
    stage: 'running',
    phase: 'signin',
    url: 'https://claude.example.invalid/login',
    code: 'ABCD-1234',
  }
  assert.deepEqual(plain(SignIn.view(claudeReady)), {
    active: true,
    busy: false,
    ready: true,
    yielding: true,
    showDownload: false,
    showBrowser: true,
    showCode: true,
    showPaste: false,
    showPasteLink: true,
    showReopen: true,
    showError: false,
    actions: ['paste', 'reopen'],
  })

  // Non-Claude providers never show paste link.
  for (const provider of ['codex', 'gemini', 'grok', 'muse']) {
    const v = SignIn.view({ ...claudeReady, provider })
    assert.equal(v.showPasteLink, false, provider)
    assert.deepEqual(plain(v.actions), ['reopen'], provider)
  }

  // checkingCode and needsPaste precede showDownload even when phase === 'get'.
  const getChecking = { ...base, provider: 'claude', stage: 'running', phase: 'get', code: 'ABCD-1234', needsPaste: true, checkingCode: true }
  const vc = SignIn.view(getChecking)
  assert.equal(vc.showDownload, false)
  assert.equal(vc.showBrowser, false)
  assert.equal(vc.showCode, false)
  assert.equal(vc.showPaste, false)
  assert.equal(vc.showPasteLink, false)
  assert.equal(vc.showReopen, false)
  assert.equal(vc.busy, true)
  assert.equal(vc.yielding, false)

  const getPaste = { ...base, provider: 'claude', stage: 'running', phase: 'get', needsPaste: true, checkingCode: false }
  const vp = SignIn.view(getPaste)
  assert.equal(vp.showDownload, false)
  assert.equal(vp.showBrowser, true)
  assert.equal(vp.showPaste, true)
  assert.equal(vp.showPasteLink, false)
  assert.equal(vp.showReopen, false)
  assert.equal(vp.busy, false)
  assert.equal(vp.yielding, false)
  assert.deepEqual(plain(vp.actions), [])

  // Error with lingering code/url/needsPaste hides browser fields and exposes retry only.
  const errLingering = {
    ...base,
    provider: 'claude',
    stage: 'error',
    phase: 'signin',
    code: 'ABCD-1234',
    url: 'https://claude.example.invalid/login',
    needsPaste: true,
    error: 'failed',
  }
  assert.deepEqual(plain(SignIn.view(errLingering)), {
    active: true,
    busy: false,
    ready: true,
    yielding: false,
    showDownload: false,
    showBrowser: false,
    showCode: false,
    showPaste: false,
    showPasteLink: false,
    showReopen: false,
    showError: true,
    actions: ['retry'],
  })

  // Level 2 exhaustive invariant check across bounded state domain:
  // 3 stages x 3 phases x 5 providers x 2 code x 2 url x 2 needsPaste x 2 checkingCode = 720 states.
  let checked = 0
  for (const stage of ['', 'running', 'error']) {
    for (const phase of ['', 'get', 'signin']) {
      for (const provider of ['claude', 'codex', 'gemini', 'grok', 'muse']) {
        for (const code of ['', 'ABCD-1234']) {
          for (const url of ['', 'https://example.invalid/auth']) {
            for (const needsPaste of [false, true]) {
              for (const checkingCode of [false, true]) {
                const st = { ...base, stage, phase, provider, code, url, needsPaste, checkingCode }
                const v = SignIn.view(st)
                const label = `${stage}|${phase}|${provider}|c=${!!code}|u=${!!url}|p=${needsPaste}|k=${checkingCode}`
                const running = stage === 'running'
                const signin = phase === 'signin'
                const ready = code !== '' || url !== '' || needsPaste
                const showDownload = running && phase === 'get' && !checkingCode && !needsPaste
                const showBrowser = running && (signin || needsPaste) && ready && !checkingCode
                const showPasteLink = showBrowser && signin && provider === 'claude' && !needsPaste
                const showReopen = showBrowser && signin && url !== ''
                const showError = stage === 'error'
                assert.deepEqual(plain(v), {
                  active: stage !== '',
                  ready,
                  showDownload,
                  showBrowser,
                  busy: running && !showDownload && !showBrowser,
                  showCode: showBrowser && code !== '',
                  showPaste: showBrowser && needsPaste,
                  showPasteLink,
                  showReopen,
                  yielding: showBrowser && signin && (url !== '' || code !== '') && !needsPaste,
                  showError,
                  actions: running && signin
                    ? [...(showPasteLink ? ['paste'] : []), ...(showReopen ? ['reopen'] : [])]
                    : showError ? ['retry'] : [],
                }, label)
                checked++
              }
            }
          }
        }
      }
    }
  }
  assert.equal(checked, 720)
})

test('reduce satisfies every row and column invariant of the 10-row state model', () => {
  const base = SignIn.initial()
  const runningBase = { ...base, provider: 'muse', stage: 'running' }

  const classify = (sess) => {
    const s = sess.state
    if (sess.stopping && sess.pending !== null) return 'stopping-replace'
    if (sess.stopping && sess.pending === null) return 'stopping-cancel'
    if (s.stage === 'error') return 'error'
    if (s.stage === '') return 'idle'
    if (s.checkingCode) return 'running-checking'
    if (s.needsPaste) return 'running-paste'
    if (s.phase === 'get') return 'running-get'
    if (s.phase === 'signin' && (s.code !== '' || s.url !== '')) return 'running-signin-ready'
    if (s.phase === 'signin') return 'running-signin-waiting'
    return 'running-init'
  }

  const rows = [
    ['idle', SignIn.createSession()],
    ['error', { state: { ...base, provider: 'muse', stage: 'error', error: 'err' }, stopping: false, pending: null }],
    ['stopping-cancel', { state: SignIn.initial(), stopping: true, pending: null }],
    ['stopping-replace', { state: { ...runningBase, phase: '' }, stopping: true, pending: { cmd: SignIn.command('muse', false) } }],
    ['running-init', { state: { ...runningBase, phase: '' }, stopping: false, pending: null }],
    ['running-get', { state: { ...runningBase, phase: 'get', progress: 0.2 }, stopping: false, pending: null }],
    ['running-signin-waiting', { state: { ...runningBase, phase: 'signin', status: 'wait' }, stopping: false, pending: null }],
    ['running-signin-ready', { state: { ...runningBase, phase: 'signin', code: 'AAAA-1111' }, stopping: false, pending: null }],
    ['running-paste', { state: { ...runningBase, phase: 'get', needsPaste: true }, stopping: false, pending: null }],
    ['running-checking', { state: { ...runningBase, phase: 'get', needsPaste: true, checkingCode: true }, stopping: false, pending: null }],
  ]

  const effectKeys = {
    startProcess: ['cmd', 'type'],
    stopProcess: ['type'],
    writeStdin: ['text', 'type'],
    openUrl: ['cmd', 'type', 'url'],
    focusBrowser: ['cmd', 'type'],
    finished: ['provider', 'type'],
  }

  const events = [
    { type: 'start', provider: 'bad', reauth: false, processRunning: false },
    { type: 'start', provider: 'grok', reauth: true, processRunning: false },
    { type: 'start', provider: 'grok', reauth: true, processRunning: true },
    { type: 'cancel', processRunning: false },
    { type: 'cancel', processRunning: true },
    { type: 'line', text: '@@omarchy status Hello' },
    { type: 'line', text: '@@omarchy progress 50 100 fetch' },
    { type: 'line', text: '@@omarchy paste Paste it' },
    { type: 'line', text: '@@omarchy key Key it' },
    { type: 'line', text: '@@omarchy done All set' },
    { type: 'line', text: '@@omarchy error Failed' },
    { type: 'line', text: 'Enter code: WXYZ-5678' },
    { type: 'line', text: 'please paste code' },
    { type: 'line', text: 'https://example.invalid/open' },
    { type: 'submitCode', code: 'abc', processRunning: false },
    { type: 'submitCode', code: '  ', processRunning: true },
    { type: 'submitCode', code: '  code-9 ', processRunning: true },
    { type: 'openPaste' },
    { type: 'reopenUrl' },
    { type: 'clearError' },
    { type: 'exited', fallbackError: 'fell over' },
  ]

  for (const [rowName, session] of rows) {
    assert.equal(classify(session), rowName)
    const isRunning = rowName.startsWith('running-')
    const isStopping = rowName.startsWith('stopping-')

    for (const ev of events) {
      const before = plain(session)
      const { session: next, effects } = SignIn.reduce(session, ev)
      assert.deepEqual(plain(session), before, `mutated input ${rowName} x ${ev.type}`)
      if (!next.stopping) assert.equal(next.pending, null, `pending cleared when not stopping ${rowName} x ${ev.type}`)

      for (const eff of effects) {
        assert.ok(effectKeys[eff.type], `unknown effect ${eff.type}`)
        assert.deepEqual(Object.keys(eff).sort(), effectKeys[eff.type], `effect keys ${eff.type}`)
      }
      if (isStopping) {
        assert.equal(effects.some(e => e.type === 'stopProcess'), false, `duplicate stopProcess in ${rowName} x ${ev.type}`)
      }

      const nextRow = classify(next)
      if (ev.type === 'start') {
        if (ev.provider === 'bad') {
          assert.equal(nextRow, rowName, `${rowName} x start(bad)`)
          assert.deepEqual(plain(effects), [])
        } else if (isStopping || ev.processRunning) {
          assert.equal(nextRow, 'stopping-replace', `${rowName} x start(valid)`)
          assert.equal(next.state.provider, 'grok')
          assert.deepEqual(plain(effects.map(e => e.type)), isStopping ? [] : ['stopProcess'])
        } else {
          assert.equal(nextRow, 'running-init', `${rowName} x start(valid,!running)`)
          assert.deepEqual(plain(effects.map(e => e.type)), ['startProcess'])
        }
      } else if (ev.type === 'cancel') {
        if (isStopping) {
          assert.equal(nextRow, 'stopping-cancel', `${rowName} x cancel`)
          assert.deepEqual(plain(effects), [])
        } else if (ev.processRunning) {
          assert.equal(nextRow, 'stopping-cancel', `${rowName} x cancel(running)`)
          assert.deepEqual(plain(effects.map(e => e.type)), ['stopProcess'])
        } else {
          assert.equal(nextRow, 'idle', `${rowName} x cancel(!running)`)
          assert.deepEqual(plain(effects), [])
        }
      } else if (ev.type === 'line') {
        if (!isRunning) {
          assert.equal(nextRow, rowName, `${rowName} x line`)
          assert.deepEqual(plain(effects), [])
        } else if (ev.text.includes('@@omarchy done')) {
          assert.equal(nextRow, 'idle', `${rowName} x done`)
          assert.deepEqual(plain(effects), [{ type: 'finished', provider: 'muse' }])
        } else if (ev.text.includes('@@omarchy error')) {
          assert.equal(nextRow, 'error', `${rowName} x error`)
          assert.deepEqual(plain(effects), [])
        } else if (ev.text.includes('@@omarchy paste') || ev.text.includes('@@omarchy key') || ev.text === 'please paste code') {
          assert.equal(nextRow, 'running-paste', `${rowName} x ${ev.text}`)
        } else if (ev.text.includes('@@omarchy progress')) {
          if (rowName === 'running-checking') assert.equal(nextRow, 'running-checking')
          else if (rowName === 'running-paste') assert.equal(nextRow, 'running-paste')
          else assert.equal(nextRow, 'running-get')
        } else if (ev.text === 'https://example.invalid/open') {
          assert.equal(next.state.url, 'https://example.invalid/open')
          assert.equal(next.state.phase, session.state.phase, `phase unchanged on URL in ${rowName}`)
          assert.deepEqual(plain(effects.map(e => e.type)), ['openUrl'])
        } else if (ev.text === 'Enter code: WXYZ-5678') {
          assert.equal(next.state.code, 'WXYZ-5678')
          assert.equal(next.state.phase, 'signin')
          if (rowName === 'running-checking') assert.equal(nextRow, 'running-checking')
          else if (rowName === 'running-paste') assert.equal(nextRow, 'running-paste')
          else assert.equal(nextRow, 'running-signin-ready')
        } else if (ev.text.includes('@@omarchy status')) {
          assert.equal(next.state.phase, 'signin')
          assert.equal(next.state.status, 'Hello')
        }
      } else if (ev.type === 'submitCode') {
        if (!isRunning || !ev.processRunning || String(ev.code ?? '').trim() === '') {
          assert.equal(nextRow, rowName, `${rowName} x submitCode noop`)
          assert.deepEqual(plain(effects), [])
        } else {
          assert.equal(nextRow, 'running-checking', `${rowName} x submitCode`)
          assert.deepEqual(plain(effects), [{ type: 'writeStdin', text: 'code-9\n' }])
        }
      } else if (ev.type === 'openPaste') {
        if (isRunning) {
          assert.equal(nextRow, 'running-paste', `${rowName} x openPaste`)
          assert.equal(next.state.phase, 'signin')
          assert.equal(next.state.needsPaste, true)
          assert.equal(next.state.checkingCode, false)
        } else {
          assert.equal(nextRow, rowName, `${rowName} x openPaste noop`)
        }
        assert.deepEqual(plain(effects), [])
      } else if (ev.type === 'reopenUrl') {
        assert.equal(nextRow, rowName)
        assert.deepEqual(plain(effects), []) // url is empty in fixture rows
        if (isRunning || rowName === 'error') {
          const withUrl = { ...session, state: { ...session.state, url: 'https://example.invalid/reopen' } }
          const re = SignIn.reduce(withUrl, ev)
          assert.deepEqual(plain(re.effects.map(e => e.type)), ['openUrl'], `${rowName} x reopenUrl(url)`)
        }
      } else if (ev.type === 'clearError') {
        assert.equal(nextRow, rowName === 'error' ? 'idle' : rowName, `${rowName} x clearError`)
        assert.deepEqual(plain(effects), [])
      } else if (ev.type === 'exited') {
        if (rowName === 'stopping-replace') {
          assert.equal(nextRow, 'running-init')
          assert.deepEqual(plain(effects.map(e => e.type)), ['startProcess'])
        } else if (rowName === 'stopping-cancel') {
          assert.equal(nextRow, 'idle')
          assert.deepEqual(plain(effects), [])
        } else if (isRunning) {
          assert.equal(nextRow, 'error')
          assert.equal(next.state.error, 'fell over')
          assert.deepEqual(plain(effects), [])
        } else {
          assert.equal(nextRow, rowName)
          assert.deepEqual(plain(effects), [])
        }
      }
    }
  }
})
