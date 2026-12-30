export const DIFFICULTY_MODES = ['cozy', 'balanced', 'strict'] as const
export type DifficultyMode = (typeof DIFFICULTY_MODES)[number]

export const TAB_LEAVE_GRACE_MS = 10_000
export const MIN_TARGET_MINUTES = 5
export const MAX_TARGET_MINUTES = 120

export interface Profile {
  username: string | null
  total_xp: number
  fish: number
  streak_count: number
  difficulty_mode: DifficultyMode
  last_study_date?: string | null
}

export interface CatRow extends Record<string, unknown> {
  id: string
  name?: string | null
  assigned_plot_index?: number | null
  breed?: string | null
  level?: number | null
  xp?: number | null
  fed_until?: string | null
}

export interface StudySession extends Record<string, unknown> {
  id: string
  status: string
  started_at: string
  target_minutes: number
  total_paused_seconds: number
  paused_at?: string | null
  ended_at?: string | null
  xp_awarded?: number | null
  fish_awarded?: number | null
  cat_id?: string | null
  deadline_id?: string | null
  difficulty_snapshot?: string | null
  difficulty_mode?: string | null
  difficulty?: string | null
  note?: string | null
}

export type SessionOutcome =
  | { kind: 'completed'; sessionId?: string; xpAwarded: number | null; fishAwarded: number | null }
  | { kind: 'failed_strict'; xpPenalty: number | null }
  | { kind: 'expired' }
  | { kind: 'abandoned'; difficulty: DifficultyMode; xpPenalty: number | null }

export interface CompletionRewards {
  xpAwarded: number | null
  fishAwarded: number | null
}

export const DIFFICULTY_PENALTIES: Record<
  DifficultyMode,
  { label: string; summary: string; escapeWarning: string }
> = {
  cozy: {
    label: 'Cozy',
    summary: 'Tab switches ignored · Escape: 0 XP penalty',
    escapeWarning:
      'Cozy mode: Giving up carries 0 XP penalty and keeps your streak intact.',
  },
  balanced: {
    label: 'Balanced',
    summary: '10s tab-leave grace -> pause (15m max) · Escape: -25% XP',
    escapeWarning: 'Balanced mode: Giving up applies a -25% XP penalty.',
  },
  strict: {
    label: 'Strict',
    summary: '10s tab-leave grace -> fail · Escape: -50% XP + streak reset',
    escapeWarning:
      'Strict mode: Giving up applies a -50% XP penalty and resets your streak.',
  },
}

export function clampTargetMinutes(value: number): number {
  if (!Number.isFinite(value)) return 25
  return Math.min(MAX_TARGET_MINUTES, Math.max(MIN_TARGET_MINUTES, Math.round(value)))
}

export function computeClockOffsetMs(
  serverTime: unknown,
  localNowMs = Date.now(),
  responseReceivedMs?: number,
): number {
  const raw = Array.isArray(serverTime) ? serverTime[0] : serverTime
  if (typeof raw !== 'string' && !(raw instanceof Date) && typeof raw !== 'number') {
    return 0
  }
  const serverMs = new Date(raw).getTime()
  if (!Number.isFinite(serverMs) || serverMs <= 0 || !Number.isFinite(localNowMs)) {
    return 0
  }
  if (responseReceivedMs !== undefined) {
    if (!Number.isFinite(responseReceivedMs)) return 0
    return serverMs - (localNowMs + responseReceivedMs) / 2
  }
  return serverMs - localNowMs
}

export function getEffectiveStreakCount(
  streakCount: number | null | undefined,
  lastStudyDate: string | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof streakCount !== 'number' || !Number.isFinite(streakCount) || streakCount <= 0) {
    return 0
  }
  if (typeof lastStudyDate !== 'string') return 0
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(lastStudyDate.trim())
  if (!match) return 0

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const lastUtcMidnight = Date.UTC(year, month - 1, day)
  if (!Number.isFinite(lastUtcMidnight) || !Number.isFinite(nowMs)) return 0

  const now = new Date(nowMs)
  const todayUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const yesterdayUtcMidnight = todayUtcMidnight - 86_400_000
  return lastUtcMidnight >= yesterdayUtcMidnight ? Math.floor(streakCount) : 0
}

export function getSyncedNowMs(
  clockOffsetMs: number,
  localNowMs = Date.now(),
): number {
  return localNowMs + (Number.isFinite(clockOffsetMs) ? clockOffsetMs : 0)
}

export async function executeWithSingleRetry<T>(
  operation: () => Promise<T>,
  delayMs = 1000,
  wait: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  try {
    return await operation()
  } catch {
    await wait(delayMs)
    return await operation()
  }
}

