import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateExpectedReward,
  calculateExpectedRewards,
  calculateRemainingMs,
  computeClockOffsetMs,
  executeWithSingleRetry,
  extractCompletionRewards,
  extractXpAmount,
  formatCountdown,
  getEffectiveStreakCount,
  getSyncedNowMs,
  hasExceededTabLeaveGrace,
  isResumeExpired,
  normalizeStudySession,
  resolveSessionDifficulty,
  validateUsername,
} from './focusSession.ts'

test('calculateRemainingMs uses zero-drift math for active and paused sessions', () => {
  const startedAtMs = Date.parse('2026-12-26T18:00:00.000Z')
  const base = {
    started_at: '2026-12-26T18:00:00.000Z',
    target_minutes: 25,
    total_paused_seconds: 0,
    status: 'active',
    paused_at: null,
  }

  // Active session 10 minutes in
  assert.equal(calculateRemainingMs(base, startedAtMs + 10 * 60_000), 15 * 60_000)

  // Paused duration extends remaining time accurately
  assert.equal(
    calculateRemainingMs(
      { ...base, total_paused_seconds: 120 },
      startedAtMs + 10 * 60_000,
    ),
    17 * 60_000,
  )

  // Paused session freezes at paused_at even as nowMs advances
  assert.equal(
    calculateRemainingMs(
      {
        ...base,
        status: 'paused',
        paused_at: '2026-12-26T18:05:00.000Z',
      },
      startedAtMs + 20 * 60_000,
    ),
    20 * 60_000,
  )

  // Overdue active session clamps to 0
  assert.equal(calculateRemainingMs(base, startedAtMs + 30 * 60_000), 0)

  // Client clock slightly behind started_at clamps to target_minutes * 60_000
  assert.equal(calculateRemainingMs(base, startedAtMs - 5_000), 25 * 60_000)
})

test('formatCountdown formats MM:SS cleanly with ceiling semantics', () => {
  assert.equal(formatCountdown(60_000), '01:00')
  assert.equal(formatCountdown(59_100), '01:00')
  assert.equal(formatCountdown(59_000), '00:59')
  assert.equal(formatCountdown(1), '00:01')
  assert.equal(formatCountdown(0), '00:00')
  assert.equal(formatCountdown(7_200_000), '120:00')
})

test('hasExceededTabLeaveGrace checks the 10-second threshold', () => {
  assert.equal(hasExceededTabLeaveGrace(null, 20_000), false)
  assert.equal(hasExceededTabLeaveGrace(10_000, 19_999), false)
  assert.equal(hasExceededTabLeaveGrace(10_000, 20_000), true)
  assert.equal(hasExceededTabLeaveGrace(10_000, 25_000), true)
})

test('isResumeExpired handles scalar, object, and array RPC responses', () => {
  assert.equal(isResumeExpired('expired'), true)
  assert.equal(isResumeExpired('EXPIRED'), true)
  assert.equal(isResumeExpired({ status: 'expired' }), true)
  assert.equal(isResumeExpired([{ result: 'expired' }]), true)
  assert.equal(isResumeExpired('resumed'), false)
  assert.equal(isResumeExpired({ status: 'active' }), false)
  assert.equal(isResumeExpired(null), false)
})

test('normalizeStudySession and extractXpAmount handle RPC response variants', () => {
  const validRow = {
    id: 'session-123',
    status: 'active',
    started_at: '2026-12-26T18:00:00.000Z',
    target_minutes: '25',
    total_paused_seconds: '30',
  }

  const normalized = normalizeStudySession([validRow])
  assert.ok(normalized)
  assert.equal(normalized.id, 'session-123')
  assert.equal(normalized.target_minutes, 25)
  assert.equal(normalized.total_paused_seconds, 30)

  // Scalar UUID should return null so the caller re-fetches the full row
  assert.equal(normalizeStudySession('session-123'), null)
  assert.equal(normalizeStudySession({ id: 'session-123' }), null)

  assert.equal(extractXpAmount(150, ['xp_awarded']), 150)
  assert.equal(extractXpAmount({ xp_awarded: '75' }, ['xp_awarded']), 75)
  assert.equal(extractXpAmount([{ xp_earned: 40 }], ['xp_awarded', 'xp_earned']), 40)
  assert.equal(extractXpAmount({ other: 12 }, ['xp_awarded']), null)
})

