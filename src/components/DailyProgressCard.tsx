import { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronUp, Clock, History, Swords } from 'lucide-react'
import {
  computeDailyProgress,
  formatSessionTimestamp,
  formatSessionXp,
} from '../lib/dailyProgress.ts'
import type { StudySession } from '../lib/focusSession.ts'

interface DailyProgressCardProps {
  sessions: StudySession[]
  nowMs: number
}

const STATUS_BADGE_CLASSES: Record<string, string> = {
  completed: 'bg-sage-soft text-sage-ink',
  abandoned: 'bg-terra-soft text-terra-ink',
  paused: 'bg-amber-warn text-amber-ink',
  active: 'bg-hover text-ink',
}

function GoalMeter({
  label,
  current,
  goal,
  unit,
}: {
  label: string
  current: number
  goal: number
  unit?: string
}) {
  const met = current >= goal
  const pct = Math.min(100, Math.round((current / Math.max(1, goal)) * 100))
  return (
    <div
      className={`rounded-lg border-2 border-border-ink p-3 space-y-2 ${
        met ? 'bg-sage-soft/70' : 'bg-inset'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink">{label}</span>
        {met && (
          <span className="inline-flex items-center justify-center rounded-full border border-border-ink bg-sage p-0.5 text-on-accent">
            <Check className="h-3 w-3" />
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-1 font-mono tabular-nums">
        <span className="text-lg font-bold text-ink">{current}</span>
        <span className="text-xs font-semibold text-ink-muted">
          / {goal}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <div className="h-2 w-full rounded-full border border-border-ink bg-card overflow-hidden">
        <div
          className="h-full bg-sage transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export function DailyProgressCard({ sessions, nowMs }: DailyProgressCardProps) {
  const [showHistory, setShowHistory] = useState(false)
  const summary = useMemo(
    () => computeDailyProgress(sessions, nowMs),
    [sessions, nowMs],
  )

  const goalsMetCount =
    Number(summary.minutesCompleted >= summary.minutesGoal) +
    Number(summary.sessionsCompleted >= summary.sessionsGoal) +
    Number(summary.bossQuestsCompleted >= summary.bossQuestsGoal)

  return (
    <section className="rounded-xl border-2 border-border-ink bg-card p-5 shadow-[3px_3px_0px_var(--shadow-ink)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Today&apos;s Progress
          </h2>
          <p className="text-xs text-ink-muted">
            Daily study goals derived from your recent sessions.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-lg border-2 border-border-ink px-2.5 py-1 text-xs font-bold ${
            goalsMetCount === 3
              ? 'bg-sage text-on-accent'
              : 'bg-inset text-ink'
          }`}
        >
          {goalsMetCount}/3 Goals
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <GoalMeter
          label="Focus Minutes"
          current={summary.minutesCompleted}
          goal={summary.minutesGoal}
          unit="min"
        />
        <GoalMeter
          label="Completed Sessions"
          current={summary.sessionsCompleted}
          goal={summary.sessionsGoal}
        />
        <GoalMeter
          label="Boss Quests"
          current={summary.bossQuestsCompleted}
          goal={summary.bossQuestsGoal}
        />
      </div>

      <div className="pt-1 border-t border-dashed border-border-muted">
        <button
          type="button"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-sage" />
            Recent Sessions ({sessions.length})
          </span>
          {showHistory ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {showHistory && (
          <div className="mt-2.5 rounded-lg border-2 border-border-ink bg-inset max-h-64 overflow-y-auto divide-y divide-dashed divide-border-divider">
            {sessions.length === 0 ? (
              <p className="p-4 text-center text-xs text-ink-muted">
                No study sessions recorded yet. Start a focus session above!
              </p>
            ) : (
              sessions.map((row) => {
                const badgeClass =
                  STATUS_BADGE_CLASSES[row.status] ?? 'bg-hover text-ink'
                const xpText = formatSessionXp(row.xp_awarded)
                const isNegativeXp =
                  typeof row.xp_awarded === 'number' && row.xp_awarded < 0
                return (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`rounded border border-border-ink px-1.5 py-0.5 text-[10px] font-bold capitalize ${badgeClass}`}
                      >
                        {row.status}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-ink">
                        <Clock className="h-3 w-3 text-ink-muted" />
                        {row.target_minutes}m
                      </span>
                      {row.deadline_id && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold text-ink">
                          <Swords className="h-2.5 w-2.5 text-terra" />
                          Boss
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span
                        className={`font-bold ${
                          isNegativeXp
                            ? 'text-terra-text'
                            : row.xp_awarded && row.xp_awarded > 0
                              ? 'text-sage-ink'
                              : 'text-ink-muted'
                        }`}
                      >
                        {xpText}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {formatSessionTimestamp(row.ended_at ?? row.started_at)}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </section>
  )
}
