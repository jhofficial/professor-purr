import { useEffect } from 'react'
import { Heart, MapPin, Sparkles, X } from 'lucide-react'
import { getCatPersonality } from '../data/catPersonalities.ts'
import {
  AFFECTION_MAX_HEARTS,
  MAX_DAILY_AFFECTION_PETS,
  getAffectionTier,
  getDailyPetsUsed,
  type CatAffectionRecord,
} from '../lib/catAffection.ts'
import { getCatDisplayName, type CatRow } from '../lib/focusSession.ts'
import {
  CAT_BREED_META,
  formatBuildingPerk,
  formatPurringRemaining,
  getBuildingMeta,
  isCatPurring,
  normalizeCatBreed,
  type VillagePlot,
} from '../lib/village.ts'
import { CatSpeechBubble, FloatingHearts } from './CatSpeechBubble.tsx'
import { CatSprite } from './PixelSprites.tsx'

interface CatProfileModalProps {
  cat: CatRow
  plots: readonly VillagePlot[]
  nowMs: number
  affectionRecord: CatAffectionRecord | undefined
  activeBubble: { text: string; key: number } | null
  heartBurstKey: number
  onPet: (cat: CatRow) => void
  onClose: () => void
}

export function CatProfileModal({
  cat,
  plots,
  nowMs,
  affectionRecord,
  activeBubble,
  heartBurstKey,
  onPet,
  onClose,
}: CatProfileModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const catName = getCatDisplayName(cat)
  const breed = normalizeCatBreed(cat.breed)
  const breedMeta = CAT_BREED_META[breed]
  const personality = getCatPersonality(cat)

  const affectionPts = affectionRecord?.affection ?? 0
  const tier = getAffectionTier(affectionPts)
  const dailyUsed = getDailyPetsUsed(affectionRecord)
  const dailyCapped = dailyUsed >= MAX_DAILY_AFFECTION_PETS

  const assignedPlot =
    cat.assigned_plot_index != null
      ? (plots.find((p) => p.plot_index === cat.assigned_plot_index) ?? null)
      : null
  const isBuiltPlot =
    assignedPlot !== null &&
    assignedPlot.level > 0 &&
    assignedPlot.building_type !== 'empty'
  const purring = isCatPurring(cat, nowMs)
  const purringLeft = formatPurringRemaining(cat.fed_until, nowMs)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border-2 border-border-ink bg-card p-5 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => onPet(cat)}
                aria-label={`Pet ${catName}`}
                title={`Pet ${catName}`}
                className="relative rounded-xl border-2 border-border-ink p-1.5 shadow-[2px_2px_0px_var(--shadow-ink)] hover:brightness-95 active:translate-y-0.5 transition cursor-pointer"
                style={{ backgroundColor: breedMeta.badgeBg }}
              >
                <CatSprite breed={breed} className="h-14 w-14 cat-idle-bob" />
                <FloatingHearts burstKey={heartBurstKey} />
              </button>
              {activeBubble && (
                <CatSpeechBubble
                  key={activeBubble.key}
                  text={activeBubble.text}
                  placement="bottom-left"
                />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <h2
                id="cat-profile-modal-title"
                className="text-lg font-bold text-ink truncate leading-tight"
              >
                {catName}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded border border-border-ink px-1.5 py-0.5 text-[10px] font-bold text-ink"
                  style={{ backgroundColor: breedMeta.badgeBg }}
                >
                  {breedMeta.label}
                </span>
                {typeof cat.level === 'number' && (
                  <span className="rounded border border-border-ink bg-inset px-1.5 py-0.5 text-[10px] font-bold text-ink">
                    Lv {cat.level}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close cat profile"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 shrink-0 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Personality & Bio */}
        <section className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-border-ink bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-sage-ink">
              {personality.personalityTag}
            </span>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {personality.bio}
          </p>
          <p className="text-[11px] font-medium text-ink-muted">
            <span className="font-bold text-ink">Favorite vibe:</span>{' '}
            {personality.favoriteVibe}
          </p>
        </section>

        {/* Affection */}
        <section className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
              Affection Bond
            </h3>
            <span className="text-xs font-bold text-terra-text">
              {tier.label}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              className="flex items-center gap-1"
              aria-label={`${tier.hearts} out of ${AFFECTION_MAX_HEARTS} hearts`}
            >
              {Array.from({ length: AFFECTION_MAX_HEARTS }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`h-4 w-4 ${
                    idx < tier.hearts
                      ? 'text-terra fill-terra'
                      : 'text-ink-subtle'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-semibold text-ink-secondary">
              {affectionPts} pts
              {tier.nextThreshold !== null
                ? ` · Next heart at ${tier.nextThreshold}`
                : ' · Max bond reached'}
            </span>
          </div>

          <p className="text-[11px] text-ink-muted">
            Today&apos;s bonding:{' '}
            <strong className="text-ink">
              {dailyUsed}/{MAX_DAILY_AFFECTION_PETS}
            </strong>
            {dailyCapped
              ? ' — Daily affection full, but pets still make them purr!'
              : ''}
          </p>
        </section>

        {/* Current Assignment & Buff */}
        <section className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
            <MapPin className="h-3.5 w-3.5 text-terra" />
            Assignment &amp; Buff
          </div>
          {isBuiltPlot && assignedPlot ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink">
                Plot #{assignedPlot.plot_index} ·{' '}
                {getBuildingMeta(assignedPlot.building_type).label} (Lv{' '}
                {assignedPlot.level})
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded border border-border-ink bg-sage-soft px-2 py-0.5 text-[10px] font-bold text-sage-ink">
                  {formatBuildingPerk(
                    assignedPlot.building_type,
                    assignedPlot.level,
                    purring ? 2 : 1,
                  )}
                </span>
                {purring && (
                  <span className="inline-flex items-center gap-1 rounded border border-border-ink bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-ink">
                    <Sparkles className="h-3 w-3" />
                    Purring (2×){purringLeft ? ` · ${purringLeft}` : ''}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Unassigned — move {catName} onto a built plot to activate a village perk.
            </p>
          )}
        </section>

        {/* Pet CTA */}
        <button
          type="button"
          onClick={() => onPet(cat)}
          className="w-full min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-terra px-4 py-2.5 text-sm font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-terra-hover active:translate-y-0.5 transition cursor-pointer"
        >
          <Heart className="h-4 w-4 fill-current" />
          Pet {catName}
        </button>
      </div>
    </div>
  )
}
