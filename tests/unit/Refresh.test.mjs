import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const refresh = vm.createContext({})
vm.runInContext(readFileSync(new URL("../../Refresh.js", import.meta.url), "utf8"), refresh)
const now = 10000000
const missing = { codex: {} }
const fresh = { codex: { limitsFetchedAt: now } }

test('batch only overdue or unknown agents and never overlap', () => {
  const records = { ...fresh, agy: {}, claude: { limitsFetchedAt: 'bad' }, muse: { limitsFetchedAt: now - 300001 } }
  assert.equal(refresh.command(records, {}, now, false, false).join(' '),
    'omarchy-agent-usage-update --limits-only agy claude muse')
  for (const force of [false, true]) {
    assert.equal(refresh.command(records, {}, now, force, true).length, 0)
    for (let age = 0; age <= 301; age++) {
      assert.equal(refresh.command(fresh, {}, now + age * 1000, force, false).length > 0, (force && age >= 180) || age > 300)
    }
  }
})

test('stale or unchanged results retry once at 300s then double up to 900s; forcing still waits 180s per agent', () => {
  const aged = { codex: { limitsFetchedAt: now - 180000 } }
  for (const result of [missing, aged, { codex: { limitsFetchedAt: now - 400000 } },
    { codex: { limitsFetchedAt: now + 1, limitsStale: true } }]) {
    let history = {}
    for (const [index, delay] of [300, 600, 900, 900].entries()) {
      history = refresh.finished(history, ['codex'], aged, result, now)
      assert.equal(history.codex.failures, index + 1)
      for (let seconds = 0; seconds <= 901; seconds++) {
        for (const force of [true, false]) {
          const cmd = refresh.command(missing, history, now + seconds * 1000, force, false)
          assert.equal(cmd.length > 0, seconds >= (force ? 180 : delay))
        }
      }
      assert.ok(refresh.command({ agy: {} }, history, now, true, false).includes('agy'))
    }
    history = refresh.finished(history, ['codex'], missing, fresh, now)
    assert.equal(history.codex.failures, 0)
    assert.ok(refresh.command(fresh, history, now + 300001, false, false).includes('codex'))
    assert.equal(refresh.command(fresh, history, now + 179999, true, false).length, 0)
    assert.ok(refresh.command(fresh, history, now + 180000, true, false).includes('codex'))
  }
})

test('forced refresh skips fresh records without history and accepts 15s collector reuse', () => {
  const recent = { codex: { limitsFetchedAt: now - 10000 } }
  const state = { history: {}, running: false }
  assert.deepEqual(Array.from(refresh.claim(state, recent, now, true)), [])
  assert.equal(state.feedback.codex, 'skipped')

  const staleRecent = { codex: { limitsFetchedAt: now - 10000, limitsStale: true } }
  assert.deepEqual(Array.from(refresh.claim(state, staleRecent, now, true)), ['omarchy-agent-usage-update', '--limits-only', 'codex'])

  const reuseHistory = refresh.finished({}, ['codex'], recent, recent, now)
  assert.equal(reuseHistory.codex.failed, false)
  assert.equal(reuseHistory.codex.delay, 300000)
})

test('widgets on several monitors share one reservation and one history', () => {
  const shared = { history: {}, running: false }
  const records = { codex: {} }
  const first = refresh.claim(shared, records, now, false)
  assert.equal(first.join(' '), 'omarchy-agent-usage-update --limits-only codex')
  assert.equal(refresh.claim(shared, records, now, true).length, 0, 'second monitor must not start a run while one is in flight')
  refresh.release(shared, first, records, records, now)
  assert.equal(shared.running, false)
  assert.equal(refresh.claim(shared, records, now + 1000, true).length, 0, 'second monitor must respect the 180s floor')
  assert.equal(refresh.claim(shared, records, now + 1000, false).length, 0, 'failed run backoff applies to every monitor')
  assert.equal(shared.history.codex.failures, 1)
  assert.equal(refresh.claim(shared, records, now + 299999, false).length, 0)
  const retry = refresh.claim(shared, records, now + 300000, false)
  assert.equal(retry.length, 3)
  refresh.release(shared, retry, records, records, now + 300000)
  assert.equal(shared.history.codex.failures, 2)
  assert.equal(refresh.claim(shared, records, now + 300000 + 599999, false).length, 0)
  assert.equal(refresh.claim(shared, records, now + 300000 + 600000, false).length, 3)
})

