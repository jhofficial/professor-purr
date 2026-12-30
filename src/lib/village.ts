export type BuildableBuildingType =
  | 'library'
  | 'bakery'
  | 'garden'
  | 'observatory'
  | 'fish_pond'

export type BuildingType = 'empty' | 'starter_hut' | BuildableBuildingType

export interface VillagePlot {
  id: string
  user_id?: string
  plot_index: number
  building_type: BuildingType | string
  level: number
}

export interface DeadlineRow {
  id: string
  user_id?: string
  title: string
  due_date: string
  completed: boolean
  created_at?: string
}

export const MAX_PLOT_LEVEL = 3

export const MAX_CATS = 6

export const TREAT_FISH_COST = 25

export const BASE_PAUSE_LIMIT_SECONDS = 900

export const PLOT_UPGRADE_COSTS = [200, 500, 1200] as const

export const CAT_ADOPTION_COSTS = [0, 350, 750, 1400, 2200, 3500] as const

export const CAT_BREEDS = [
  'cream',
  'tuxedo',
  'calico',
  'ginger',
  'russian_blue',
  'siamese',
] as const

export type CatBreed = (typeof CAT_BREEDS)[number]

export interface CatBreedMeta {
  label: string
  badgeBg: string
  accentColor: string
  tagline: string
}

export const CAT_BREED_META: Record<CatBreed, CatBreedMeta> = {
  cream: {
    label: 'Cream',
    badgeBg: 'var(--breed-cream)',
    accentColor: '#D99B52',
    tagline: 'Warm milk-tea fur',
  },
  tuxedo: {
    label: 'Tuxedo',
    badgeBg: 'var(--breed-tuxedo)',
    accentColor: '#2F2A28',
    tagline: 'Dapper midnight coat',
  },
  calico: {
    label: 'Calico',
    badgeBg: 'var(--breed-calico)',
    accentColor: '#D47244',
    tagline: 'Patchwork autumn spots',
  },
  ginger: {
    label: 'Ginger',
    badgeBg: 'var(--breed-ginger)',
    accentColor: '#E08B44',
    tagline: 'Sunlit marmalade tabby',
  },
  russian_blue: {
    label: 'Russian Blue',
    badgeBg: 'var(--breed-russian-blue)',
    accentColor: '#5D7384',
    tagline: 'Plush silver-slate coat',
  },
  siamese: {
    label: 'Siamese',
    badgeBg: 'var(--breed-siamese)',
    accentColor: '#5A4034',
    tagline: 'Cocoa points & sky eyes',
  },
}

export function normalizeCatBreed(breed: string | null | undefined): CatBreed {
  if (
    typeof breed === 'string' &&
    (CAT_BREEDS as readonly string[]).includes(breed)
  ) {
    return breed as CatBreed
  }
  return 'cream'
}

export function getCatAdoptionCost(currentCatCount: number): number | null {
  if (!Number.isFinite(currentCatCount)) return 0
  const count = Math.max(0, Math.floor(currentCatCount))
  if (count >= MAX_CATS) return null
  return CAT_ADOPTION_COSTS[count] ?? null
}

export function validateCatName(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed.length < 1) {
    return { ok: false, error: 'Please enter a name for your cat.' }
  }
  if (trimmed.length > 24) {
    return { ok: false, error: 'Cat name must be 24 characters or fewer.' }
  }
  return { ok: true, value: trimmed }
}

export const BUILDABLE_TYPES: readonly BuildableBuildingType[] = [
  'library',
  'bakery',
  'garden',
  'observatory',
  'fish_pond',
]

export interface BuildingMeta {
  label: string
  description: string
  perkSummary: string
  badgeBg: string
}

