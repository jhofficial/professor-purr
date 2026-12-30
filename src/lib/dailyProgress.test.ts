import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeDailyProgress,
  formatSessionTimestamp,
  formatSessionXp,
  isSameLocalDay,
} from './dailyProgress.ts'
import type { StudySession } from './focusSession.ts'

test('isSameLocalDay matches local calendar dates and rejects invalid timestamps', () => {
  const ref = new Date(2026, 11, 26, 15, 30, 0)
  const sameDayMorning = new Date(2026, 11, 26, 0, 5, 0)
  const yesterday = new Date(2026, 11, 25, 23, 59, 0)

  assert.equal(isSameLocalDay(sameDayMorning.toISOString(), ref.getTime()), true)
  assert.equal(isSameLocalDay(yesterday.toISOString(), ref.getTime()), false)
  assert.equal(isSameLocalDay('not-a-date', ref.getTime()), false)
})

test('computeDailyProgress aggregates only today completed sessions and boss quests', () => {
  const now = new Date(2026, 11, 26, 18, 0, 0)
  const earlierToday = new Date(2026, 11, 26, 10, 0, 0).toISOString()
  const afternoonToday = new Date(2026, 11, 26, 14, 0, 0).toISOString()
  const yesterday = new Date(2026, 11, 25, 18, 0, 0).toISOString()

  const sessions: StudySession[] = [
    {
      id: '1',
      status: 'completed',
      started_at: earlierToday,
      ended_at: earlierToday,
      target_minutes: 25,
      total_paused_seconds: 0,
      xp_awarded: 300,
      deadline_id: 'dl-1',
    },
    {
      id: '2',
      status: 'completed',
      started_at: afternoonToday,
      ended_at: afternoonToday,
      target_minutes: 15,
      total_paused_seconds: 0,
      xp_awarded: 150,
      deadline_id: null,
    },
    {
      id: '3',
      status: 'abandoned',
      started_at: afternoonToday,
      ended_at: afternoonToday,
      target_minutes: 30,
      total_paused_seconds: 0,
      xp_awarded: -75,
      deadline_id: 'dl-2',
    },
    {
      id: '4',
      status: 'completed',
      started_at: yesterday,
      ended_at: yesterday,
      target_minutes: 60,
      total_paused_seconds: 0,
      xp_awarded: 600,
      deadline_id: 'dl-3',
    },
  ]

  const summary = computeDailyProgress(sessions, now.getTime())
  assert.deepEqual(summary, {
    minutesCompleted: 40,
    minutesGoal: 25,
    sessionsCompleted: 2,
    sessionsGoal: 2,
    bossQuestsCompleted: 1,
    bossQuestsGoal: 1,
  })
})

test('formatSessionXp and formatSessionTimestamp handle positive, negative, and missing values', () => {
  assert.equal(formatSessionXp(250), '+250 XP')
  assert.equal(formatSessionXp(-50), '-50 XP')
  assert.equal(formatSessionXp(0), '0 XP')
  assert.equal(formatSessionXp(null), '0 XP')

  assert.equal(formatSessionTimestamp(null), '—')
  assert.equal(formatSessionTimestamp('bad'), '—')
  assert.match(formatSessionTimestamp('2026-12-26T15:30:00Z'), /Dec/)
})
