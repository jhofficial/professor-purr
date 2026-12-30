import type { StreakStatusTier } from '../content/studyLogContent.ts'
import type { StudySession } from './focusSession.ts'

export const MAX_SESSION_NOTE_LENGTH = 160
export const SESSION_NOTES_STORAGE_PREFIX = 'professor_purr_session_notes_v1'

export interface DayActivity {
  dateKey: string
  weekdayLabel: string
  fullDateLabel: string
  minutes: number
  sessionCount: number
  isToday: boolean
  isActive: boolean
}

export interface StudyLogStats {
  currentStreakDays: number
  totalMinutes: number
  completedSessionsCount: number
  lastSevenDays: DayActivity[]
}

export interface LocalNoteEntry {
  text: string
  synced: boolean
}

export type LocalSessionNotesMap = Record<string, LocalNoteEntry>

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getSessionCompletionDate(session: StudySession): Date | null {
  const timestamp = session.ended_at ?? session.started_at
  if (typeof timestamp !== 'string' || timestamp.trim().length === 0) return null
  const parsedMs = Date.parse(timestamp)
  if (!Number.isFinite(parsedMs)) return null
  return new Date(parsedMs)
}

function getSafeSessionMinutes(session: StudySession): number {
  const minutes = Number(session.target_minutes)
  if (!Number.isFinite(minutes) || minutes <= 0) return 0
  return Math.round(minutes)
}

export function calculateCurrentStreak(
  sessions: readonly StudySession[],
  nowMs = Date.now(),
): number {
  if (!Number.isFinite(nowMs)) return 0

  const activeDayKeys = new Set<string>()
  for (const session of sessions) {
    if (session.status !== 'completed') continue
    const completedAt = getSessionCompletionDate(session)
    if (!completedAt) continue
    activeDayKeys.add(toLocalDateKey(completedAt))
  }

  if (activeDayKeys.size === 0) return 0

  const today = new Date(nowMs)
  const year = today.getFullYear()
  const month = today.getMonth()
  const day = today.getDate()

  let startOffset = -1
  if (activeDayKeys.has(toLocalDateKey(new Date(year, month, day)))) {
    startOffset = 0
  } else if (activeDayKeys.has(toLocalDateKey(new Date(year, month, day - 1)))) {
    // Yesterday grace period: keep streak alive until today ends.
    startOffset = 1
  } else {
    return 0
  }

  let streak = 0
  for (let offset = startOffset; ; offset += 1) {
    const key = toLocalDateKey(new Date(year, month, day - offset))
    if (!activeDayKeys.has(key)) break
    streak += 1
  }
  return streak
}

export function buildLastSevenDays(
  sessions: readonly StudySession[],
  nowMs = Date.now(),
): DayActivity[] {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now()
  const today = new Date(safeNowMs)
  const year = today.getFullYear()
  const month = today.getMonth()
  const day = today.getDate()

  const totalsByDay = new Map<string, { minutes: number; sessionCount: number }>()
  for (const session of sessions) {
    if (session.status !== 'completed') continue
    const completedAt = getSessionCompletionDate(session)
    if (!completedAt) continue
    const key = toLocalDateKey(completedAt)
    const prev = totalsByDay.get(key) ?? { minutes: 0, sessionCount: 0 }
    totalsByDay.set(key, {
      minutes: prev.minutes + getSafeSessionMinutes(session),
      sessionCount: prev.sessionCount + 1,
    })
  }

  const days: DayActivity[] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(year, month, day - offset)
    const dateKey = toLocalDateKey(date)
    const bucket = totalsByDay.get(dateKey)
    const minutes = bucket?.minutes ?? 0
    const sessionCount = bucket?.sessionCount ?? 0
    days.push({
      dateKey,
      weekdayLabel: WEEKDAY_FORMATTER.format(date),
      fullDateLabel: SHORT_DATE_FORMATTER.format(date),
      minutes,
      sessionCount,
      isToday: offset === 0,
      isActive: sessionCount > 0,
    })
  }
  return days
}