export function calculateExpectedReward(
  targetMinutes: number,
  hasBossQuest: boolean,
): number {
  const base = clampTargetMinutes(targetMinutes) * 10
  return hasBossQuest ? Math.floor((base * 120) / 100) : base
}

export function calculateExpectedRewards(
  targetMinutes: number,
  hasBossQuest: boolean,
  buffs?: {
    xpBonusPct?: number
    fishBonusPct?: number
    bossQuestBonusPct?: number
    fishPondFlatBonus?: number
  },
): { xp: number; fish: number } {
  const minutes = clampTargetMinutes(targetMinutes)
  const base = minutes * 10
  const bossPct = hasBossQuest ? 20 + (buffs?.bossQuestBonusPct ?? 0) : 0
  const xp = Math.floor((base * (100 + bossPct + (buffs?.xpBonusPct ?? 0))) / 100)
  const fishFlat = minutes >= 25 ? (buffs?.fishPondFlatBonus ?? 0) : 0
  const fish =
    Math.floor((base * (100 + bossPct + (buffs?.fishBonusPct ?? 0))) / 100) + fishFlat
  return { xp, fish }
}

export function validateUsername(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed.length < 2 || trimmed.length > 20) {
    return { ok: false, error: 'Username must be between 2 and 20 characters.' }
  }
  return { ok: true, value: trimmed }
}