test('computeClockOffsetMs and getSyncedNowMs neutralize device clock skew', () => {
  const serverIso = '2026-12-26T18:10:00.000Z'
  const serverMs = Date.parse(serverIso)
  const localAheadMs = serverMs + 5 * 60_000
  const localBehindMs = serverMs - 5 * 60_000

  const offsetAhead = computeClockOffsetMs(serverIso, localAheadMs)
  assert.equal(offsetAhead, -5 * 60_000)
  assert.equal(getSyncedNowMs(offsetAhead, localAheadMs), serverMs)

  const offsetBehind = computeClockOffsetMs([serverIso], localBehindMs)
  assert.equal(offsetBehind, 5 * 60_000)
  assert.equal(getSyncedNowMs(offsetBehind, localBehindMs), serverMs)

  assert.equal(computeClockOffsetMs('not-a-date', serverMs), 0)
  assert.equal(computeClockOffsetMs(null, serverMs), 0)

  const session = {
    started_at: '2026-12-26T18:00:00.000Z',
    target_minutes: 25,
    total_paused_seconds: 0,
    status: 'active',
    paused_at: null,
  }
  assert.equal(
    calculateRemainingMs(session, getSyncedNowMs(offsetAhead, localAheadMs)),
    15 * 60_000,
  )
})

test('executeWithSingleRetry retries once after delay and surfaces second failure', async () => {
  const waits: number[] = []
  const wait = async (ms: number) => {
    waits.push(ms)
  }

  let immediateCalls = 0
  const ok = await executeWithSingleRetry(async () => {
    immediateCalls += 1
    return 42
  }, 1000, wait)
  assert.equal(ok, 42)
  assert.equal(immediateCalls, 1)
  assert.deepEqual(waits, [])

  let retryCalls = 0
  const recovered = await executeWithSingleRetry(async () => {
    retryCalls += 1
    if (retryCalls === 1) throw new Error('network blip')
    return 250
  }, 1000, wait)
  assert.equal(recovered, 250)
  assert.equal(retryCalls, 2)
  assert.deepEqual(waits, [1000])

  let failCalls = 0
  waits.length = 0
  await assert.rejects(
    () =>
      executeWithSingleRetry(async () => {
        failCalls += 1
        throw new Error(`fail-${failCalls}`)
      }, 1000, wait),
    /fail-2/,
  )
  assert.equal(failCalls, 2)
  assert.deepEqual(waits, [1000])
})

test('normalizeStudySession and resolveSessionDifficulty prioritize schema fields', () => {
  const normalized = normalizeStudySession({
    id: 'sess-1',
    status: 'active',
    started_at: '2026-12-26T18:00:00.000Z',
    target_minutes: 25,
    total_paused_seconds: 0,
    deadline_id: 'dl-9',
    difficulty_snapshot: 'strict',
    difficulty_mode: 'cozy',
  })
  assert.ok(normalized)
  assert.equal(normalized.deadline_id, 'dl-9')
  assert.equal(normalized.difficulty_snapshot, 'strict')
  assert.equal(
    resolveSessionDifficulty(normalized, {
      username: 'mochi',
      total_xp: 0,
      fish: 0,
      streak_count: 0,
      difficulty_mode: 'cozy',
    }),
    'strict',
  )
})

test('calculateExpectedReward matches SQL Boss Quest floor(base * 1.2) with min 5 minutes', () => {
  assert.equal(calculateExpectedReward(25, false), 250)
  assert.equal(calculateExpectedReward(25, true), 300)
  assert.equal(calculateExpectedReward(5, false), 50)
  assert.equal(calculateExpectedReward(5, true), 60)
  assert.equal(calculateExpectedReward(1, false), 50)
  assert.equal(calculateExpectedReward(1, true), 60)
  assert.equal(calculateExpectedReward(0, false), 50)
})

