import { Sparkles } from 'lucide-react'
import { landingContent } from '../../content/landingContent.ts'

export function ComingSoonSection() {
  const { comingSoon } = landingContent

  return (
    <section aria-labelledby="coming-soon-heading">
      <div className="rounded-2xl border-2 border-border-ink bg-card p-6 sm:p-8 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-6">
        <div className="space-y-2.5 max-w-2xl">
          {comingSoon.statusBadge.trim() && (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-border-ink bg-amber-soft px-3 py-1 text-xs font-bold text-amber-ink">
              <Sparkles className="h-3.5 w-3.5" />
              {comingSoon.statusBadge}
            </span>
          )}
          <h2
            id="coming-soon-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-ink"
          >
            {comingSoon.heading}
          </h2>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            {comingSoon.intro}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {comingSoon.updates.map((item) => (
            <article
              key={item.title}
              className="rounded-xl border-2 border-border-ink bg-inset p-4 shadow-[2px_2px_0px_var(--shadow-ink)] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-ink leading-snug">
                  {item.title}
                </h3>
                {item.tag.trim() && (
                  <span className="shrink-0 rounded-md border border-border-ink bg-warm px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-secondary">
                    {item.tag}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                {item.description}
              </p>
            </article>
          ))}
        </div>

        {comingSoon.footerNote.trim() && (
          <p className="pt-4 border-t border-dashed border-border-muted text-xs sm:text-sm font-medium text-ink-secondary">
            {comingSoon.footerNote}
          </p>
        )}
      </div>
    </section>
  )
}
