import { Clock, Home, Swords } from 'lucide-react'
import { landingContent } from '../../content/landingContent.ts'

const STEP_ICONS = [Clock, Swords, Home] as const

export function HowItWorksSection() {
  const { howItWorks } = landingContent

  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="space-y-5"
    >
      <div className="space-y-1.5 text-center max-w-2xl mx-auto">
        <h2
          id="how-it-works-heading"
          className="text-2xl sm:text-3xl font-bold tracking-tight text-ink"
        >
          {howItWorks.heading}
        </h2>
        <p className="text-sm sm:text-base text-ink-muted">
          {howItWorks.intro}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {howItWorks.steps.map((step, index) => {
          const Icon = STEP_ICONS[index % STEP_ICONS.length]
          return (
            <article
              key={step.title}
              className="rounded-xl border-2 border-border-ink bg-card p-5 shadow-[3px_3px_0px_var(--shadow-ink)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-border-ink bg-sage-soft text-sage-ink">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs font-bold text-ink-muted">
                  0{index + 1}
                </span>
              </div>
              <h3 className="text-base font-bold text-ink leading-snug">
                {step.title}
              </h3>
              <p className="text-sm text-ink-secondary leading-relaxed">
                {step.description}
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
