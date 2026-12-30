import { Loader2, Play } from 'lucide-react'
import { CatSprite } from '../PixelSprites.tsx'
import { ThemeToggle } from '../ThemeToggle.tsx'
import { landingContent } from '../../content/landingContent.ts'
import type { ThemeMode } from '../../lib/theme.ts'

interface LandingHeaderProps {
  theme: ThemeMode
  onToggleTheme: () => void
  onLoginClick: () => void
  onStartGuest: () => void
  guestLoading: boolean
}

export function LandingHeader({
  theme,
  onToggleTheme,
  onLoginClick,
  onStartGuest,
  guestLoading,
}: LandingHeaderProps) {
  const { header } = landingContent

  return (
    <header className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-border-ink bg-card px-4 sm:px-5 py-3 shadow-[3px_3px_0px_var(--shadow-ink)]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="rounded-lg border-2 border-border-ink p-1 shrink-0"
          style={{ backgroundColor: 'var(--plot-starter-hut)' }}
        >
          <CatSprite breed="cream" className="h-8 w-8" />
        </div>
        <span className="text-base sm:text-lg font-bold tracking-tight text-ink truncate">
          {header.brandName}
        </span>
      </div>

      <nav
        aria-label="Primary"
        className="flex items-center gap-2"
      >
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <button
          type="button"
          onClick={onLoginClick}
          className="inline-flex items-center justify-center rounded-lg px-2.5 sm:px-3 py-1.5 min-h-11 sm:min-h-9 text-xs sm:text-sm font-bold text-ink-secondary hover:text-ink hover:bg-hover transition cursor-pointer"
        >
          {header.loginLabel}
        </button>
        <button
          type="button"
          disabled={guestLoading}
          onClick={onStartGuest}
          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage px-3 sm:px-3.5 py-1.5 min-h-11 sm:min-h-9 text-xs sm:text-sm font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
        >
          {guestLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{header.ctaLabel}</span>
        </button>
      </nav>
    </header>
  )
}