test('monitors see the same running agents, then the outcome of each record', () => {
  for (const force of [false, true]) {
    for (const failed of [false, true]) {
      const state = { history: {}, running: false }
      const first = refresh.claim(state, missing, now, force)
      assert.equal(state.feedback.codex, 'running')
      assert.equal(refresh.claim(state, { agy: {} }, now, true).length, 0)
      assert.equal(state.feedback.agy, 'busy')
      assert.equal(state.feedback.codex, 'running')
      refresh.release(state, first, missing, failed ? missing : fresh, now)
      assert.equal(state.feedback.codex, failed ? 'failed' : 'updated')
    }
  }
})

test('only successful floor skips report fresh, including partial batches', () => {
  for (const failed of [false, true]) {
    for (const batch of [false, true]) {
      for (let seconds = 0; seconds <= 180; seconds++) {
        const state = { history: {}, running: false }
        const first = refresh.claim(state, missing, now, true)
        const after = failed ? missing : fresh
        refresh.release(state, first, missing, after, now)
        const records = batch ? { ...after, agy: {} } : after
        const next = refresh.claim(state, records, now + seconds * 1000, true)
        assert.equal(next.includes('codex'), seconds === 180)
        assert.equal(state.feedback.codex, seconds === 180 ? 'running' : failed ? 'failed' : 'skipped')
        if (batch) {
          assert.equal(state.feedback.agy, 'running')
          if (seconds < 180) {
            refresh.release(state, next, records, records, now + seconds * 1000)
            assert.equal(state.feedback.codex, failed ? 'failed' : 'skipped')
          }
        }
      }
    }
  }
})

test('only destroying the refresh owner releases the batch and notifies surviving monitors', () => {
  const state = vm.createContext({})
  vm.runInContext(readFileSync(new URL('../../RefreshState.js', import.meta.url), 'utf8').replace('.pragma library', ''), state)
  const owner = { ownsRefresh: true, saveQueue: [], beforeRefresh: missing }
  const other = { ownsRefresh: false, saveQueue: [] }
  const survivor = { showRefresh(feedback, running) { this.feedback = feedback; this.running = running } }
  state.widgets.push(owner, other, survivor)
  const command = refresh.claim(state.shared, missing, now, false)
  const destroy = root => {
    const next = refresh.detach(state.widgets, root, state.shared, command, now)
    state.widgets = next.widgets
    if (next.released) {
      Object.assign(state.shared, next.released)
      state.publish()
    }
  }
  destroy(other)
  assert.equal(state.shared.running, true)
  destroy(owner)
  assert.equal(state.shared.running, false)
  assert.equal(survivor.running, false)
  assert.equal(survivor.feedback.codex, 'failed')
  assert.equal(state.shared.history.codex.failures, 1)
  assert.equal(refresh.claim(state.shared, missing, now + 179999, true).length, 0)
  assert.equal(refresh.claim(state.shared, missing, now + 299999, false).length, 0)
  const retry = refresh.claim(state.shared, missing, now + 300000, false)
  assert.ok(retry.includes('codex'))
  refresh.release(state.shared, retry, missing, missing, now + 300000)
  assert.equal(state.shared.history.codex.failures, 2)
  assert.equal(refresh.claim(state.shared, missing, now + 300000 + 599999, false).length, 0)
  assert.ok(refresh.claim(state.shared, missing, now + 300000 + 600000, false).includes('codex'))
})

test('only a pending save with a surviving monitor needs a new writer', () => {
  const first = {}, second = {}
  for (const survivors of [[], [first], [first, second]]) {
    for (const saveQueue of [[], [{ key: 'providers' }]]) {
      const root = { saveQueue, ownsRefresh: false }
      const next = refresh.detach([root, ...survivors], root)
      assert.deepEqual(next.widgets, survivors)
      assert.equal(next.writer, saveQueue.length ? survivors[0] : undefined)
    }
  }
})

