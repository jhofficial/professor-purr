import { useEffect } from 'react'
import { Fish, Sparkles, Swords, X } from 'lucide-react'
import { BuildingSprite } from './PixelSprites.tsx'
import {
  BUILDING_META,
  PLOT_UPGRADE_COSTS,
  TREAT_FISH_COST,
  type BuildingType,
} from '../lib/village.ts'

const GUIDE_BUILDINGS: readonly Exclude<BuildingType, 'empty'>[] = [
  'starter_hut',
  'library',
  'bakery',
  'garden',
  'observatory',
  'fish_pond',
]

interface GuideModalProps {
  onClose: () => void
}

export function GuideModal({ onClose }: GuideModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-overlay p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border-2 border-border-ink bg-card p-5 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Quick Reference
            </p>
            <h2
              id="guide-modal-title"
              className="text-lg font-bold text-ink"
            >
              Village Guide
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close guide"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Focus Modes */}
        <section className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
            Focus Modes
          </h3>
          <ul className="space-y-1.5 text-xs text-ink-secondary leading-relaxed">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 rounded border border-border-ink bg-sage px-1.5 py-0.5 text-[10px] font-bold text-on-accent">
                Cozy
              </span>
              <span>
                Tab switches are ignored. Giving up has 0 XP penalty and keeps
                your streak intact.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 rounded border border-border-ink bg-balanced px-1.5 py-0.5 text-[10px] font-bold text-ink">
                Balanced
              </span>
              <span>
                Leaving the tab for &gt;10s pauses the session. Resume within the{' '}
                <strong className="text-ink">15m pause limit</strong> (+
                Garden bonus) or it expires. Giving up applies -25% XP.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 rounded border border-border-ink bg-terra px-1.5 py-0.5 text-[10px] font-bold text-on-accent">
                Strict
              </span>
              <span>
                Leaving the tab for &gt;10s fails the session (-50% XP + streak
                reset). Giving up also applies -50% XP and resets your streak.
              </span>
            </li>
          </ul>
        </section>

        {/* Buildings & Staffing */}
        <section className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
              Buildings &amp; Staffing
            </h3>
            <span className="text-[10px] font-bold text-ink-muted">
              Lv 1 / 2 / 3: {PLOT_UPGRADE_COSTS.join(' / ')} Fish
            </span>
          </div>
          <p className="rounded-md border border-border-ink bg-sage-soft px-2.5 py-1.5 text-[11px] font-semibold text-sage-ink">
            Assign a cat to a built plot to activate its perk — unstaffed
            buildings give no bonus.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {GUIDE_BUILDINGS.map((type) => {
              const meta = BUILDING_META[type]
              return (
                <div
                  key={type}
                  className="flex items-center gap-2.5 rounded-lg border border-border-ink p-2"
                  style={{ backgroundColor: meta.badgeBg }}
                >
                  <BuildingSprite type={type} className="h-9 w-9 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink leading-tight">
                      {meta.label}
                    </p>
                    <p className="text-[10px] font-semibold text-ink-secondary leading-snug">
                      {meta.perkSummary}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Cat Treats */}
        <section className="rounded-lg border-2 border-border-ink bg-warm p-3.5 space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink inline-flex items-center gap-1.5">
            <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
            Cat Treats
          </h3>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Give any cat a treat for{' '}
            <strong className="text-ink">{TREAT_FISH_COST} Fish</strong> to
            activate <strong className="text-amber-ink">Purring (2×)</strong> for
            24 hours, doubling the perk of that cat&apos;s assigned building.
            Treats are completely optional and never punish, drain stats, or hurt
            your cats when they wear off.
          </p>
        </section>

        {/* Boss Quests */}
        <section className="rounded-lg border-2 border-border-ink bg-amber-soft/60 p-3.5 space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink inline-flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5 text-terra" />
            Boss Quests
          </h3>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Attach any open deadline as a Boss Quest for a{' '}
            <strong className="text-ink">+20% base bonus</strong> to XP
            &amp; Fish, plus your staffed{' '}
            <strong className="text-ink">Observatory</strong> bonus (+5% /
            +10% / +15%, doubled while Purring).
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
            <Sparkles className="h-3 w-3 text-[#D99B52]" />
            Earn XP &amp; Fish by completing focus sessions.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border-2 border-border-ink bg-sage min-h-11 px-4 py-1.5 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}
