import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Clock, Loader2, Pencil, Swords, X } from 'lucide-react'
import { studyLogContent } from '../content/studyLogContent.ts'
import { formatSessionTimestamp } from '../lib/dailyProgress.ts'
import { isDifficultyMode, type StudySession } from '../lib/focusSession.ts'
import {
  MAX_SESSION_NOTE_LENGTH,
  formatFocusDuration,
  selectStreakStatusTier,
  type DayActivity,
  type StudyLogStats,
} from '../lib/studyStats.ts'
import type { DeadlineRow } from '../lib/village.ts'

interface StudyLogDrawerProps {
  isOpen: boolean
  sessions: readonly StudySession[]
  stats: StudyLogStats
  deadlines: readonly DeadlineRow[]
  loading: boolean
  onSaveNote: (sessionId: string, note: string) => Promise<boolean>
  onClose: () => void
}

const MAX_DISPLAYED_SESSIONS = 50

function getActivityBlockClass(day: DayActivity): string {
  if (!day.isActive) return 'bg-inset border-border-muted'
  if (day.minutes >= 60) return 'bg-sage border-border-ink'
  if (day.minutes >= 30) return 'bg-sage/70 border-border-ink'
  return 'bg-sage-soft border-border-ink'
}

export function StudyLogDrawer({
  isOpen,
  sessions,
  stats,
  deadlines,
  loading,
  onSaveNote,
  onClose,
}: StudyLogDrawerProps) {
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [savingSessionId, setSavingSessionId] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setEditingSessionId(null)
      setNoteDraft('')
      setSavingSessionId(null)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && editingSessionId === null) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, editingSessionId, onClose])

  const deadlineTitleById = useMemo(() => {
    const map = new Map<string, string>()
    for (const deadline of deadlines) {
      if (deadline.id && deadline.title) {
        map.set(deadline.id, deadline.title)
      }
    }
    return map
  }, [deadlines])

  if (!isOpen) return null

  const { drawer, stats: statCopy, streakStatus, sevenDayStrip, recentSessions } =
    studyLogContent
  const streakUnit =
    stats.currentStreakDays === 1 ? statCopy.daySingular : statCopy.dayPlural
  const streakLine = streakStatus[selectStreakStatusTier(stats.currentStreakDays)]
  const visibleSessions = sessions.slice(0, MAX_DISPLAYED_SESSIONS)

  function beginEdit(session: StudySession) {
    setEditingSessionId(session.id)
    setNoteDraft(typeof session.note === 'string' ? session.note : '')
  }

  function cancelEdit() {
    if (savingSessionId !== null) return
    setEditingSessionId(null)
    setNoteDraft('')
  }

  async function handleSaveInlineNote(
    event: FormEvent<HTMLFormElement>,
    sessionId: string,
  ) {
    event.preventDefault()
    if (savingSessionId !== null) return
    setSavingSessionId(sessionId)
    try {
      await onSaveNote(sessionId, noteDraft)
      setEditingSessionId(null)
      setNoteDraft('')
    } finally {
      setSavingSessionId(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-log-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-overlay"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-dvh bg-card border-l-0 sm:border-l-2 border-border-ink shadow-[-4px_0px_0px_var(--shadow-ink)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <header className="shrink-0 flex items-start justify-between gap-3 border-b-2 border-border-ink bg-card px-4 sm:px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="min-w-0 space-y-0.5">
            <h2
              id="study-log-drawer-title"
              className="text-lg font-bold tracking-tight text-ink leading-tight"
            >
              {drawer.title}
            </h2>
            <p className="text-xs text-ink-muted">{drawer.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label={drawer.closeLabel}
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 shrink-0 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
          {/* Key Stats */}
          <section className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border-2 border-border-ink bg-inset p-2.5 sm:p-3 space-y-1 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted leading-tight">
                  {statCopy.currentStreakLabel}
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-ink truncate">
                  {stats.currentStreakDays} {streakUnit}
                </p>
              </div>
              <div className="rounded-lg border-2 border-border-ink bg-inset p-2.5 sm:p-3 space-y-1 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted leading-tight">
                  {statCopy.totalFocusLabel}
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-ink truncate">
                  {formatFocusDuration(stats.totalMinutes)}
                </p>
              </div>
              <div className="rounded-lg border-2 border-border-ink bg-inset p-2.5 sm:p-3 space-y-1 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted leading-tight">
                  {statCopy.completedSessionsLabel}
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-ink truncate">
                  {stats.completedSessionsCount}
                </p>
              </div>
            </div>
            <p className="text-xs text-ink-muted">{streakLine}</p>
          </section>

          {/* 7-Day Activity Strip */}
          <section className="rounded-xl border-2 border-border-ink bg-card p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                {sevenDayStrip.heading}
              </h3>
              <span className="text-[11px] font-medium text-ink-muted">
                {sevenDayStrip.todayLabel}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {stats.lastSevenDays.map((day) => {
                const sessionWord =
                  day.sessionCount === 1
                    ? sevenDayStrip.sessionSingular
                    : sevenDayStrip.sessionPlural
                const dayTitle = day.isActive
                  ? `${day.fullDateLabel} · ${formatFocusDuration(day.minutes)} · ${day.sessionCount} ${sessionWord}`
                  : `${day.fullDateLabel} · ${sevenDayStrip.noActivityLabel}`
                return (
                  <div
                    key={day.dateKey}
                    title={dayTitle}
                    aria-label={dayTitle}
                    className="flex flex-col items-center gap-1 min-w-0"
                  >
                    <div
                      className={`w-full h-10 sm:h-11 rounded-lg border-2 transition-colors ${getActivityBlockClass(day)} ${
                        day.isToday
                          ? 'ring-2 ring-sage ring-offset-2 ring-offset-card'
                          : ''
                      }`}
                    />
                    <span
                      className={`text-[10px] font-bold leading-none ${
                        day.isToday ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {day.weekdayLabel}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-ink-muted leading-none truncate max-w-full">
                      {day.minutes > 0
                        ? formatFocusDuration(day.minutes)
                        : sevenDayStrip.emptyValueLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Recent Sessions Feed */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                {recentSessions.heading}
              </h3>
              {loading && (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {drawer.loadingLabel}
                </span>
              )}
            </div>

            {visibleSessions.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-border-muted bg-inset p-6 text-center space-y-1">
                <p className="text-sm font-bold text-ink">
                  {recentSessions.emptyTitle}
                </p>
                <p className="text-xs text-ink-muted">
                  {recentSessions.emptyDetail}
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {visibleSessions.map((row) => {
                  const rawMode =
                    row.difficulty_snapshot ??
                    row.difficulty_mode ??
                    row.difficulty
                  const modeLabel = isDifficultyMode(rawMode)
                    ? recentSessions.modes[rawMode]
                    : null
                  const bossTitle = row.deadline_id
                    ? (deadlineTitleById.get(row.deadline_id) ??
                      recentSessions.bossQuestFallbackLabel)
                    : null
                  const isEditing = editingSessionId === row.id
                  const isSaving = savingSessionId === row.id
                  const hasNote =
                    typeof row.note === 'string' && row.note.trim().length > 0

                  return (
                    <li
                      key={row.id}
                      className="rounded-lg border-2 border-border-ink bg-inset p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="inline-flex items-center gap-1 text-xs font-bold font-mono tabular-nums text-ink">
                            <Clock className="h-3 w-3 text-ink-muted shrink-0" />
                            {row.target_minutes}
                            {sevenDayStrip.minutesSuffix}
                          </span>
                          {modeLabel && (
                            <span className="rounded border border-border-ink bg-card px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary">
                              {modeLabel}
                            </span>
                          )}
                          {bossTitle && (
                            <span className="inline-flex items-center gap-1 rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold text-amber-ink max-w-44 truncate">
                              <Swords className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{bossTitle}</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
                          {formatSessionTimestamp(row.ended_at ?? row.started_at)}
                        </span>
                      </div>

                      {isEditing ? (
                        <form
                          onSubmit={(e) => void handleSaveInlineNote(e, row.id)}
                          className="space-y-2 pt-1 border-t border-dashed border-border-divider"
                        >
                          <div className="space-y-1">
                            <input
                              type="text"
                              autoFocus
                              maxLength={MAX_SESSION_NOTE_LENGTH}
                              disabled={isSaving}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation()
                                  cancelEdit()
                                }
                              }}
                              placeholder={recentSessions.notePlaceholder}
                              aria-label={recentSessions.noteInputAriaLabel}
                              className="w-full min-h-11 sm:min-h-9 rounded-lg border-2 border-border-ink bg-card px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
                            />
                            <div className="flex items-center justify-between gap-2 text-[10px] text-ink-muted">
                              <span>{recentSessions.clearNoteHint}</span>
                              <span className="font-mono tabular-nums shrink-0">
                                {noteDraft.length}/{MAX_SESSION_NOTE_LENGTH}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={cancelEdit}
                              className="inline-flex items-center justify-center rounded-lg border-2 border-border-ink bg-card px-2.5 py-1 min-h-11 sm:min-h-8 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
                            >
                              {recentSessions.cancelLabel}
                            </button>
                            <button
                              type="submit"
                              disabled={isSaving}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border-2 border-border-ink bg-sage px-3 py-1 min-h-11 sm:min-h-8 text-xs font-bold text-on-accent hover:bg-sage-hover transition cursor-pointer disabled:opacity-50"
                            >
                              {isSaving ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  {recentSessions.savingNoteLabel}
                                </>
                              ) : (
                                recentSessions.saveNoteLabel
                              )}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-2 pt-1 border-t border-dashed border-border-divider">
                          <p
                            className={`text-xs leading-relaxed break-words min-w-0 flex-1 ${
                              hasNote
                                ? 'text-ink-secondary'
                                : 'text-ink-subtle italic'
                            }`}
                          >
                            {hasNote ? row.note : recentSessions.noNoteLabel}
                          </p>
                          <button
                            type="button"
                            onClick={() => beginEdit(row)}
                            className="inline-flex items-center gap-1 shrink-0 rounded-md px-2 py-1 min-h-11 sm:min-h-7 text-[11px] font-bold text-ink-muted hover:text-ink hover:bg-hover transition cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>
                              {hasNote
                                ? recentSessions.editNoteLabel
                                : recentSessions.addNoteLabel}
                            </span>
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
