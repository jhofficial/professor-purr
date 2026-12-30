import { useState, type FormEvent } from 'react'
import { Check, Loader2, Plus, Swords, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase.ts'
import {
  deadlineDateInputToIso,
  formatDeadlineDue,
  validateDeadlineTitle,
  type DeadlineRow,
} from '../lib/village.ts'

interface DeadlinesPanelProps {
  userId: string
  deadlines: DeadlineRow[]
  selectedDeadlineId: string
  nowMs: number
  bossQuestBonusPct?: number
  onSelectBossQuest: (deadlineId: string) => void
  onRefresh: () => Promise<void>
  onNotice?: (message: string, variant?: 'success' | 'warning') => void
}

export function DeadlinesPanel({
  userId,
  deadlines,
  selectedDeadlineId,
  nowMs,
  bossQuestBonusPct = 20,
  onSelectBossQuest,
  onRefresh,
  onNotice,
}: DeadlinesPanelProps) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  const activeDeadlines = deadlines.filter((d) => !d.completed)
  const completedDeadlines = deadlines.filter((d) => d.completed)

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setWarning(null)

    const validTitle = validateDeadlineTitle(title)
    if (!validTitle.ok) {
      setError(validTitle.error)
      return
    }

    const dueIso = deadlineDateInputToIso(dueDate)
    if (!dueIso) {
      setError('Please choose a valid due date.')
      return
    }

    setCreating(true)
    try {
      const { error: insertError } = await supabase.from('deadlines').insert({
        user_id: userId,
        title: validTitle.value,
        due_date: dueIso,
        completed: false,
      })
      if (insertError) throw insertError
      setTitle('')
      setDueDate('')
      onNotice?.(`Added deadline "${validTitle.value}".`, 'success')
      void onRefresh().catch(() => {
        const msg = 'Deadline saved, but failed to refresh. Tap refresh to sync.'
        setWarning(msg)
        onNotice?.(msg, 'warning')
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add deadline.')
    } finally {
      setCreating(false)
    }
  }

  async function handleToggleComplete(deadline: DeadlineRow) {
    setBusyId(deadline.id)
    setError(null)
    setWarning(null)
    const nextCompleted = !deadline.completed
    try {
      const { error: updateError } = await supabase
        .from('deadlines')
        .update({ completed: nextCompleted })
        .eq('id', deadline.id)
      if (updateError) throw updateError
      if (nextCompleted && selectedDeadlineId === deadline.id) {
        onSelectBossQuest('')
      }
      onNotice?.(
        nextCompleted
          ? `Completed "${deadline.title}".`
          : `Reopened "${deadline.title}".`,
        'success',
      )
      void onRefresh().catch(() => {
        const msg = 'Deadline update saved, but failed to refresh. Tap refresh to sync.'
        setWarning(msg)
        onNotice?.(msg, 'warning')
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update deadline.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(deadline: DeadlineRow) {
    setBusyId(deadline.id)
    setError(null)
    setWarning(null)
    try {
      const { error: deleteError } = await supabase
        .from('deadlines')
        .delete()
        .eq('id', deadline.id)
      if (deleteError) throw deleteError
      if (selectedDeadlineId === deadline.id) {
        onSelectBossQuest('')
      }
      onNotice?.(`Deleted "${deadline.title}".`, 'success')
      void onRefresh().catch(() => {
        const msg = 'Deadline deleted, but failed to refresh. Tap refresh to sync.'
        setWarning(msg)
        onNotice?.(msg, 'warning')
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete deadline.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="rounded-xl border-2 border-border-ink bg-card p-5 shadow-[3px_3px_0px_var(--shadow-ink)] space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Deadlines
          </h2>
          <p className="text-xs text-ink-muted">
            Attach one as a Boss Quest for{' '}
            <span className="font-bold text-sage">
              +{bossQuestBonusPct}% XP &amp; Fish
            </span>
            .
          </p>
        </div>
        <span className="whitespace-nowrap shrink-0 rounded-md border border-border-ink bg-inset px-2 py-0.5 text-[11px] font-bold text-ink">
          {activeDeadlines.length} open
        </span>
      </div>

      <form onSubmit={(e) => void handleCreate(e)} className="space-y-2.5">
        <div className="space-y-1.5">
          <label htmlFor="deadline-title-input" className="sr-only">
            Deadline title
          </label>
          <input
            id="deadline-title-input"
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Organic Chem Midterm"
            disabled={creating}
            className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="deadline-due-input" className="sr-only">
            Due date
          </label>
          <input
            id="deadline-due-input"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            disabled={creating}
            className="flex-1 min-w-0 min-h-11 sm:min-h-0 rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-xs font-medium text-ink focus:outline-none focus:bg-card disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage min-h-11 sm:min-h-0 px-3.5 py-2 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
        >
          {error}
        </div>
      )}

      {warning && (
        <div
          role="status"
          className="rounded-lg border-2 border-[#C79A3B] bg-amber-warn px-3 py-2 text-xs font-medium text-amber-ink"
        >
          {warning}
        </div>
      )}

      <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
        {activeDeadlines.length === 0 ? (
          <p className="rounded-lg border-2 border-dashed border-border-muted bg-inset px-3 py-4 text-center text-xs text-ink-muted">
            No upcoming deadlines yet. Add one above to unlock Boss Quests.
          </p>
        ) : (
          activeDeadlines.map((deadline) => {
            const due = formatDeadlineDue(deadline.due_date, nowMs)
            const isSelected = selectedDeadlineId === deadline.id
            const isBusy = busyId === deadline.id
            return (
              <div
                key={deadline.id}
                className={`flex items-start gap-2.5 rounded-lg border-2 border-border-ink p-2.5 transition ${
                  isSelected ? 'bg-sage-soft' : 'bg-inset'
                }`}
              >
                <button
                  type="button"
                  aria-label={`Mark "${deadline.title}" complete`}
                  disabled={isBusy}
                  onClick={() => void handleToggleComplete(deadline)}
                  className="group flex shrink-0 -m-3 -mt-2.5 p-3 cursor-pointer disabled:opacity-50"
                >
                  <span className="h-5 w-5 rounded border-2 border-border-ink bg-card flex items-center justify-center group-hover:bg-sage group-hover:text-on-accent transition">
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                    )}
                  </span>
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold text-ink break-words leading-snug">
                    {deadline.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        due.isOverdue
                          ? 'border-terra bg-terra-soft text-terra-text'
                          : 'border-border-muted bg-card text-ink-muted'
                      }`}
                    >
                      {due.isOverdue ? `Overdue · ${due.label}` : `Due ${due.label}`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectBossQuest(isSelected ? '' : deadline.id)
                      }
                      className={`inline-flex items-center gap-1 min-h-11 sm:min-h-0 rounded border px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                        isSelected
                          ? 'border-border-ink bg-sage text-on-accent'
                          : 'border-border-ink bg-card text-ink hover:bg-hover'
                      }`}
                    >
                      <Swords className="h-2.5 w-2.5" />
                      {isSelected ? 'Boss Active' : 'Set Boss'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Delete "${deadline.title}"`}
                  disabled={isBusy}
                  onClick={() => void handleDelete(deadline)}
                  className="shrink-0 -m-2.5 inline-flex items-center justify-center min-h-11 min-w-11 sm:m-0 sm:min-h-0 sm:min-w-0 rounded-md p-1 text-ink-muted hover:bg-terra-soft hover:text-terra transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })
        )}

        {completedDeadlines.length > 0 && (
          <div className="pt-2 space-y-1.5 border-t border-dashed border-border-muted">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
              Completed ({completedDeadlines.length})
            </p>
            {completedDeadlines.map((deadline) => {
              const isBusy = busyId === deadline.id
              return (
                <div
                  key={deadline.id}
                  className="flex items-center gap-2 rounded-lg border border-border-muted bg-completed px-2.5 py-1.5 opacity-80"
                >
                  <button
                    type="button"
                    aria-label={`Reopen "${deadline.title}"`}
                    disabled={isBusy}
                    onClick={() => void handleToggleComplete(deadline)}
                    className="flex shrink-0 -m-3.5 p-3.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="h-4 w-4 rounded border border-border-ink bg-sage text-on-accent flex items-center justify-center">
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                  <span className="flex-1 min-w-0 truncate text-xs line-through text-ink-muted">
                    {deadline.title}
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete "${deadline.title}"`}
                    disabled={isBusy}
                    onClick={() => void handleDelete(deadline)}
                    className="shrink-0 -m-3 inline-flex items-center justify-center min-h-11 min-w-11 sm:m-0 sm:min-h-0 sm:min-w-0 rounded p-0.5 text-ink-muted hover:text-terra transition cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
