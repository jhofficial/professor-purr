import assert from 'node:assert/strict'
import test from 'node:test'
import {
  TAB_LEAVE_GRACE_MS,
  calculateRemainingMs,
  computeClockOffsetMs,
  executeWithSingleRetry,
  extractCompletionRewards,
  extractXpAmount,
  formatCountdown,
  getCatDisplayName,
  getSyncedNowMs,
  hasExceededTabLeaveGrace,
  isResumeExpired,
  normalizeStudySession,
  type DifficultyMode,
  type StudySession,
} from './focusSession.ts'
import {
  calculateVillageBuffs,
  getBuildingMeta,
  getCatAdoptionCost,
  getPlotUpgradeCost,
  normalizeCatBreed,
  validateCatName,
} from './village.ts'

// ============================================================
// 1. Server Clock Skew (+10m ahead and -10m behind)
// ============================================================

test('clock skew: +10m ahead and -10m behind neutralize start time and never drift', () => {
  const TEN_MIN_MS = 10 * 60_000
  const sessionStartIso = '2026-12-26T18:00:00.000Z'
  const sessionStartMs = Date.parse(sessionStartIso)
  const session: StudySession = {
    id: 'skew-session-1',
    status: 'active',
    started_at: sessionStartIso,
    target_minutes: 25,
    total_paused_seconds: 0,
    paused_at: null,
  }

  // Simulated server sync at session start
  const localAheadAtStart = sessionStartMs + TEN_MIN_MS
  const localBehindAtStart = sessionStartMs - TEN_MIN_MS
  const offsetWhenAhead = computeClockOffsetMs(sessionStartIso, localAheadAtStart)
  const offsetWhenBehind = computeClockOffsetMs(sessionStartIso, localBehindAtStart)

  assert.equal(offsetWhenAhead, -TEN_MIN_MS)
  assert.equal(offsetWhenBehind, TEN_MIN_MS)

  // Across the entire 25-minute timeline, remaining time matches server truth exactly
  const checkpointsMs = [
    0,
    1_000,
    30_000,
    5 * 60_000,
    12 * 60_000 + 30_000,
    24 * 60_000 + 59_000,
    25 * 60_000,
    26 * 60_000,
  ]

  for (const elapsedMs of checkpointsMs) {
    const serverNow = sessionStartMs + elapsedMs
    const expectedRemaining = Math.max(0, 25 * 60_000 - elapsedMs)

    const syncedFromAhead = getSyncedNowMs(offsetWhenAhead, serverNow + TEN_MIN_MS)
    const syncedFromBehind = getSyncedNowMs(offsetWhenBehind, serverNow - TEN_MIN_MS)

    assert.equal(syncedFromAhead, serverNow)
    assert.equal(syncedFromBehind, serverNow)
    assert.equal(calculateRemainingMs(session, syncedFromAhead), expectedRemaining)
    assert.equal(calculateRemainingMs(session, syncedFromBehind), expectedRemaining)
    assert.equal(
      formatCountdown(calculateRemainingMs(session, syncedFromAhead)),
      formatCountdown(calculateRemainingMs(session, syncedFromBehind)),
    )
  }
})

test('clock skew: non-finite clockOffsetMs and malformed serverTime fail safe to 0 offset', () => {
  const localNowMs = Date.parse('2026-12-26T18:00:00.000Z')

  assert.equal(getSyncedNowMs(Number.NaN, localNowMs), localNowMs)
  assert.equal(getSyncedNowMs(Number.POSITIVE_INFINITY, localNowMs), localNowMs)
  assert.equal(getSyncedNowMs(Number.NEGATIVE_INFINITY, localNowMs), localNowMs)

  assert.equal(computeClockOffsetMs(undefined, localNowMs), 0)
  assert.equal(computeClockOffsetMs({}, localNowMs), 0)
  assert.equal(computeClockOffsetMs([], localNowMs), 0)
  assert.equal(computeClockOffsetMs('invalid-timestamp', localNowMs), 0)
  assert.equal(computeClockOffsetMs(localNowMs, Number.NaN), 0)

  // Date object and numeric epoch forms are also supported
  const serverDate = new Date(localNowMs + 120_000)
  assert.equal(computeClockOffsetMs(serverDate, localNowMs), 120_000)
  assert.equal(computeClockOffsetMs(serverDate.getTime(), localNowMs), 120_000)
})

// ============================================================
// 2. 15-Minute Pause Expiry Boundary (14m 59s vs. 15m 00s+)
// ============================================================