export function computeStudyStats(
  sessions: readonly StudySession[],
  nowMs = Date.now(),
): StudyLogStats {
  let totalMinutes = 0
  let completedSessionsCount = 0

  for (const session of sessions) {
    if (session.status !== 'completed') continue
    totalMinutes += getSafeSessionMinutes(session)
    completedSessionsCount += 1
  }

  return {
    currentStreakDays: calculateCurrentStreak(sessions, nowMs),
    totalMinutes,
    completedSessionsCount,
    lastSevenDays: buildLastSevenDays(sessions, nowMs),
  }
}

export function formatFocusDuration(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return '0m'
  const rounded = Math.round(totalMinutes)
  if (rounded < 60) return `${rounded}m`
  const hours = Math.floor(rounded / 60)
  const remainder = rounded % 60
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`
}

export function selectStreakStatusTier(streakDays: number): StreakStatusTier {
  if (!Number.isFinite(streakDays) || streakDays <= 0) return 'zero'
  if (streakDays === 1) return 'one'
  if (streakDays === 2) return 'two'
  if (streakDays >= 7) return 'sevenPlus'
  return 'threePlus'
}

export function sanitizeSessionNote(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  return trimmed.slice(0, MAX_SESSION_NOTE_LENGTH)
}

export function applyLocalNoteChange(
  map: LocalSessionNotesMap,
  sessionId: string,
  note: string | null,
  synced: boolean,
): LocalSessionNotesMap {
  const next: LocalSessionNotesMap = { ...map }
  const clean = sanitizeSessionNote(note)
  if (clean === null) {
    delete next[sessionId]
  } else {
    next[sessionId] = { text: clean, synced }
  }
  return next
}

export function resolveSessionNote(
  session: StudySession,
  localMap: LocalSessionNotesMap,
  hasRemoteNoteColumn: boolean,
): string | null {
  const remoteNote = sanitizeSessionNote(session.note)
  const localEntry = localMap[session.id]

  if (hasRemoteNoteColumn) {
    if (localEntry && !localEntry.synced) {
      return sanitizeSessionNote(localEntry.text)
    }
    // DB is authoritative once migrated; cleared notes never resurrect from cache.
    return remoteNote
  }

  return localEntry ? sanitizeSessionNote(localEntry.text) : remoteNote
}

export function reconcileLocalNotesWithRemote(
  localMap: LocalSessionNotesMap,
  remoteSessions: readonly StudySession[],
  hasRemoteNoteColumn: boolean,
): LocalSessionNotesMap {
  if (!hasRemoteNoteColumn) return localMap

  const next: LocalSessionNotesMap = { ...localMap }
  for (const session of remoteSessions) {
    const remoteNote = sanitizeSessionNote(session.note)
    const localEntry = next[session.id]

    if (localEntry && !localEntry.synced) {
      continue
    }

    if (remoteNote !== null) {
      next[session.id] = { text: remoteNote, synced: true }
    } else if (localEntry?.synced) {
      // Purge stale synced cache so a DB-cleared note never resurrects.
      delete next[session.id]
    }
  }
  return next
}

function getStorageKey(userId: string): string {
  return `${SESSION_NOTES_STORAGE_PREFIX}:${userId}`
}

export function readLocalSessionNotes(userId: string): LocalSessionNotesMap {
  if (typeof window === 'undefined' || !userId) return {}
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId))
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

    const result: LocalSessionNotesMap = {}
    for (const [sessionId, value] of Object.entries(parsed)) {
      if (!sessionId) continue
      if (typeof value === 'string') {
        const clean = sanitizeSessionNote(value)
        if (clean !== null) {
          result[sessionId] = { text: clean, synced: false }
        }
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        const rec = value as Record<string, unknown>
        const clean = sanitizeSessionNote(
          typeof rec.text === 'string' ? rec.text : null,
        )
        if (clean !== null) {
          result[sessionId] = { text: clean, synced: Boolean(rec.synced) }
        }
      }
    }
    return result
  } catch {
    return {}
  }
}

export function writeLocalSessionNotes(
  userId: string,
  map: LocalSessionNotesMap,
): void {
  if (typeof window === 'undefined' || !userId) return
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(map))
  } catch {
    // Ignore storage quota or Safari Private Mode errors.
  }
}
