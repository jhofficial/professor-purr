export const MAX_DAILY_AFFECTION_PETS = 5
export const AFFECTION_MAX_HEARTS = 5
export const CAT_AFFECTION_STORAGE_PREFIX = 'professor_purr_cat_affection_v1'

export interface CatAffectionRecord {
  affection: number
  lastPettedAt: string | null
  dailyPetsCount: number
  dailyPetsDate: string | null
}

export type CatAffectionMap = Record<string, CatAffectionRecord>

export interface AffectionTier {
  hearts: number
  maxHearts: number
  label: string
  nextThreshold: number | null
}

export interface ApplyPetResult {
  nextRecord: CatAffectionRecord
  gainedPoint: boolean
  dailyUsed: number
  remainingToday: number
}

const AFFECTION_TIERS: readonly {
  min: number
  hearts: number
  label: string
}[] = [
  { min: 0, hearts: 0, label: 'Shy Acquaintance' },
  { min: 3, hearts: 1, label: 'Curious Buddy' },
  { min: 10, hearts: 2, label: 'Study Sidekick' },
  { min: 20, hearts: 3, label: 'Loyal Companion' },
  { min: 35, hearts: 4, label: 'Purrfect Partner' },
  { min: 55, hearts: 5, label: 'Soulmate' },
]

export function createEmptyAffectionRecord(): CatAffectionRecord {
  return {
    affection: 0,
    lastPettedAt: null,
    dailyPetsCount: 0,
    dailyPetsDate: null,
  }
}

export function getUtcDateKey(nowMs = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now()
  return new Date(safeMs).toISOString().slice(0, 10)
}

function sanitizeNonNegInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function sanitizeStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

export function normalizeAffectionRecord(raw: unknown): CatAffectionRecord {
  if (!raw || typeof raw !== 'object') return createEmptyAffectionRecord()
  const rec = raw as Record<string, unknown>
  return {
    affection: sanitizeNonNegInt(rec.affection),
    lastPettedAt: sanitizeStringOrNull(rec.lastPettedAt ?? rec.last_petted_at),
    dailyPetsCount: sanitizeNonNegInt(rec.dailyPetsCount ?? rec.daily_pets_count),
    dailyPetsDate: sanitizeStringOrNull(rec.dailyPetsDate ?? rec.daily_pets_date),
  }
}

export function getDailyPetsUsed(
  record: CatAffectionRecord | null | undefined,
  todayUtc = getUtcDateKey(),
): number {
  if (!record || record.dailyPetsDate !== todayUtc) return 0
  return sanitizeNonNegInt(record.dailyPetsCount)
}

export function applyPetToAffection(
  record: CatAffectionRecord | null | undefined,
  nowMs = Date.now(),
): ApplyPetResult {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now()
  const todayUtc = getUtcDateKey(safeNowMs)
  const base = record ? normalizeAffectionRecord(record) : createEmptyAffectionRecord()
  const currentDaily = getDailyPetsUsed(base, todayUtc)
  const gainedPoint = currentDaily < MAX_DAILY_AFFECTION_PETS
  const nextDaily = gainedPoint ? currentDaily + 1 : currentDaily
  const nextAffection = gainedPoint ? base.affection + 1 : base.affection

  return {
    nextRecord: {
      affection: nextAffection,
      lastPettedAt: new Date(safeNowMs).toISOString(),
      dailyPetsCount: nextDaily,
      dailyPetsDate: todayUtc,
    },
    gainedPoint,
    dailyUsed: nextDaily,
    remainingToday: Math.max(0, MAX_DAILY_AFFECTION_PETS - nextDaily),
  }
}

export function getAffectionTier(affection: number): AffectionTier {
  const pts = sanitizeNonNegInt(affection)
  let tierIndex = 0
  for (let i = 0; i < AFFECTION_TIERS.length; i += 1) {
    if (pts >= AFFECTION_TIERS[i].min) {
      tierIndex = i
    }
  }
  const current = AFFECTION_TIERS[tierIndex]
  const next = AFFECTION_TIERS[tierIndex + 1] ?? null
  return {
    hearts: current.hearts,
    maxHearts: AFFECTION_MAX_HEARTS,
    label: current.label,
    nextThreshold: next ? next.min : null,
  }
}

