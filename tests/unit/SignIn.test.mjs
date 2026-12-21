import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'

const SignIn = vm.createContext({})
vm.runInContext(readFileSync(new URL('../../SignIn.js', import.meta.url), 'utf8'), SignIn)

test('command maps providers and reauth mode to omarchy-agent-account-add --events', () => {
  assert.deepEqual(
    Array.from(SignIn.command('grok', true)),
    ['omarchy-agent-account-add', '--events', '--reauth', ':primary', 'grok'],
  )
  assert.deepEqual(
    Array.from(SignIn.command('gemini', false)),
    ['omarchy-agent-account-add', '--events', 'agy'],
  )
  assert.deepEqual(
    Array.from(SignIn.command('muse', false)),
    ['omarchy-agent-account-add', '--events', 'muse'],
  )
  assert.equal(SignIn.command('unknown', false), null)
  assert.equal(SignIn.command('', true), null)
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
  for (const pat of ['^${s}$', '^${s##*.}$', '^${s%-browser}$', '^${s%-bin}$', '^${s%-stable}$']) {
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
    // Check fallback when full desktop id and suffix do not match; note ${s##*.} runs before ${s%-browser}.
    try {
      execFileSync(focusCmd[0], focusCmd.slice(1), {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HYPRLAND_INSTANCE_SIGNATURE: 'test' },
      })
    } catch {
      // Expected: ^foo$ is not produced by the listed patterns; check the attempted pattern list.
    }
    assert.equal(
      readFileSync(log, 'utf8'),
      [
        'focus:^org.example.foo-browser$',
        'focus:^foo-browser$',
        'focus:^org.example.foo$',
        'focus:^org.example.foo-browser$',
        'focus:^org.example.foo-browser$',
        '',
      ].join('\n'),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
