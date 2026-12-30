/**
 * ============================================================================
 * PROFESSOR PURR — EDITABLE STUDY LOG & SESSION NOTES COPY
 * ============================================================================
 *
 * Edit ANY visible label, heading, placeholder, empty state, or streak status
 * message for the Study Log drawer and post-session note prompt from this
 * single file — no need to touch React components.
 *
 * Tips for safe editing:
 * - Change text inside quotes ('...' or "..."). Keep commas and brackets intact.
 * - Keep tone calm, clear, and understated.
 */

export type StreakStatusTier =
  | 'zero'
  | 'one'
  | 'two'
  | 'threePlus'
  | 'sevenPlus'

export interface StudyLogContent {
  dashboardTrigger: {
    label: string
    ariaLabel: string
  }
  drawer: {
    title: string
    subtitle: string
    closeLabel: string
    loadingLabel: string
  }
  stats: {
    currentStreakLabel: string
    totalFocusLabel: string
    completedSessionsLabel: string
    daySingular: string
    dayPlural: string
  }
  streakStatus: Record<StreakStatusTier, string>
  sevenDayStrip: {
    heading: string
    todayLabel: string
    noActivityLabel: string
    minutesSuffix: string
    sessionSingular: string
    sessionPlural: string
    emptyValueLabel: string
  }
  sessionNotePrompt: {
    heading: string
    placeholder: string
    saveLabel: string
    savingLabel: string
    skipLabel: string
    savedLabel: string
    inputAriaLabel: string
  }
  recentSessions: {
    heading: string
    emptyTitle: string
    emptyDetail: string
    noNoteLabel: string
    addNoteLabel: string
    editNoteLabel: string
    saveNoteLabel: string
    savingNoteLabel: string
    cancelLabel: string
    notePlaceholder: string
    noteInputAriaLabel: string
    clearNoteHint: string
    bossQuestFallbackLabel: string
    modes: {
      cozy: string
      balanced: string
      strict: string
    }
  }
}

export const studyLogContent: StudyLogContent = {
  // --------------------------------------------------------------------------
  // DASHBOARD TRIGGER BUTTON (header bar next to Guide)
  // --------------------------------------------------------------------------
  dashboardTrigger: {
    label: 'Study Log',
    ariaLabel: 'Open Study Log',
  },

  // --------------------------------------------------------------------------
  // DRAWER HEADER & GLOBAL STATES
  // --------------------------------------------------------------------------
  drawer: {
    title: 'Study Log',
    subtitle: 'Your recent sessions, notes, and 7-day rhythm.',
    closeLabel: 'Close study log',
    loadingLabel: 'Loading study history...',
  },

  // --------------------------------------------------------------------------
  // TOP STAT CARDS
  // --------------------------------------------------------------------------
  stats: {
    currentStreakLabel: 'Current Streak',
    totalFocusLabel: 'Total Focus',
    completedSessionsLabel: 'Completed Sessions',
    daySingular: 'day',
    dayPlural: 'days',
  },

  // --------------------------------------------------------------------------
  // SUBTLE STREAK STATUS LINES (shown beneath the stat cards)
  // --------------------------------------------------------------------------
  streakStatus: {
    zero: 'Complete a session to start a streak.',
    one: '1 day in. Steady start.',
    two: '2 days in a row.',
    threePlus: 'Consistent momentum this week.',
    sevenPlus: 'A full week of steady focus.',
  },

  // --------------------------------------------------------------------------
  // 7-DAY ACTIVITY STRIP
  // --------------------------------------------------------------------------
  sevenDayStrip: {
    heading: 'Last 7 Days',
    todayLabel: 'Today',
    noActivityLabel: 'No sessions',
    minutesSuffix: 'm',
    sessionSingular: 'session',
    sessionPlural: 'sessions',
    emptyValueLabel: '—',
  },

  // --------------------------------------------------------------------------
  // POST-SESSION 1-LINE NOTE PROMPT (shown on the Dashboard after completing)
  // --------------------------------------------------------------------------
  sessionNotePrompt: {
    heading: 'Add a quick session note (optional)',
    placeholder: 'What did you work on?',
    saveLabel: 'Save',
    savingLabel: 'Saving...',
    skipLabel: 'Skip',
    savedLabel: 'Note saved to Study Log.',
    inputAriaLabel: 'Session reflection note',
  },

  // --------------------------------------------------------------------------
  // RECENT SESSIONS FEED & INLINE NOTE EDITOR
  // --------------------------------------------------------------------------
  recentSessions: {
    heading: 'Recent Sessions',
    emptyTitle: 'No completed sessions yet',
    emptyDetail: 'Finished focus sessions and notes will appear here.',
    noNoteLabel: 'No note added',
    addNoteLabel: 'Add note',
    editNoteLabel: 'Edit note',
    saveNoteLabel: 'Save',
    savingNoteLabel: 'Saving...',
    cancelLabel: 'Cancel',
    notePlaceholder: 'What did you work on?',
    noteInputAriaLabel: 'Edit session note',
    clearNoteHint: 'Leave blank and save to clear.',
    bossQuestFallbackLabel: 'Boss Quest',
    modes: {
      cozy: 'Cozy',
      balanced: 'Balanced',
      strict: 'Strict',
    },
  },
}