test('calculateExpectedRewards applies staffed perks with exact integer floor and 25m Fish Pond gate', () => {
  // 14 min base = 140; Library +15% -> floor(140 * 115 / 100) = 161; Fish Pond skipped under 25m
  assert.deepEqual(
    calculateExpectedRewards(14, false, {
      xpBonusPct: 15,
      fishBonusPct: 0,
      bossQuestBonusPct: 15,
      fishPondFlatBonus: 50,
    }),
    { xp: 161, fish: 140 },
  )

  // 25 min base = 250; Boss Quest +20% + Observatory +10% = +30%; Hut +4%; Library +10%; Bakery +5%; Pond +30
  assert.deepEqual(
    calculateExpectedRewards(25, true, {
      xpBonusPct: 14,
      fishBonusPct: 9,
      bossQuestBonusPct: 10,
      fishPondFlatBonus: 30,
    }),
    {
      xp: Math.floor((250 * 144) / 100),
      fish: Math.floor((250 * 139) / 100) + 30,
    },
  )
})

test('extractCompletionRewards and normalizeStudySession parse xp_awarded and fish_awarded', () => {
  assert.deepEqual(
    extractCompletionRewards({ xp_awarded: 360, fish_awarded: 410 }),
    { xpAwarded: 360, fishAwarded: 410 },
  )
  assert.deepEqual(
    extractCompletionRewards([{ xp_awarded: '120', fish_awarded: '170' }]),
    { xpAwarded: 120, fishAwarded: 170 },
  )
  assert.deepEqual(extractCompletionRewards({ xp_awarded: 200 }), {
    xpAwarded: 200,
    fishAwarded: null,
  })
  assert.deepEqual(extractCompletionRewards(250), { xpAwarded: 250, fishAwarded: 250 })
  assert.deepEqual(extractCompletionRewards(null), { xpAwarded: null, fishAwarded: null })

  const normalized = normalizeStudySession({
    id: 'sess-fish',
    status: 'completed',
    started_at: '2026-12-28T10:00:00.000Z',
    target_minutes: 25,
    total_paused_seconds: 0,
    xp_awarded: 300,
    fish_awarded: '350',
  })
  assert.ok(normalized)
  assert.equal(normalized.xp_awarded, 300)
  assert.equal(normalized.fish_awarded, 350)
})

test('validateUsername trims and enforces 2..20 character bounds', () => {
  assert.equal(validateUsername(' ').ok, false)
  assert.equal(validateUsername(' a ').ok, false)
  assert.equal(validateUsername('a'.repeat(21)).ok, false)
  assert.deepEqual(validateUsername('  MochiFan  '), { ok: true, value: 'MochiFan' })
  assert.equal(validateUsername('ab').ok, true)
  assert.equal(validateUsername('a'.repeat(20)).ok, true)
})

test('computeClockOffsetMs uses RTT midpoint and rejects zero timestamp', () => {
  const t0 = Date.parse('2026-12-27T12:00:00.000Z')
  const t1 = t0 + 400
  const serverAtMidpoint = t0 + 200
  assert.equal(computeClockOffsetMs(new Date(serverAtMidpoint).toISOString(), t0, t1), 0)

  const serverAhead = t0 + 200 + 5_000
  assert.equal(computeClockOffsetMs(new Date(serverAhead).toISOString(), t0, t1), 5_000)

  assert.equal(computeClockOffsetMs(0, t0, t1), 0)
  assert.equal(computeClockOffsetMs(serverAhead, t0, Number.NaN), 0)
})

test('getEffectiveStreakCount decays streaks older than yesterday UTC', () => {
  const nowMs = Date.parse('2026-12-27T15:00:00.000Z')

  assert.equal(getEffectiveStreakCount(5, '2026-12-27', nowMs), 5)
  assert.equal(getEffectiveStreakCount(5, '2026-12-26', nowMs), 5)
  assert.equal(getEffectiveStreakCount(5, '2026-12-25', nowMs), 0)
  assert.equal(getEffectiveStreakCount(5, null, nowMs), 0)
  assert.equal(getEffectiveStreakCount(5, 'invalid-date', nowMs), 0)
  assert.equal(getEffectiveStreakCount(0, '2026-12-27', nowMs), 0)
})
