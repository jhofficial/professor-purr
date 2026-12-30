import type { StudySession } from './focusSession.ts'

export const DAILY_MINUTES_GOAL = 25
export const DAILY_SESSIONS_GOAL = 2
export const DAILY_BOSS_QUESTS_GOAL = 1

export interface DailyProgressSummary {
  minutesCompleted: number
  minutesGoal: number
  sessionsCompleted: number
  sessionsGoal: number
  bossQuestsCompleted: number
  bossQuestsGoal: number
}

export function isSameLocalDay(isoTimestamp: string, referenceMs: number): boolean {
  const parsedMs = Date.parse(isoTimestamp)
  if (!Number.isFinite(parsedMs) || !Number.isFinite(referenceMs)) return false
  const target = new Date(parsedMs)
  const ref = new Date(referenceMs)
  return (
    target.getFullYear() === ref.getFullYear() &&
    target.getMonth() === ref.getMonth() &&
    target.getDate() === ref.getDate()
  )
}

export function computeDailyProgress(
  sessions: readonly StudySession[],
  nowMs: number,
): DailyProgressSummary {
  let minutesCompleted = 0
  let sessionsCompleted = 0
  let bossQuestsCompleted = 0

  for (const session of sessions) {
    if (session.status !== 'completed') continue
    const timestamp = session.ended_at ?? session.started_at
    if (!timestamp || !isSameLocalDay(timestamp, nowMs)) continue

    minutesCompleted += Math.max(0, Number(session.target_minutes) || 0)
    sessionsCompleted += 1
    if (typeof session.deadline_id === 'string' && session.deadline_id.trim().length > 0) {
      bossQuestsCompleted += 1
    }
  }

  return {
    minutesCompleted,
    minutesGoal: DAILY_MINUTES_GOAL,
    sessionsCompleted,
    sessionsGoal: DAILY_SESSIONS_GOAL,
    bossQuestsCompleted,
    bossQuestsGoal: DAILY_BOSS_QUESTS_GOAL,
  }
}

export function formatSessionXp(xpAwarded: number | null | undefined): string {
  if (typeof xpAwarded !== 'number' || !Number.isFinite(xpAwarded) || xpAwarded === 0) {
    return '0 XP'
  }
  return xpAwarded > 0 ? `+${xpAwarded} XP` : `${xpAwarded} XP`
}

export function formatSessionTimestamp(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return '—'
  const parsedMs = Date.parse(isoTimestamp)
  if (!Number.isFinite(parsedMs)) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(parsedMs))
}