export const BUILDING_META: Record<BuildingType, BuildingMeta> = {
  empty: {
    label: 'Empty Plot',
    description: 'Cleared meadow ready for a new building.',
    perkSummary: 'Build & assign a cat to unlock perks.',
    badgeBg: 'var(--plot-empty)',
  },
  starter_hut: {
    label: 'Starter Hut',
    description: 'Cozy timber cottage where Mochi first arrived.',
    perkSummary: '+2% / +4% / +6% XP & Fish',
    badgeBg: 'var(--plot-starter-hut)',
  },
  library: {
    label: 'Library',
    description: 'Quiet reading nook stacked with warm paperbacks.',
    perkSummary: '+5% / +10% / +15% XP',
    badgeBg: 'var(--plot-library)',
  },
  bakery: {
    label: 'Bakery',
    description: 'Fresh milk-bread loaves and cinnamon steam.',
    perkSummary: '+5% / +10% / +15% Fish',
    badgeBg: 'var(--plot-bakery)',
  },
  garden: {
    label: 'Garden',
    description: 'Terracotta planters and sunlit herb beds.',
    perkSummary: '+2m / +4m / +6m pause limit',
    badgeBg: 'var(--plot-garden)',
  },
  observatory: {
    label: 'Observatory',
    description: 'Copper-domed lookout for late-night star charts.',
    perkSummary: '+5% / +10% / +15% Boss Quest bonus',
    badgeBg: 'var(--plot-observatory)',
  },
  fish_pond: {
    label: 'Fish Pond',
    description: 'Stone-rimmed koi basin with lazy ripples.',
    perkSummary: '+15 / +30 / +50 Fish on 25m+ sessions',
    badgeBg: 'var(--plot-fish-pond)',
  },
}

export function getBuildingMeta(buildingType: string): BuildingMeta {
  if (Object.hasOwn(BUILDING_META, buildingType)) {
    return BUILDING_META[buildingType as BuildingType]
  }
  return BUILDING_META.empty
}

export function formatBuildingPerk(
  buildingType: string,
  level: number,
  multiplier: 1 | 2 = 1,
): string {
  if (!Number.isFinite(level) || level <= 0) {
    return BUILDING_META.empty.perkSummary
  }
  const effLevel = Math.min(MAX_PLOT_LEVEL, Math.max(1, Math.floor(level)))
  switch (buildingType) {
    case 'starter_hut':
      return `+${effLevel * 2 * multiplier}% XP & Fish`
    case 'library':
      return `+${effLevel * 5 * multiplier}% XP`
    case 'bakery':
      return `+${effLevel * 5 * multiplier}% Fish`
    case 'garden':
      return `+${effLevel * 2 * multiplier}m pause limit`
    case 'observatory':
      return `+${effLevel * 5 * multiplier}% Boss Quest`
    case 'fish_pond': {
      const flat = effLevel === 1 ? 15 : effLevel === 2 ? 30 : 50
      return `+${flat * multiplier} Fish (25m+)`
    }
    default:
      return BUILDING_META.empty.perkSummary
  }
}

export interface CatBuffInput {
  assigned_plot_index?: number | null
  fed_until?: string | null
}

export interface PlotBuffStatus {
  plotIndex: number
  buildingType: string
  level: number
  isStaffed: boolean
  isPurring: boolean
  multiplier: 0 | 1 | 2
}

export interface VillageBuffSummary {
  xpBonusPct: number
  fishBonusPct: number
  bossQuestBonusPct: number
  fishPondFlatBonus: number
  pauseBonusSeconds: number
  totalPauseLimitSeconds: number
  staffedPlotCount: number
  purringPlotCount: number
  plotsByIndex: Record<number, PlotBuffStatus>
}

export function isCatPurring(
  cat: Pick<CatBuffInput, 'fed_until'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!cat || typeof cat.fed_until !== 'string' || !Number.isFinite(nowMs)) {
    return false
  }
  const fedMs = Date.parse(cat.fed_until)
  return Number.isFinite(fedMs) && fedMs > nowMs
}

export function formatPurringRemaining(
  fedUntil: string | null | undefined,
  nowMs = Date.now(),
): string | null {
  if (typeof fedUntil !== 'string' || !Number.isFinite(nowMs)) return null
  const remainingMs = Date.parse(fedUntil) - nowMs
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null
  const totalMinutes = Math.ceil(remainingMs / 60_000)
  if (totalMinutes < 60) return `${totalMinutes}m left`
  const hours = Math.floor(totalMinutes / 60)
  return `${hours}h left`
}

