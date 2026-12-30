import assert from 'node:assert/strict'
import test from 'node:test'
import type { StudySession } from './focusSession.ts'
import {
  MAX_SESSION_NOTE_LENGTH,
  applyLocalNoteChange,
  buildLastSevenDays,
  calculateCurrentStreak,
  computeStudyStats,
  formatFocusDuration,
  reconcileLocalNotesWithRemote,
  resolveSessionNote,
  sanitizeSessionNote,
  selectStreakStatusTier,
  toLocalDateKey,
  type LocalSessionNotesMap,
} from './studyStats.ts'

function makeSession(overrides: Partial<StudySession> & { id: string }): StudySession {
  const defaultDate = new Date(2026, 11, 30, 10, 0, 0).toISOString()
  return {
    status: 'completed',
    started_at: defaultDate,
    ended_at: defaultDate,
    target_minutes: 25,
    total_paused_seconds: 0,
    ...overrides,
  }
}

function localIso(year: number, monthIndex: number, day: number, hour = 12, minute = 0): string {
  return new Date(year, monthIndex, day, hour, minute, 0).toISOString()
}

test('calculateCurrentStreak returns 0 for empty or non-completed sessions', () => {
  const nowMs = new Date(2026, 11, 30, 15, 0, 0).getTime()
  assert.equal(calculateCurrentStreak([], nowMs), 0)

  const sessions: StudySession[] = [
    makeSession({ id: '1', status: 'abandoned', ended_at: localIso(2026, 11, 30, 9) }),
    makeSession({ id: '2', status: 'active', started_at: localIso(2026, 11, 30, 14), ended_at: null }),
    makeSession({ id: '3', status: 'paused', started_at: localIso(2026, 11, 29, 14), ended_at: null }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 0)
})

test('calculateCurrentStreak counts consecutive days ending today', () => {
  const nowMs = new Date(2026, 11, 30, 18, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: '1', ended_at: localIso(2026, 11, 30, 10) }),
    makeSession({ id: '2', ended_at: localIso(2026, 11, 29, 20) }),
    makeSession({ id: '3', ended_at: localIso(2026, 11, 28, 8) }),
    // Gap on Dec 27 stops streak before Dec 26.
    makeSession({ id: '4', ended_at: localIso(2026, 11, 26, 15) }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 3)
})

test('calculateCurrentStreak applies yesterday grace period when today has no session yet', () => {
  const nowMs = new Date(2026, 11, 30, 8, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: '1', ended_at: localIso(2026, 11, 29, 21) }),
    makeSession({ id: '2', ended_at: localIso(2026, 11, 28, 17) }),
    makeSession({ id: '3', ended_at: localIso(2026, 11, 27, 11) }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 3)
})

test('calculateCurrentStreak resets to 0 after a full missed day', () => {
  const nowMs = new Date(2026, 11, 30, 9, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: '1', ended_at: localIso(2026, 11, 28, 22) }),
    makeSession({ id: '2', ended_at: localIso(2026, 11, 27, 19) }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 0)
})

test('calculateCurrentStreak deduplicates multiple sessions on the same local day', () => {
  const nowMs = new Date(2026, 11, 30, 19, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: '1', ended_at: localIso(2026, 11, 30, 8) }),
    makeSession({ id: '2', ended_at: localIso(2026, 11, 30, 12) }),
    makeSession({ id: '3', ended_at: localIso(2026, 11, 30, 17) }),
    makeSession({ id: '4', ended_at: localIso(2026, 11, 29, 23, 55) }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 2)
})

test('calculateCurrentStreak respects local calendar day boundaries', () => {
  const nowMs = new Date(2026, 11, 30, 0, 15, 0).getTime()
  const lateLastNight = localIso(2026, 11, 29, 23, 55)
  const justAfterMidnight = localIso(2026, 11, 30, 0, 5)

  assert.equal(
    toLocalDateKey(new Date(2026, 11, 29, 23, 55)),
    '2026-12-29',
  )
  assert.equal(
    toLocalDateKey(new Date(2026, 11, 30, 0, 5)),
    '2026-12-30',
  )

  const sessions: StudySession[] = [
    makeSession({ id: '1', ended_at: lateLastNight }),
    makeSession({ id: '2', ended_at: justAfterMidnight }),
  ]
  assert.equal(calculateCurrentStreak(sessions, nowMs), 2)
})

