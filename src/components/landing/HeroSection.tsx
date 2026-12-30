import type { ReactNode, RefObject } from 'react'
import { Fish, Loader2, Play, Plus, Swords } from 'lucide-react'
import { BuildingSprite, CatSprite } from '../PixelSprites.tsx'
import { landingContent } from '../../content/landingContent.ts'

interface HeroSectionProps {
  onStartGuest: () => void
  onLoginClick: () => void
  guestLoading: boolean
  guestError: string | null
  needsInteraction: boolean
  turnstileContainerRef: RefObject<HTMLDivElement | null>
  turnstileSlot?: ReactNode
}

export function HeroSection({
  onStartGuest,
  onLoginClick,
  guestLoading,
  guestError,
  needsInteraction,
  turnstileContainerRef,
  turnstileSlot,
}: HeroSectionProps) {
  const { hero } = landingContent
  const { preview } = hero

  return (
    <section
      aria-labelledby="hero-heading"
      className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
    >
      {/* Left: Value prop & CTAs */}
      <div className="lg:col-span-6 space-y-5">
        {hero.eyebrow.trim() && (
          <span className="inline-flex items-center rounded-full border-2 border-border-ink bg-amber-soft px-3 py-1 text-xs font-bold text-amber-ink shadow-[2px_2px_0px_var(--shadow-ink)]">
            {hero.eyebrow}
          </span>
        )}

        <h1
          id="hero-heading"
          className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-ink"
        >
          {hero.headline}
        </h1>

        <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-xl">
          {hero.subhead}
        </p>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            disabled={guestLoading}
            onClick={onStartGuest}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border-2 border-border-ink bg-sage px-6 py-3.5 min-h-12 text-sm sm:text-base font-bold text-on-accent shadow-[4px_4px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 active:shadow-[2px_2px_0px_var(--shadow-ink)] transition cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
          >
            {guestLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{hero.primaryCtaLoading}</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>{hero.primaryCta}</span>
              </>
            )}
          </button>

          <p className="text-sm text-ink-muted">
            {hero.secondaryCtaPrefix}{' '}
            <button
              type="button"
              onClick={onLoginClick}
              className="font-bold text-ink underline decoration-2 decoration-sage underline-offset-4 hover:text-sage transition cursor-pointer"
            >
              {hero.secondaryCtaLink}
            </button>
          </p>
        </div>

        {/* Turnstile slot stays compact unless interactive verification is required */}
        <div
          ref={turnstileContainerRef}
          className={needsInteraction ? 'pt-2 space-y-1.5' : 'pt-1'}
        >
          {needsInteraction && (
            <p className="text-xs font-semibold text-ink-muted">
              {hero.verifyHint}
            </p>
          )}
          {turnstileSlot}
        </div>

        {guestError && (
          <div
            role="alert"
            className="rounded-lg border-2 border-terra bg-terra-soft px-3.5 py-2.5 text-xs sm:text-sm font-medium text-terra-ink"
          >
            {guestError}
          </div>
        )}
      </div>

      {/* Right: Cozy live-component preview */}
      <figure
        aria-label="Preview of the Professor Purr Cat Village plots and an active 25-minute Focus Session card"
        className="lg:col-span-6 relative"
      >
        {/* Village Card */}
        <div className="rounded-2xl border-2 border-border-ink bg-card p-4 sm:p-5 shadow-[5px_5px_0px_var(--shadow-ink)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-ink leading-tight">
                {preview.villageTitle}
              </p>
              <p className="text-[11px] font-semibold text-ink-muted">
                {preview.villageMeta}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-warm px-2.5 py-1 text-[11px] font-bold text-ink">
              <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
              {preview.fishBadge}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Plot 1: Starter Hut */}
            <div
              className="rounded-xl border-2 border-border-ink p-2.5 space-y-1.5 shadow-[2px_2px_0px_var(--shadow-ink)]"
              style={{ backgroundColor: 'var(--plot-starter-hut)' }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Plot #1
                </span>
                <span className="rounded border border-border-ink bg-sage px-1.5 py-0.5 text-[9px] font-bold text-on-accent">
                  Lv 1
                </span>
              </div>
              <div className="flex flex-col items-center py-0.5 gap-1">
                <BuildingSprite type="starter_hut" className="h-11 w-11" />
                <span className="text-[11px] font-bold text-ink">
                  Starter Hut
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span
                  className="inline-flex items-center gap-1 rounded border border-border-ink px-1.5 py-0.5 text-[9px] font-bold text-ink"
                  style={{ backgroundColor: 'var(--breed-cream)' }}
                >
                  <CatSprite breed="cream" className="h-3.5 w-3.5 cat-idle-bob" />
                  Mochi
                </span>
                <span className="rounded border border-border-ink bg-sage-soft px-1.5 py-0.5 text-[9px] font-bold text-sage-ink">
                  Staffed
                </span>
              </div>
            </div>

            {/* Plot 2: Library */}
            <div
              className="rounded-xl border-2 border-border-ink p-2.5 space-y-1.5 shadow-[2px_2px_0px_var(--shadow-ink)]"
              style={{ backgroundColor: 'var(--plot-library)' }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Plot #2
                </span>
                <span className="rounded border border-border-ink bg-sage px-1.5 py-0.5 text-[9px] font-bold text-on-accent">
                  Lv 2
                </span>
              </div>
              <div className="flex flex-col items-center py-0.5 gap-1">
                <BuildingSprite type="library" className="h-11 w-11" />
                <span className="text-[11px] font-bold text-ink">Library</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span
                  className="inline-flex items-center gap-1 rounded border border-border-ink px-1.5 py-0.5 text-[9px] font-bold text-ink"
                  style={{ backgroundColor: 'var(--breed-tuxedo)' }}
                >
                  <CatSprite breed="tuxedo" className="h-3.5 w-3.5 cat-idle-bob" />
                  Nori
                </span>
                <span className="text-[9px] font-bold text-ink-secondary">
                  +10% XP
                </span>
              </div>
            </div>

            {/* Plot 3: Bakery */}
            <div
              className="rounded-xl border-2 border-border-ink p-2.5 space-y-1.5 shadow-[2px_2px_0px_var(--shadow-ink)]"
              style={{ backgroundColor: 'var(--plot-bakery)' }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Plot #3
                </span>
                <span className="rounded border border-border-ink bg-sage px-1.5 py-0.5 text-[9px] font-bold text-on-accent">
                  Lv 1
                </span>
              </div>
              <div className="flex flex-col items-center py-0.5 gap-1">
                <BuildingSprite type="bakery" className="h-11 w-11" />
                <span className="text-[11px] font-bold text-ink">Bakery</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span
                  className="inline-flex items-center gap-1 rounded border border-border-ink px-1.5 py-0.5 text-[9px] font-bold text-ink"
                  style={{ backgroundColor: 'var(--breed-ginger)' }}
                >
                  <CatSprite breed="ginger" className="h-3.5 w-3.5 cat-idle-bob" />
                  Yuzu
                </span>
                <span className="rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[9px] font-bold text-amber-ink">
                  Purring 2×
                </span>
              </div>
            </div>

            {/* Plot 4: Empty */}
            <div className="rounded-xl border-2 border-border-ink bg-inset p-2.5 flex flex-col justify-between shadow-[2px_2px_0px_var(--shadow-ink)]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Plot #4
                </span>
                <span className="rounded border border-border-ink bg-card px-1.5 py-0.5 text-[9px] font-bold text-ink-muted">
                  Empty
                </span>
              </div>
              <div className="flex flex-col items-center py-0.5 gap-1">
                <BuildingSprite type="empty" className="h-11 w-11" />
                <span className="text-[11px] font-bold text-ink">
                  Build Site
                </span>
              </div>
              <span className="mx-auto inline-flex items-center gap-0.5 text-[10px] font-semibold text-sage">
                <Plus className="h-3 w-3" />
                Build 200 Fish
              </span>
            </div>
          </div>
        </div>

        {/* Paired Focus Session preview card */}
        <div className="mt-3 sm:mt-0 sm:-mt-5 sm:mx-4 relative z-10 rounded-xl border-2 border-border-ink bg-card p-3.5 shadow-[4px_4px_0px_var(--shadow-ink)] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-ink">
                {preview.focusCardTitle}
              </span>
              <span className="rounded border border-border-ink bg-sage px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-on-accent">
                {preview.focusModeLabel}
              </span>
              <span className="inline-flex items-center gap-0.5 rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[9px] font-bold text-amber-ink">
                <Swords className="h-2.5 w-2.5 text-terra" />
                {preview.bossQuestBadge}
              </span>
            </div>
            <p className="text-[11px] font-medium text-ink-muted truncate">
              {preview.bossQuestName}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono tabular-nums text-2xl font-bold text-ink">
              {preview.focusTimer}
            </span>
            <span className="rounded-lg border border-border-ink bg-sage-soft px-2 py-1 text-[10px] font-bold text-sage-ink">
              {preview.rewardBadge}
            </span>
          </div>
        </div>
      </figure>
    </section>
  )
}