test('wake grace starts only after a gap over two minutes and ends on completion or after three minutes', () => {
  assert.equal(refresh.wakeUntil(now - 120000, now, 0), 0)
  const until = refresh.wakeUntil(now - 120001, now, 0)
  assert.equal(until, now + 180000)
  assert.equal(refresh.wakeUntil(now, now + 30000, until), until)
  assert.equal(refresh.wakeUntil(now + 150000, now + 180000, until), 0)
  assert.equal(refresh.wakeUntil(now, now + 30000, until, now + 1), 0)
})

test('expired monitored window triggers immediate post-reset refresh after 10s settle and 15s reuse guard, with one clock-skew retry', () => {
  const fetchedAt = now - 23000
  const expiredAt = now
  const records = { agy: { limitsFetchedAt: fetchedAt, expiredAt } }
  const priorOk = { agy: { at: fetchedAt, failed: false, failures: 0, fetchedAt, delay: 300000 } }

  // Before reset + 10s settle buffer: respects normal delay.
  assert.equal(refresh.command(records, priorOk, expiredAt - 1, false, false).length, 0)
  assert.equal(refresh.command(records, priorOk, expiredAt + 9999, false, false).length, 0)

  // After reset, wait while now - limitsFetchedAt < 15000 (collector reuse guard).
  const tooRecent = { agy: { limitsFetchedAt: expiredAt - 1000, expiredAt } }
  assert.equal(refresh.command(tooRecent, priorOk, expiredAt + 13999, false, false).length, 0)
  assert.deepEqual(
    Array.from(refresh.command(tooRecent, priorOk, expiredAt + 14000, false, false)),
    ['omarchy-agent-usage-update', '--limits-only', 'agy'],
  )

  // Once settled and 15s past fetch, bypasses both 5m delay and force floor immediately.
  for (const force of [false, true]) {
    assert.deepEqual(
      Array.from(refresh.command(records, priorOk, expiredAt + 10000, force, false)),
      ['omarchy-agent-usage-update', '--limits-only', 'agy'],
    )
  }

  // After a failed post-reset refresh, normal backoff applies again.
  const afterFailed = { agy: { at: expiredAt + 10000, failed: true, failures: 1, fetchedAt, delay: 300000, resetExpiredAt: expiredAt, resetAttempts: 1 } }
  assert.equal(refresh.command(records, afterFailed, expiredAt + 45000, false, false).length, 0)
  assert.deepEqual(
    Array.from(refresh.command(records, afterFailed, expiredAt + 310000, false, false)),
    ['omarchy-agent-usage-update', '--limits-only', 'agy'],
  )

  // Clock skew: Attempt 1 succeeded with a new fetchedAt >= expiredAt but still expiredAt -> allow ONE retry after 30s inside 90s grace.
  const skewed = { agy: { limitsFetchedAt: expiredAt + 10000, expiredAt } }
  const afterSkew = refresh.finished(priorOk, ['agy'], records, skewed, expiredAt + 10000)
  assert.equal(afterSkew.agy.failed, false)
  assert.equal(afterSkew.agy.resetExpiredAt, expiredAt)
  assert.equal(afterSkew.agy.resetAttempts, 1)
  assert.equal(refresh.command(skewed, afterSkew, expiredAt + 39999, false, false).length, 0)
  assert.deepEqual(
    Array.from(refresh.command(skewed, afterSkew, expiredAt + 40000, false, false)),
    ['omarchy-agent-usage-update', '--limits-only', 'agy'],
  )
  // After Attempt 2 still returns expiredAt, stop retrying until normal backoff.
  const skewed2 = { agy: { limitsFetchedAt: expiredAt + 40000, expiredAt } }
  const afterSkew2 = refresh.finished(afterSkew, ['agy'], skewed, skewed2, expiredAt + 40000)
  assert.equal(afterSkew2.agy.resetAttempts, 2)
  assert.equal(refresh.command(skewed2, afterSkew2, expiredAt + 75000, false, false).length, 0)

  // Already fetched at or after reset with no prior skew attempt: no bypass.
  const postReset = { agy: { limitsFetchedAt: expiredAt, expiredAt } }
  assert.equal(refresh.command(postReset, priorOk, expiredAt + 20000, false, false).length, 0)
})