test('buildLastSevenDays orders oldest to today and aggregates only completed sessions', () => {
  const nowMs = new Date(2026, 11, 30, 16, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: 'today-1', target_minutes: 25, ended_at: localIso(2026, 11, 30, 9) }),
    makeSession({ id: 'today-2', target_minutes: 35, ended_at: localIso(2026, 11, 30, 13) }),
    makeSession({ id: 'today-abandoned', status: 'abandoned', target_minutes: 50, ended_at: localIso(2026, 11, 30, 14) }),
    makeSession({ id: 'day-6-ago', target_minutes: 20, ended_at: localIso(2026, 11, 24, 10) }),
    makeSession({ id: 'day-7-ago', target_minutes: 90, ended_at: localIso(2026, 11, 23, 23) }),
  ]

  const strip = buildLastSevenDays(sessions, nowMs)
  assert.equal(strip.length, 7)
  assert.equal(strip[0].dateKey, '2026-12-24')
  assert.equal(strip[0].minutes, 20)
  assert.equal(strip[0].sessionCount, 1)
  assert.equal(strip[0].isActive, true)
  assert.equal(strip[0].isToday, false)

  assert.equal(strip[3].dateKey, '2026-12-27')
  assert.equal(strip[3].minutes, 0)
  assert.equal(strip[3].isActive, false)

  assert.equal(strip[6].dateKey, '2026-12-30')
  assert.equal(strip[6].minutes, 60)
  assert.equal(strip[6].sessionCount, 2)
  assert.equal(strip[6].isToday, true)
  assert.equal(strip[6].isActive, true)
})

test('computeStudyStats, formatFocusDuration, and selectStreakStatusTier work as expected', () => {
  const nowMs = new Date(2026, 11, 30, 16, 0, 0).getTime()
  const sessions: StudySession[] = [
    makeSession({ id: '1', target_minutes: 25, ended_at: localIso(2026, 11, 30, 9) }),
    makeSession({ id: '2', target_minutes: 50, ended_at: localIso(2026, 11, 29, 10) }),
    makeSession({ id: '3', target_minutes: 60, ended_at: localIso(2026, 11, 20, 10) }),
    makeSession({ id: '4', status: 'abandoned', target_minutes: 45, ended_at: localIso(2026, 11, 30, 11) }),
  ]

  const stats = computeStudyStats(sessions, nowMs)
  assert.equal(stats.currentStreakDays, 2)
  assert.equal(stats.totalMinutes, 135)
  assert.equal(stats.completedSessionsCount, 3)

  assert.equal(formatFocusDuration(0), '0m')
  assert.equal(formatFocusDuration(45), '45m')
  assert.equal(formatFocusDuration(60), '1h')
  assert.equal(formatFocusDuration(135), '2h 15m')

  assert.equal(selectStreakStatusTier(0), 'zero')
  assert.equal(selectStreakStatusTier(1), 'one')
  assert.equal(selectStreakStatusTier(2), 'two')
  assert.equal(selectStreakStatusTier(5), 'threePlus')
  assert.equal(selectStreakStatusTier(7), 'sevenPlus')
})

test('session note sanitization and clearing prevent stale cached values from resurrecting', () => {
  assert.equal(sanitizeSessionNote('   '), null)
  assert.equal(sanitizeSessionNote(null), null)
  assert.equal(sanitizeSessionNote('  Chapter 3 notes  '), 'Chapter 3 notes')
  assert.equal(
    sanitizeSessionNote('x'.repeat(MAX_SESSION_NOTE_LENGTH + 25))?.length,
    MAX_SESSION_NOTE_LENGTH,
  )

  let localMap: LocalSessionNotesMap = {}
  localMap = applyLocalNoteChange(localMap, 's1', 'Draft note', false)
  assert.deepEqual(localMap.s1, { text: 'Draft note', synced: false })

  // Clearing removes key completely from local cache.
  localMap = applyLocalNoteChange(localMap, 's1', '', true)
  assert.equal('s1' in localMap, false)

  // Previously synced cached note is purged when DB returns null.
  const syncedCache: LocalSessionNotesMap = {
    s2: { text: 'Old DB note', synced: true },
    s3: { text: 'Offline local note', synced: false },
  }
  const remoteSessions: StudySession[] = [
    makeSession({ id: 's2', note: null }),
    makeSession({ id: 's3', note: null }),
    makeSession({ id: 's4', note: 'Fresh DB note' }),
  ]

  const reconciled = reconcileLocalNotesWithRemote(syncedCache, remoteSessions, true)
  assert.equal('s2' in reconciled, false)
  assert.deepEqual(reconciled.s3, { text: 'Offline local note', synced: false })
  assert.deepEqual(reconciled.s4, { text: 'Fresh DB note', synced: true })

  assert.equal(resolveSessionNote(remoteSessions[0], reconciled, true), null)
  assert.equal(resolveSessionNote(remoteSessions[1], reconciled, true), 'Offline local note')
  assert.equal(resolveSessionNote(remoteSessions[2], reconciled, true), 'Fresh DB note')

  // Pre-migration fallback keeps local note visible.
  assert.equal(resolveSessionNote(remoteSessions[0], syncedCache, false), 'Old DB note')
})