export function calculateVillageBuffs(
  plots: readonly VillagePlot[],
  cats: readonly CatBuffInput[],
  nowMs = Date.now(),
): VillageBuffSummary {
  const staffedPlots = new Map<number, { hasCat: boolean; hasPurringCat: boolean }>()
  for (const cat of cats) {
    const plotIndex = cat.assigned_plot_index
    if (typeof plotIndex !== 'number' || !Number.isFinite(plotIndex)) continue
    const key = Math.floor(plotIndex)
    const entry = staffedPlots.get(key) ?? { hasCat: false, hasPurringCat: false }
    entry.hasCat = true
    if (isCatPurring(cat, nowMs)) {
      entry.hasPurringCat = true
    }
    staffedPlots.set(key, entry)
  }

  let xpBonusPct = 0
  let fishBonusPct = 0
  let bossQuestBonusPct = 0
  let fishPondFlatBonus = 0
  let pauseBonusSeconds = 0
  let staffedPlotCount = 0
  let purringPlotCount = 0
  const plotsByIndex: Record<number, PlotBuffStatus> = {}
  const seenPlots = new Set<number>()

  for (const plot of plots) {
    if (typeof plot.plot_index !== 'number' || !Number.isFinite(plot.plot_index)) {
      continue
    }
    const plotIndex = Math.floor(plot.plot_index)
    if (seenPlots.has(plotIndex)) continue
    seenPlots.add(plotIndex)

    const rawLevel = Number.isFinite(plot.level) ? Math.floor(plot.level) : 0
    const effLevel = Math.min(MAX_PLOT_LEVEL, Math.max(0, rawLevel))
    const isBuilt = effLevel > 0 && plot.building_type !== 'empty'
    const staffInfo = staffedPlots.get(plotIndex)
    const isStaffed = isBuilt && Boolean(staffInfo?.hasCat)
    const isPurring = isStaffed && Boolean(staffInfo?.hasPurringCat)
    const multiplier: 0 | 1 | 2 = !isStaffed ? 0 : isPurring ? 2 : 1

    plotsByIndex[plotIndex] = {
      plotIndex,
      buildingType: plot.building_type,
      level: effLevel,
      isStaffed,
      isPurring,
      multiplier,
    }

    if (multiplier === 0) continue

    staffedPlotCount += 1
    if (isPurring) purringPlotCount += 1

    switch (plot.building_type) {
      case 'starter_hut': {
        const pct = effLevel * 2 * multiplier
        xpBonusPct += pct
        fishBonusPct += pct
        break
      }
      case 'library':
        xpBonusPct += effLevel * 5 * multiplier
        break
      case 'bakery':
        fishBonusPct += effLevel * 5 * multiplier
        break
      case 'garden':
        pauseBonusSeconds += effLevel * 120 * multiplier
        break
      case 'observatory':
        bossQuestBonusPct += effLevel * 5 * multiplier
        break
      case 'fish_pond': {
        const flat = effLevel === 1 ? 15 : effLevel === 2 ? 30 : 50
        fishPondFlatBonus += flat * multiplier
        break
      }
      default:
        break
    }
  }

  return {
    xpBonusPct,
    fishBonusPct,
    bossQuestBonusPct,
    fishPondFlatBonus,
    pauseBonusSeconds,
    totalPauseLimitSeconds: BASE_PAUSE_LIMIT_SECONDS + pauseBonusSeconds,
    staffedPlotCount,
    purringPlotCount,
    plotsByIndex,
  }
}

export function getPlotUpgradeCost(level: number): number | null {
  if (!Number.isFinite(level)) return PLOT_UPGRADE_COSTS[0]
  const current = Math.max(0, Math.floor(level))
  if (current >= MAX_PLOT_LEVEL) return null
  return PLOT_UPGRADE_COSTS[current] ?? null
}

export function sortPlotsByIndex(plots: readonly VillagePlot[]): VillagePlot[] {
  return [...plots].sort((a, b) => a.plot_index - b.plot_index)
}

export function validateDeadlineTitle(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { ok: false, error: 'Please enter a deadline title.' }
  }
  if (trimmed.length > 120) {
    return { ok: false, error: 'Title must be 120 characters or fewer.' }
  }
  return { ok: true, value: trimmed }
}

export function deadlineDateInputToIso(dateInput: string): string | null {
  const trimmed = dateInput.trim()
  if (!trimmed) return null

  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59`
    : trimmed
  const parsed = new Date(candidate)
  if (!Number.isFinite(parsed.getTime())) return null
  return parsed.toISOString()
}

export function formatDeadlineDue(
  dueDateIso: string,
  nowMs: number,
): { label: string; isOverdue: boolean } {
  const dueMs = new Date(dueDateIso).getTime()
  if (!Number.isFinite(dueMs)) {
    return { label: 'Invalid date', isOverdue: false }
  }
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(dueMs))
  return {
    label,
    isOverdue: dueMs < nowMs,
  }
}