test('clearAgent clears only the targeted agent history and feedback', () => {
  const state = {
    history: { grok: { failed: true, failures: 2 }, codex: { failed: false, failures: 0 } },
    feedback: { grok: 'failed', codex: 'updated' },
  }
  refresh.clearAgent(state, 'grok')
  assert.equal(state.history.grok, undefined)
  assert.equal(state.feedback.grok, undefined)
  assert.deepEqual(state.history.codex, { failed: false, failures: 0 })
  assert.equal(state.feedback.codex, 'updated')
})

test('bypassFloor skips floorMs and freshWithin guards while still preventing overlap', () => {
  const recent = { grok: { limitsFetchedAt: now - 5000 } }
  const recentFail = { grok: { at: now - 5000, failed: true, failures: 1, fetchedAt: now - 5000, delay: 300000 } }

  // Without bypassFloor: blocked by floorMs and freshWithin.
  assert.equal(refresh.command(recent, recentFail, now, true, false).length, 0)
  // With bypassFloor: runs unless another batch is already running.
  assert.deepEqual(
    Array.from(refresh.command(recent, recentFail, now, true, false, true)),
    ['omarchy-agent-usage-update', '--limits-only', 'grok'],
  )
  assert.equal(refresh.command(recent, recentFail, now, true, true, true).length, 0)

  const state = { history: { ...recentFail }, running: false }
  assert.deepEqual(
    Array.from(refresh.claim(state, recent, now, true, true)),
    ['omarchy-agent-usage-update', '--limits-only', 'grok'],
  )
  assert.equal(state.running, true)
  assert.equal(state.feedback.grok, 'running')
})

test('nextResetWakeMs schedules settle and clock-skew wakes inside maxAge and stops otherwise', () => {
  const expiredAt = now + 60000
  const fetchedAt = now - 30000
  const records = { agy: { limitsFetchedAt: fetchedAt, expiredAt } }
  const priorOk = { agy: { at: fetchedAt, failed: false, failures: 0, fetchedAt, delay: 300000 } }

  // Window expires in 60s -> wake at expiredAt + 10s = 70s from now.
  assert.equal(refresh.nextResetWakeMs(records, priorOk, now), 70000)
  // Already past expiredAt + 10s and inside 90s grace with no attempt -> clamp to 100ms.
  assert.equal(refresh.nextResetWakeMs(records, priorOk, expiredAt + 12000), 100)

  // Collector reuse guard (15s after fetchedAt) pushes wake if fetched right before reset.
  const justFetched = { agy: { limitsFetchedAt: expiredAt - 1000, expiredAt } }
  assert.equal(refresh.nextResetWakeMs(justFetched, priorOk, expiredAt), 14000)

  // One non-failed skew attempt -> wake at last.at + 30s.
  const skewed = { agy: { limitsFetchedAt: expiredAt + 10000, expiredAt } }
  const afterSkew = { agy: { at: expiredAt + 10000, failed: false, failures: 0, fetchedAt: expiredAt + 10000, delay: 300000, resetExpiredAt: expiredAt, resetAttempts: 1 } }
  assert.equal(refresh.nextResetWakeMs(skewed, afterSkew, expiredAt + 15000), 25000)

  // Stop when attempts exhausted, failed, past grace window, or farther than maxAge.
  const afterSkew2 = { agy: { ...afterSkew.agy, resetAttempts: 2 } }
  assert.equal(refresh.nextResetWakeMs(skewed, afterSkew2, expiredAt + 45000), 0)
  const afterFail = { agy: { ...afterSkew.agy, failed: true } }
  assert.equal(refresh.nextResetWakeMs(skewed, afterFail, expiredAt + 15000), 0)
  assert.equal(refresh.nextResetWakeMs(records, priorOk, expiredAt + 90000), 0)
  const far = { agy: { limitsFetchedAt: fetchedAt, expiredAt: now + 300000 } } // target = now + 310000 > maxAge
  assert.equal(refresh.nextResetWakeMs(far, priorOk, now), 0)
})
