import { Loader2, Play } from 'lucide-react'
import { landingContent } from '../../content/landingContent.ts'

interface FooterCtaProps {
  onStartGuest: () => void
  onLoginClick: () => void
  onOpenGuide: () => void
  guestLoading: boolean
}

export function FooterCta({
  onStartGuest,
  onLoginClick,
  onOpenGuide,
  guestLoading,
}: FooterCtaProps) {
  const { bottomCta, footer, hero } = landingContent
  const showFeedbackLink =
    footer.feedbackLabel.trim().length > 0 &&
    footer.feedbackUrl.trim().length > 0

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="bottom-cta-heading"
        className="rounded-2xl border-2 border-border-ink bg-warm p-6 sm:p-10 shadow-[4px_4px_0px_var(--shadow-ink)] flex flex-col items-center text-center gap-5"
      >
        <h2
          id="bottom-cta-heading"
          className="text-2xl sm:text-3xl font-bold tracking-tight text-ink max-w-xl"
        >
          {bottomCta.heading}
        </h2>
        <button
          type="button"
          disabled={guestLoading}
          onClick={onStartGuest}
          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-border-ink bg-sage px-6 py-3.5 min-h-12 text-sm sm:text-base font-bold text-on-accent shadow-[4px_4px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 active:shadow-[2px_2px_0px_var(--shadow-ink)] transition cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
        >
          {guestLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{hero.primaryCtaLoading}</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              <span>{bottomCta.primaryCta}</span>
            </>
          )}
        </button>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-border-muted pt-5 pb-2 text-xs sm:text-sm text-ink-muted">
        <p className="font-medium">{footer.tagline}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onOpenGuide}
            className="font-bold text-ink-secondary hover:text-ink transition cursor-pointer min-h-11 sm:min-h-0"
          >
            {footer.guideLabel}
          </button>
          <button
            type="button"
            onClick={onLoginClick}
            className="font-bold text-ink-secondary hover:text-ink transition cursor-pointer min-h-11 sm:min-h-0"
          >
            {footer.loginLabel}
          </button>
          {showFeedbackLink && (
            <a
              href={footer.feedbackUrl}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-ink-secondary hover:text-ink transition"
            >
              {footer.feedbackLabel}
            </a>
          )}
        </div>
      </footer>
    </div>
  )
}