test('pause expiry boundary: 14m 59s is valid, 15m 00s matches SQL >900 cap, 15m 01s+ expires', () => {
  // Mirrors supabase/schema.sql resume_study_session:
  //   v_pause_delta := greatest(0, extract(epoch from (now() - v_session.paused_at))::integer);
  //   v_new_total_paused := v_session.total_paused_seconds + v_pause_delta;
  //   if v_new_total_paused > 900 then return 'expired'; end if;
  function simulateResumeStatus(
    totalPausedSeconds: number,
    pauseDeltaSeconds: number,
  ): 'active' | 'expired' {
    const safeDelta = Math.max(0, Math.trunc(pauseDeltaSeconds))
    const newTotalPaused = totalPausedSeconds + safeDelta
    return newTotalPaused > 900 ? 'expired' : 'active'
  }

  // Single pause boundary
  assert.equal(isResumeExpired(simulateResumeStatus(0, 14 * 60 + 59)), false) // 899s -> active
  assert.equal(isResumeExpired(simulateResumeStatus(0, 15 * 60)), false) // 900s -> active (SQL uses > 900)
  assert.equal(isResumeExpired(simulateResumeStatus(0, 15 * 60 + 1)), true) // 901s -> expired
  assert.equal(isResumeExpired(simulateResumeStatus(0, 20 * 60)), true) // 1200s -> expired

  // Cumulative pauses across multiple tab-leaves
  assert.equal(isResumeExpired(simulateResumeStatus(400, 499)), false) // 899s
  assert.equal(isResumeExpired(simulateResumeStatus(400, 500)), false) // 900s
  assert.equal(isResumeExpired(simulateResumeStatus(400, 501)), true) // 901s

  // Defensive RPC payload shapes for expired vs active
  assert.equal(isResumeExpired(' expired '), true)
  assert.equal(isResumeExpired({ resume_study_session: 'expired' }), true)
  assert.equal(isResumeExpired({ outcome: 'EXPIRED' }), true)
  assert.equal(isResumeExpired({ state: 'expired' }), true)
  assert.equal(isResumeExpired([{ status: 'expired' }]), true)
  assert.equal(isResumeExpired({ status: 'active' }), false)
  assert.equal(isResumeExpired(''), false)
  assert.equal(isResumeExpired(undefined), false)
  assert.equal(isResumeExpired({}), false)
  assert.equal(isResumeExpired([]), false)
  assert.equal(isResumeExpired(901), false)
})

test('pause expiry boundary: paused countdown stays frozen at 14m59s/15m00s/15m01s', () => {
  const startedAtMs = Date.parse('2026-12-26T18:00:00.000Z')
  const pausedAtIso = '2026-12-26T18:05:00.000Z'
  const pausedAtMs = Date.parse(pausedAtIso)
  const pausedSession: StudySession = {
    id: 'pause-boundary-1',
    status: 'paused',
    started_at: '2026-12-26T18:00:00.000Z',
    paused_at: pausedAtIso,
    target_minutes: 25,
    total_paused_seconds: 0,
  }

  for (const waitSec of [14 * 60 + 59, 15 * 60, 15 * 60 + 1, 30 * 60]) {
    assert.equal(
      calculateRemainingMs(pausedSession, pausedAtMs + waitSec * 1000),
      20 * 60_000,
    )
  }

  // Once resumed at 899s paused, remaining time preserves the full 20:00
  const resumedAt899: StudySession = {
    ...pausedSession,
    status: 'active',
    paused_at: null,
    total_paused_seconds: 899,
  }
  assert.equal(
    calculateRemainingMs(resumedAt899, startedAtMs + 5 * 60_000 + 899_000),
    20 * 60_000,
  )
})

// ============================================================
// 3. Double-Completion Guard & Single-Retry Latency Recovery
// ============================================================

test('double-completion guard: rapid duplicate triggers at 00:00 invoke RPC only once', async () => {
  // Mirrors FocusSessionView.tsx completedAttemptedRef + actionInFlightRef guard
  let completedAttempted = false
  let actionInFlight = false
  let completionFailed = false
  let rpcCalls = 0
  let shouldFail = false

  async function triggerComplete(isManualRetry = false): Promise<number | null> {
    if (isManualRetry) {
      completedAttempted = false
    }
    if (completedAttempted || actionInFlight) return null

    completedAttempted = true
    actionInFlight = true
    completionFailed = false

    try {
      const result = await executeWithSingleRetry(
        async () => {
          rpcCalls += 1
          if (shouldFail) throw new Error('network latency timeout')
          return 250
        },
        10,
        async () => {},
      )
      return result
    } catch {
      completionFailed = true
      actionInFlight = false
      return null
    }
  }

  // Fire 5 rapid concurrent triggers right at 00:00
  const burst = await Promise.all([
    triggerComplete(),
    triggerComplete(),
    triggerComplete(),
    triggerComplete(),
    triggerComplete(),
  ])
  assert.equal(rpcCalls, 1)
  assert.deepEqual(burst, [250, null, null, null, null])

  // Reset for failure + manual retry flow
  completedAttempted = false
  actionInFlight = false
  completionFailed = false
  rpcCalls = 0
  shouldFail = true

  const failedAttempt = await triggerComplete()
  assert.equal(failedAttempt, null)
  assert.equal(completionFailed, true)
  assert.equal(rpcCalls, 2) // initial + 1 automatic retry

  // Another non-manual tick at 00:00 must NOT spam retries
  const blockedTick = await triggerComplete(false)
  assert.equal(blockedTick, null)
  assert.equal(rpcCalls, 2)

  // Manual retry succeeds once network recovers
  shouldFail = false
  const recovered = await triggerComplete(true)
  assert.equal(recovered, 250)
  assert.equal(completionFailed, false)
  assert.equal(rpcCalls, 3)
})

