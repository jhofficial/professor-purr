import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { studyLogContent } from '../content/studyLogContent.ts'
import { MAX_SESSION_NOTE_LENGTH } from '../lib/studyStats.ts'

interface SessionNotePromptProps {
  sessionId: string
  onSave: (sessionId: string, note: string) => Promise<boolean>
  onDismiss: () => void
}

export function SessionNotePrompt({
  sessionId,
  onSave,
  onDismiss,
}: SessionNotePromptProps) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const copy = studyLogContent.sessionNotePrompt

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      await onSave(sessionId, note)
      onDismiss()
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label={copy.heading}
      className="rounded-xl border-2 border-border-ink bg-card px-4 py-3 shadow-[3px_3px_0px_var(--shadow-ink)]"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
      >
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="session-note-prompt-input"
              className="text-xs font-bold text-ink"
            >
              {copy.heading}
            </label>
            <span className="text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
              {note.length}/{MAX_SESSION_NOTE_LENGTH}
            </span>
          </div>
          <input
            id="session-note-prompt-input"
            type="text"
            value={note}
            maxLength={MAX_SESSION_NOTE_LENGTH}
            disabled={saving}
            onChange={(e) => setNote(e.target.value)}
            placeholder={copy.placeholder}
            aria-label={copy.inputAriaLabel}
            className="w-full min-h-11 sm:min-h-9 rounded-lg border-2 border-border-ink bg-inset px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0 sm:self-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage px-3.5 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {copy.savingLabel}
              </>
            ) : (
              copy.saveLabel
            )}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onDismiss}
            className="inline-flex items-center justify-center rounded-lg border-2 border-border-ink bg-inset px-3.5 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
          >
            {copy.skipLabel}
          </button>
        </div>
      </form>
    </section>
  )
}
