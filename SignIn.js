const agentIds = { claude: 'claude', codex: 'codex', gemini: 'agy', grok: 'grok', muse: 'muse' }

const runInGroupScript =
  'trap \'trap "" TERM INT; kill -TERM -- -$$ 2>/dev/null; exit 130\' TERM INT\n' +
  '"$@" <&0 &\n' +
  'wait $!'

const focusBrowserScript =
  '[ -n "${HYPRLAND_INSTANCE_SIGNATURE:-}" ] || exit 0\n' +
  'b=$(omarchy-cmd-default-browser 2>/dev/null) || exit 0\n' +
  's=${b%.desktop}\n' +
  'short=${s##*.}\n' +
  'for p in "^${s}$" "^${short}$" "^${short%-browser}$" "^${short%-bin}$" "^${short%-stable}$" "^${s%-browser}$" "^${s%-bin}$" "^${s%-stable}$"; do\n' +
  '  omarchy-hyprland-focus-app "$p" && exit 0\n' +
  'done'

function focusBrowserCommand() {
  return ['bash', '-c', focusBrowserScript]
}

function openUrlCommand(url) {
  if (!url) return null
  return ['bash', '-c', 'omarchy-launch-browser "$1"\n' + focusBrowserScript, 'open-signin', url]
}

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
  const args = reauth ? ['--reauth', ':primary', agent] : [agent]
  return ['setsid', 'bash', '-c', runInGroupScript, 'signin', 'omarchy-agent-account-add', '--events'].concat(args)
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
  let focusBrowser = false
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
      return { state: initial(), openUrl: '', focusBrowser: false, finished }
    } else if (kind === 'error') {
      next.stage = 'error'
      next.checkingCode = false
      next.needsPaste = false
      next.error = payload
    }
    return { state: next, openUrl, focusBrowser, finished }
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
    const cleanUrl = url[1].replace(/[.,;:!?)\]}"'>]+$/, '')
    if (cleanUrl.length > 'https://'.length) {
      next.url = cleanUrl
      if (printsPage(next.provider)) openUrl = cleanUrl
      else focusBrowser = true
    }
  }
  return { state: next, openUrl, focusBrowser, finished }
}