test('executeWithSingleRetry recovers when first call fails due to network latency', async () => {
  const waits: number[] = []
  let attempts = 0

  const xp = await executeWithSingleRetry(
    async () => {
      attempts += 1
      if (attempts === 1) {
        throw new Error('AbortError: request timed out')
      }
      return { xp_awarded: 300 }
    },
    1000,
    async (ms) => {
      waits.push(ms)
    },
  )

  assert.equal(attempts, 2)
  assert.deepEqual(waits, [1000])
  assert.equal(extractXpAmount(xp, ['xp_awarded']), 300)
})

// ============================================================
// 4. Background Tab Throttling (visibilitychange wake-up jump >10s)
// ============================================================

test('background tab throttling: wake-up jump past 10s enforces cozy, balanced, and strict rules', () => {
  // Mirrors FocusSessionView.tsx visibilitychange handler on return to foreground
  function evaluateWakeUpAction(
    mode: DifficultyMode,
    hiddenAtMs: number | null,
    wakeNowMs: number,
  ): 'continue' | 'pause' | 'abandon_strict' {
    if (mode === 'cozy') return 'continue'
    if (!hasExceededTabLeaveGrace(hiddenAtMs, wakeNowMs)) return 'continue'
    return mode === 'balanced' ? 'pause' : 'abandon_strict'
  }

  const hiddenAt = Date.parse('2026-12-26T18:05:00.000Z')

  // Boundary: 9,999ms stays active across all modes
  assert.equal(evaluateWakeUpAction('cozy', hiddenAt, hiddenAt + 9_999), 'continue')
  assert.equal(evaluateWakeUpAction('balanced', hiddenAt, hiddenAt + 9_999), 'continue')
  assert.equal(evaluateWakeUpAction('strict', hiddenAt, hiddenAt + 9_999), 'continue')

  // Exact 10,000ms grace threshold
  assert.equal(hasExceededTabLeaveGrace(hiddenAt, hiddenAt + TAB_LEAVE_GRACE_MS), true)
  assert.equal(evaluateWakeUpAction('cozy', hiddenAt, hiddenAt + 10_000), 'continue')
  assert.equal(evaluateWakeUpAction('balanced', hiddenAt, hiddenAt + 10_000), 'pause')
  assert.equal(evaluateWakeUpAction('strict', hiddenAt, hiddenAt + 10_000), 'abandon_strict')

  // Severe background throttling jump (e.g. timers frozen for 45 seconds or 15 minutes)
  for (const jumpMs of [10_001, 45_000, 15 * 60_000]) {
    assert.equal(evaluateWakeUpAction('cozy', hiddenAt, hiddenAt + jumpMs), 'continue')
    assert.equal(evaluateWakeUpAction('balanced', hiddenAt, hiddenAt + jumpMs), 'pause')
    assert.equal(
      evaluateWakeUpAction('strict', hiddenAt, hiddenAt + jumpMs),
      'abandon_strict',
    )
  }

  // Backward clock jump while hidden never triggers false positive
  assert.equal(hasExceededTabLeaveGrace(hiddenAt, hiddenAt - 5_000), false)
  assert.equal(evaluateWakeUpAction('strict', hiddenAt, hiddenAt - 5_000), 'continue')
})

// ============================================================
// 5. Malformed / Empty RPC Responses (adopt_cat & upgrade_village_plot)
// ============================================================