function pickNewerTimestamp(a: string | null, b: string | null): string | null {
  if (!a) return b
  if (!b) return a
  const aMs = Date.parse(a)
  const bMs = Date.parse(b)
  if (!Number.isFinite(aMs)) return b
  if (!Number.isFinite(bMs)) return a
  return bMs >= aMs ? b : a
}

export function mergeAffectionRecords(
  local: CatAffectionRecord | null | undefined,
  remote: CatAffectionRecord | null | undefined,
): CatAffectionRecord {
  const a = local ? normalizeAffectionRecord(local) : createEmptyAffectionRecord()
  const b = remote ? normalizeAffectionRecord(remote) : createEmptyAffectionRecord()

  let dailyPetsDate: string | null = null
  let dailyPetsCount = 0

  if (a.dailyPetsDate && b.dailyPetsDate) {
    if (a.dailyPetsDate > b.dailyPetsDate) {
      dailyPetsDate = a.dailyPetsDate
      dailyPetsCount = a.dailyPetsCount
    } else if (b.dailyPetsDate > a.dailyPetsDate) {
      dailyPetsDate = b.dailyPetsDate
      dailyPetsCount = b.dailyPetsCount
    } else {
      dailyPetsDate = a.dailyPetsDate
      dailyPetsCount = Math.max(a.dailyPetsCount, b.dailyPetsCount)
    }
  } else if (a.dailyPetsDate) {
    dailyPetsDate = a.dailyPetsDate
    dailyPetsCount = a.dailyPetsCount
  } else if (b.dailyPetsDate) {
    dailyPetsDate = b.dailyPetsDate
    dailyPetsCount = b.dailyPetsCount
  }

  return {
    affection: Math.max(a.affection, b.affection),
    lastPettedAt: pickNewerTimestamp(a.lastPettedAt, b.lastPettedAt),
    dailyPetsCount,
    dailyPetsDate,
  }
}

export function mergeAffectionMaps(
  localMap: CatAffectionMap,
  remoteMap: CatAffectionMap,
): CatAffectionMap {
  const merged: CatAffectionMap = {}
  const keys = new Set([...Object.keys(localMap), ...Object.keys(remoteMap)])
  for (const key of keys) {
    merged[key] = mergeAffectionRecords(localMap[key], remoteMap[key])
  }
  return merged
}

export function pickDialogueLine(
  lines: readonly string[],
  lastLine?: string | null,
  rng: () => number = Math.random,
): string {
  if (lines.length === 0) return 'Purr...'
  if (lines.length === 1) return lines[0]

  const candidates =
    typeof lastLine === 'string' && lastLine.length > 0
      ? lines.filter((line) => line !== lastLine)
      : lines
  const pool = candidates.length > 0 ? candidates : lines
  const rawIndex = Math.floor(rng() * pool.length)
  const index = Math.min(pool.length - 1, Math.max(0, rawIndex))
  return pool[index]
}

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { code?: unknown; message?: unknown; details?: unknown }
  const code = typeof err.code === 'string' ? err.code : ''
  if (
    code === '42703' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204'
  ) {
    return true
  }
  const message = typeof err.message === 'string' ? err.message.toLowerCase() : ''
  return (
    message.includes('does not exist') ||
    message.includes('schema cache') ||
    message.includes('could not find the function')
  )
}

function getStorageKey(userId: string): string {
  return `${CAT_AFFECTION_STORAGE_PREFIX}:${userId}`
}

export function readLocalAffection(userId: string): CatAffectionMap {
  if (typeof window === 'undefined' || !userId) return {}
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId))
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: CatAffectionMap = {}
    for (const [catId, value] of Object.entries(parsed)) {
      if (!catId) continue
      result[catId] = normalizeAffectionRecord(value)
    }
    return result
  } catch {
    return {}
  }
}

export function writeLocalAffection(userId: string, map: CatAffectionMap): void {
  if (typeof window === 'undefined' || !userId) return
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(map))
  } catch {
    // Ignore storage quota or Safari Private Mode errors.
  }
}
