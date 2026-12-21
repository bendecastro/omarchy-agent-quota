import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

  // Second URL never replaces first URL.
  res = SignIn.parseLine(state, 'See https://example.invalid/other')
  state = res.state
  assert.equal(state.url, 'https://accounts.x.ai/activate')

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
  state = res.state
  res = SignIn.parseLine(state, 'Fallback https://muse.example.invalid/other')
  assert.equal(res.openUrl, '')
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
