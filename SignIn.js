const agentIds = { claude: 'claude', codex: 'codex', gemini: 'agy', grok: 'grok', muse: 'muse' }

function initial() {
  return {
    provider: '',
    reauth: false,
    stage: '',
    phase: '',
    status: '',
    progress: 0,
    code: '',
    url: '',
    needsPaste: false,
    pasteHint: '',
    checkingCode: false,
    error: '',
  }
}

function command(provider, reauth) {
  const agent = agentIds[provider]
  if (!agent) return null
  return reauth
    ? ['omarchy-agent-account-add', '--events', '--reauth', ':primary', agent]
    : ['omarchy-agent-account-add', '--events', agent]
}

function printsPage(provider) {
  return provider === 'muse'
}

function start(provider, reauth) {
  return Object.assign(initial(), {
    provider,
    reauth: !!reauth,
    stage: 'running',
  })
}

function submitCode(state) {
  return Object.assign({}, state, {
    needsPaste: false,
    checkingCode: true,
  })
}

function exited(state, fallbackError) {
  if (!state || state.stage !== 'running') return state
  return Object.assign({}, state, {
    stage: 'error',
    checkingCode: false,
    needsPaste: false,
    error: fallbackError || 'Sign-in did not finish. Try again.',
  })
}

function parseLine(state, rawLine) {
  const text = String(rawLine || '').replace(/\u001b\[[0-9;]*m/g, '')
  const next = Object.assign({}, state)
  let openUrl = ''
  let finished = false
  const tagged = text.match(/^@@omarchy (status|progress|paste|key|done|error) (.*)$/)
  if (tagged) {
    const kind = tagged[1]
    const payload = tagged[2]
    if (kind === 'paste' || kind === 'key') {
      next.phase = 'signin'
      next.pasteHint = payload
      next.needsPaste = true
      next.checkingCode = false
    } else if (kind === 'progress') {
      const parts = payload.split(' ')
      const done = Number(parts[0]) || 0
      const total = Number(parts[1]) || 0
      next.phase = 'get'
      next.progress = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0
    } else if (kind === 'status') {
      next.phase = 'signin'
      next.status = payload
    } else if (kind === 'done') {
      finished = true
      return { state: initial(), openUrl: '', finished }
    } else if (kind === 'error') {
      next.stage = 'error'
      next.checkingCode = false
      next.needsPaste = false
      next.error = payload
    }
    return { state: next, openUrl, finished }
  }
  const code = text.match(/(?:^|code:)\s*([A-Z0-9]{4}-[A-Z0-9]{4})\s*$/)
  if (code) {
    next.phase = 'signin'
    next.code = code[1]
  }
  if (/paste code/i.test(text)) {
    next.phase = 'signin'
    next.checkingCode = false
    next.needsPaste = true
  }
  const url = text.match(/(https:\/\/\S+)/)
  if (url && !next.url) {
    next.url = url[1]
    if (printsPage(next.provider)) openUrl = url[1]
  }
  return { state: next, openUrl, finished }
}