test('malformed RPC responses: defensive helpers handle empty, partial, and error payloads', () => {
  const malformedPayloads: unknown[] = [
    null,
    undefined,
    '',
    '   ',
    0,
    Number.NaN,
    true,
    [],
    [null],
    {},
    { error: 'Not enough fish' },
    { message: 'Database timeout', code: '57014' },
    { id: '', name: '', breed: 'dragon', assigned_plot_index: 99 },
    { plot_index: -1, building_type: 'castle', level: 'not-a-number' },
    { remaining_fish: null, fish_spent: undefined },
  ]

  for (const payload of malformedPayloads) {
    assert.equal(normalizeStudySession(payload), null)
    assert.equal(isResumeExpired(payload), false)
    assert.equal(computeClockOffsetMs(payload, 1_000_000), 0)
  }

  // Partial / unexpected adopt_cat fields fall back safely
  assert.equal(normalizeCatBreed(undefined), 'cream')
  assert.equal(normalizeCatBreed(''), 'cream')
  assert.equal(normalizeCatBreed('dragon'), 'cream')
  assert.equal(getCatDisplayName(null), 'Focus Cat')
  assert.equal(getCatDisplayName({ id: 'abc123456', name: '   ' }), 'Cat abc123')
  assert.equal(getCatDisplayName({ id: '', name: '' }), 'Focus Cat')
  assert.equal(validateCatName('   ').ok, false)
  assert.equal(validateCatName('x'.repeat(25)).ok, false)

  // Non-finite cost inputs return safe defaults rather than NaN
  assert.equal(getCatAdoptionCost(Number.NaN), 0)
  assert.equal(getCatAdoptionCost(-3), 0)
  assert.equal(getPlotUpgradeCost(Number.NaN), 200)
  assert.equal(getPlotUpgradeCost(-1), 200)

  // Unknown building types fall back to empty plot metadata
  assert.equal(getBuildingMeta('unknown_type').label, 'Empty Plot')
  assert.equal(getBuildingMeta('').label, 'Empty Plot')
})

test('extractXpAmount rejects malformed, NaN, Infinity, and error-shaped payloads', () => {
  const keys = ['xp_awarded', 'awarded_xp', 'xp_delta'] as const

  assert.equal(extractXpAmount(null, keys), null)
  assert.equal(extractXpAmount(undefined, keys), null)
  assert.equal(extractXpAmount('', keys), null)
  assert.equal(extractXpAmount([], keys), null)
  assert.equal(extractXpAmount(Number.NaN, keys), null)
  assert.equal(extractXpAmount(Number.POSITIVE_INFINITY, keys), null)
  assert.equal(extractXpAmount({ error: 'failed' }, keys), null)
  assert.equal(extractXpAmount({ xp_awarded: '' }, keys), null)
  assert.equal(extractXpAmount({ xp_awarded: 'abc' }, keys), null)
  assert.equal(extractXpAmount({ xp_awarded: null }, keys), null)
  assert.equal(extractXpAmount([{ xp_awarded: -50 }], keys), -50)
})

test('getBuildingMeta rejects Object.prototype property names like constructor/toString', () => {
  assert.equal(getBuildingMeta('constructor').label, 'Empty Plot')
  assert.equal(getBuildingMeta('toString').label, 'Empty Plot')
})

test('calculateVillageBuffs handles duplicate plots, legacy level >3, invalid fed_until, and garden pause limit', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z')
  const plots = [
    { id: 'p1', plot_index: 1, building_type: 'garden', level: 5 },
    { id: 'p1-dup', plot_index: 1, building_type: 'garden', level: 3 },
  ]
  const cats = [
    { assigned_plot_index: 1, fed_until: 'not-a-date' },
    { assigned_plot_index: 1, fed_until: '2026-12-29T12:00:00.000Z' },
  ]
  const buffs = calculateVillageBuffs(plots, cats, nowMs)
  // Legacy level 5 clamped to 3 -> 3 * 120s * 2 (purring) = 720s bonus -> 1620s total
  assert.equal(buffs.pauseBonusSeconds, 720)
  assert.equal(buffs.totalPauseLimitSeconds, 1620)
  assert.equal(buffs.staffedPlotCount, 1)
  assert.equal(buffs.purringPlotCount, 1)

  // Invalid fed_until without purring cat falls back to 1x
  const nonPurring = calculateVillageBuffs(
    [{ id: 'p1', plot_index: 1, building_type: 'garden', level: 5 }],
    [{ assigned_plot_index: 1, fed_until: 'not-a-date' }],
    nowMs,
  )
  assert.equal(nonPurring.pauseBonusSeconds, 360)
  assert.equal(nonPurring.totalPauseLimitSeconds, 1260)
})

test('extractCompletionRewards rejects malformed payloads cleanly', () => {
  for (const bad of [
    undefined,
    null,
    '',
    [],
    Number.NaN,
    Number.POSITIVE_INFINITY,
    { error: 'boom' },
    { xp_awarded: 'nope', fish_awarded: '' },
  ]) {
    assert.deepEqual(extractCompletionRewards(bad), {
      xpAwarded: null,
      fishAwarded: null,
    })
  }
})