export function calculateRemainingMs(
  session: Pick<
    StudySession,
    'started_at' | 'target_minutes' | 'total_paused_seconds' | 'status' | 'paused_at'
  >,
  nowMs: number,
  pausedFallbackMs?: number,
): number {
  const totalMs = Math.max(0, Number(session.target_minutes) || 0) * 60_000
  const startedAtMs = Date.parse(session.started_at)
  if (!Number.isFinite(startedAtMs)) return totalMs

  let referenceNowMs = nowMs
  if (session.status === 'paused') {
    const parsedPausedAt =
      typeof session.paused_at === 'string' ? Date.parse(session.paused_at) : Number.NaN
    referenceNowMs = Number.isFinite(parsedPausedAt)
      ? parsedPausedAt
      : (pausedFallbackMs ?? nowMs)
  }

  const pausedMs = Math.max(0, Number(session.total_paused_seconds) || 0) * 1000
  const elapsedMs = Math.max(0, referenceNowMs - startedAtMs - pausedMs)
  return Math.max(0, Math.min(totalMs, totalMs - elapsedMs))
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function hasExceededTabLeaveGrace(
  hiddenAtMs: number | null,
  nowMs: number,
  graceMs = TAB_LEAVE_GRACE_MS,
): boolean {
  return hiddenAtMs !== null && nowMs - hiddenAtMs >= graceMs
}

const RESUME_STATUS_KEYS = [
  'status',
  'result',
  'outcome',
  'state',
  'resume_study_session',
] as const

export function isResumeExpired(rpcData: unknown): boolean {
  if (typeof rpcData === 'string') {
    return rpcData.trim().toLowerCase() === 'expired'
  }
  if (Array.isArray(rpcData)) {
    return rpcData.length > 0 && isResumeExpired(rpcData[0])
  }
  if (rpcData && typeof rpcData === 'object') {
    const record = rpcData as Record<string, unknown>
    for (const key of RESUME_STATUS_KEYS) {
      const val = record[key]
      if (typeof val === 'string' && val.trim().toLowerCase() === 'expired') {
        return true
      }
    }
  }
  return false
}

export function normalizeStudySession(data: unknown): StudySession | null {
  const candidate = Array.isArray(data) ? data[0] : data
  if (!candidate || typeof candidate !== 'object') return null

  const row = candidate as Record<string, unknown>
  if (typeof row.id !== 'string' || row.id.trim().length === 0) return null
  if (typeof row.status !== 'string' || row.status.trim().length === 0) return null
  if (typeof row.started_at !== 'string' || !Number.isFinite(Date.parse(row.started_at))) {
    return null
  }

  const targetMinutes = Number(row.target_minutes)
  if (!Number.isFinite(targetMinutes)) return null

  const totalPausedSeconds = Number(row.total_paused_seconds ?? 0)
  let xpAwarded: number | null = null
  if (typeof row.xp_awarded === 'number' && Number.isFinite(row.xp_awarded)) {
    xpAwarded = row.xp_awarded
  } else if (typeof row.xp_awarded === 'string' && row.xp_awarded.trim().length > 0) {
    const parsedXp = Number(row.xp_awarded)
    if (Number.isFinite(parsedXp)) xpAwarded = parsedXp
  }

  let fishAwarded: number | null = null
  if (typeof row.fish_awarded === 'number' && Number.isFinite(row.fish_awarded)) {
    fishAwarded = row.fish_awarded
  } else if (typeof row.fish_awarded === 'string' && row.fish_awarded.trim().length > 0) {
    const parsedFish = Number(row.fish_awarded)
    if (Number.isFinite(parsedFish)) fishAwarded = parsedFish
  }

  return {
    ...row,
    id: row.id,
    status: row.status,
    started_at: row.started_at,
    target_minutes: targetMinutes,
    total_paused_seconds: Number.isFinite(totalPausedSeconds) ? totalPausedSeconds : 0,
    paused_at: typeof row.paused_at === 'string' ? row.paused_at : null,
    ended_at: typeof row.ended_at === 'string' ? row.ended_at : null,
    xp_awarded: xpAwarded,
    fish_awarded: fishAwarded,
    cat_id: typeof row.cat_id === 'string' ? row.cat_id : null,
    deadline_id: typeof row.deadline_id === 'string' ? row.deadline_id : null,
    difficulty_snapshot:
      typeof row.difficulty_snapshot === 'string' ? row.difficulty_snapshot : null,
    difficulty_mode:
      typeof row.difficulty_mode === 'string' ? row.difficulty_mode : null,
    difficulty: typeof row.difficulty === 'string' ? row.difficulty : null,
    note:
      typeof row.note === 'string' && row.note.trim().length > 0
        ? row.note.trim()
        : null,
  }
}

export function extractXpAmount(
  rpcData: unknown,
  keys: readonly string[],
): number | null {
  if (typeof rpcData === 'number' && Number.isFinite(rpcData)) return rpcData
  if (Array.isArray(rpcData)) {
    return rpcData.length > 0 ? extractXpAmount(rpcData[0], keys) : null
  }
  if (rpcData && typeof rpcData === 'object') {
    const record = rpcData as Record<string, unknown>
    for (const key of keys) {
      const value = record[key]
      if (typeof value === 'number' && Number.isFinite(value)) return value
      if (typeof value === 'string' && value.trim().length > 0) {
        const parsed = Number(value)
        if (Number.isFinite(parsed)) return parsed
      }
    }
  }
  return null
}

const XP_REWARD_KEYS = [
  'xp_awarded',
  'awarded_xp',
  'xp_earned',
  'xp_gained',
  'xp_delta',
  'xp',
] as const

const FISH_REWARD_KEYS = [
  'fish_awarded',
  'awarded_fish',
  'fish_earned',
  'fish_gained',
  'fish_delta',
  'fish',
] as const

export function extractCompletionRewards(rpcData: unknown): CompletionRewards {
  if (typeof rpcData === 'number' && Number.isFinite(rpcData)) {
    return { xpAwarded: rpcData, fishAwarded: rpcData }
  }
  if (Array.isArray(rpcData)) {
    return rpcData.length > 0
      ? extractCompletionRewards(rpcData[0])
      : { xpAwarded: null, fishAwarded: null }
  }
  if (rpcData && typeof rpcData === 'object') {
    return {
      xpAwarded: extractXpAmount(rpcData, XP_REWARD_KEYS),
      fishAwarded: extractXpAmount(rpcData, FISH_REWARD_KEYS),
    }
  }
  return { xpAwarded: null, fishAwarded: null }
}

export function isDifficultyMode(value: unknown): value is DifficultyMode {
  return (
    typeof value === 'string' &&
    (DIFFICULTY_MODES as readonly string[]).includes(value)
  )
}

export function resolveSessionDifficulty(
  session: StudySession,
  profile: Profile | null,
): DifficultyMode {
  if (isDifficultyMode(session.difficulty_snapshot)) return session.difficulty_snapshot
  if (isDifficultyMode(session.difficulty_mode)) return session.difficulty_mode
  if (isDifficultyMode(session.difficulty)) return session.difficulty
  if (profile && isDifficultyMode(profile.difficulty_mode)) {
    return profile.difficulty_mode
  }
  return 'balanced'
}

export function getCatDisplayName(cat: CatRow | undefined | null): string {
  if (cat && typeof cat.name === 'string' && cat.name.trim().length > 0) {
    return cat.name.trim()
  }
  if (cat && typeof cat.id === 'string' && cat.id.length > 0) {
    return `Cat ${cat.id.slice(0, 6)}`
  }
  return 'Focus Cat'
}
