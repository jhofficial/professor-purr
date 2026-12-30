import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, Play, RotateCcw, Swords } from 'lucide-react'
import { CatSpeechBubble, FloatingHearts } from './CatSpeechBubble.tsx'
import { CatSprite } from './PixelSprites.tsx'
import { supabase } from '../lib/supabase.ts'
import { unlockAudioContext } from '../lib/sound.ts'
import {
  DIFFICULTY_PENALTIES,
  TAB_LEAVE_GRACE_MS,
  calculateRemainingMs,
  executeWithSingleRetry,
  extractCompletionRewards,
  extractXpAmount,
  formatCountdown,
  getSyncedNowMs,
  hasExceededTabLeaveGrace,
  isResumeExpired,
  normalizeStudySession,
  type DifficultyMode,
  type SessionOutcome,
  type StudySession,
} from '../lib/focusSession.ts'

interface WakeLockHandle {
  release: () => Promise<void>
  released?: boolean
  addEventListener?: (type: 'release', listener: () => void) => void
}

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockHandle>
  }
}

type BusyAction = 'completing' | 'pausing' | 'resuming' | 'abandoning' | null

interface FocusSessionViewProps {
  studySession: StudySession
  difficulty: DifficultyMode
  catName: string | null
  catBreed?: string | null
  clockOffsetMs: number
  bossQuestTitle?: string | null
  pauseLimitSeconds?: number
  bossQuestBonusPct?: number
  isNewSessionStart?: boolean
  activeBubble?: { text: string; key: number } | null
  heartBurstKey?: number
  onPetCat?: () => void
  onStartReaction?: (category: 'onFocusStart' | 'onBossQuest') => void
  onSessionUpdate: (next: StudySession) => void
  onExit: (outcome: SessionOutcome) => Promise<void> | void
  onSyncClock?: () => Promise<void> | void
}

const XP_PENALTY_KEYS = [
  'xp_penalty',
  'penalty_xp',
  'xp_lost',
  'xp_deducted',
  'xp_delta',
  'xp_change',
] as const

export function FocusSessionView({
  studySession,
  difficulty,
  catName,
  catBreed,
  clockOffsetMs,
  bossQuestTitle,
  pauseLimitSeconds = 900,
  bossQuestBonusPct = 20,
  isNewSessionStart = false,
  activeBubble = null,
  heartBurstKey = 0,
  onPetCat,
  onStartReaction,
  onSessionUpdate,
  onExit,
  onSyncClock,
}: FocusSessionViewProps) {
  const [nowMs, setNowMs] = useState(() => getSyncedNowMs(clockOffsetMs))
  const [pausedFallbackMs, setPausedFallbackMs] = useState<number>(() =>
    getSyncedNowMs(clockOffsetMs),
  )
  const [showEscapeModal, setShowEscapeModal] = useState(false)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [error, setError] = useState<string | null>(null)
  const [completionFailed, setCompletionFailed] = useState(false)
  const [wakeLockUnavailable, setWakeLockUnavailable] = useState(false)

  const mountedRef = useRef(true)
  const actionInFlightRef = useRef(false)
  const completedAttemptedRef = useRef(false)
  const hiddenAtRef = useRef<number | null>(null)
  const graceTimerRef = useRef<number | null>(null)
  const wakeLockRef = useRef<WakeLockHandle | null>(null)
  const wakeLockRequestingRef = useRef(false)

  const clockOffsetMsRef = useRef(clockOffsetMs)
  const sessionRef = useRef(studySession)
  const difficultyRef = useRef(difficulty)
  const onSessionUpdateRef = useRef(onSessionUpdate)
  const onExitRef = useRef(onExit)
  const onSyncClockRef = useRef(onSyncClock)
  const onStartReactionRef = useRef(onStartReaction)
  const startReactionHandledForRef = useRef<string | null>(null)

  clockOffsetMsRef.current = clockOffsetMs
  sessionRef.current = studySession
  difficultyRef.current = difficulty
  onSessionUpdateRef.current = onSessionUpdate
  onExitRef.current = onExit
  onSyncClockRef.current = onSyncClock
  onStartReactionRef.current = onStartReaction

  const getSyncedNow = useCallback(
    () => getSyncedNowMs(clockOffsetMsRef.current),
    [],
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Reset completion guard when a brand-new session ID starts.
  useEffect(() => {
    completedAttemptedRef.current = false
    actionInFlightRef.current = false
    setCompletionFailed(false)
    setError(null)
    setShowEscapeModal(false)
    setWakeLockUnavailable(false)
    const synced = getSyncedNow()
    setNowMs(synced)
    setPausedFallbackMs(synced)
  }, [studySession.id, getSyncedNow])

  // Fire start/boss-quest speech bubble strictly once per newly started session.
  useEffect(() => {
    if (!studySession.id || startReactionHandledForRef.current === studySession.id) {
      return
    }
    startReactionHandledForRef.current = studySession.id
    if (isNewSessionStart && studySession.status === 'active') {
      onStartReactionRef.current?.(
        studySession.deadline_id ? 'onBossQuest' : 'onFocusStart',
      )
    }
  }, [
    studySession.id,
    studySession.status,
    studySession.deadline_id,
    isNewSessionStart,
  ])

  const clearGraceTimer = useCallback(() => {
    if (graceTimerRef.current !== null) {
      window.clearTimeout(graceTimerRef.current)
      graceTimerRef.current = null
    }
  }, [])

  const releaseWakeLock = useCallback(async () => {
    const sentinel = wakeLockRef.current
    wakeLockRef.current = null
    if (!sentinel) return
    try {
      await sentinel.release()
    } catch {
      // Ignore release errors on unsupported or already-released sentinels.
    }
  }, [])

  const requestWakeLock = useCallback(async (isCancelled?: () => boolean) => {
    try {
      if (typeof navigator === 'undefined' || document.hidden) return
      const wakeLockApi = (navigator as NavigatorWithWakeLock).wakeLock
      if (!wakeLockApi) {
        if (mountedRef.current) setWakeLockUnavailable(true)
        return
      }
      if (wakeLockRef.current && !wakeLockRef.current.released) return
      if (wakeLockRequestingRef.current) return

      wakeLockRequestingRef.current = true
      const sentinel = await wakeLockApi.request('screen')
      if (isCancelled?.() || sessionRef.current.status !== 'active' || document.hidden) {
        try {
          await sentinel.release()
        } catch {
          // Ignore release failure.
        }
        return
      }
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null
        }
      })
      wakeLockRef.current = sentinel
      if (mountedRef.current) setWakeLockUnavailable(false)
    } catch {
      if (mountedRef.current) setWakeLockUnavailable(true)
    } finally {
      wakeLockRequestingRef.current = false
    }
  }, [])

  const fetchSessionById = useCallback(async (sessionId: string) => {
    const { data, error: fetchError } = await supabase
      .from('study_sessions')
      .select('*')
      .eq('id', sessionId)
      .maybeSingle()

    if (fetchError) throw fetchError
    return normalizeStudySession(data)
  }, [])

  const handleComplete = useCallback(async () => {
    if (completedAttemptedRef.current || actionInFlightRef.current) return
    const current = sessionRef.current
    if (current.status !== 'active') return

    const currentSessionId = current.id
    completedAttemptedRef.current = true
    actionInFlightRef.current = true
    clearGraceTimer()
    hiddenAtRef.current = null
    setCompletionFailed(false)
    setError(null)
    setBusyAction('completing')
    void releaseWakeLock()

    try {
      // Single 1-second retry guard absorbs minor network latency right at 00:00.
      const data = await executeWithSingleRetry(async () => {
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          'complete_study_session',
          { p_session_id: currentSessionId },
        )
        if (rpcError) throw rpcError
        return rpcData
      }, 1000)

      if (!mountedRef.current || sessionRef.current.id !== currentSessionId) return
      const { xpAwarded, fishAwarded } = extractCompletionRewards(data)
      await onExitRef.current({ kind: 'completed', sessionId: currentSessionId, xpAwarded, fishAwarded })
    } catch (err) {
      if (!mountedRef.current || sessionRef.current.id !== currentSessionId) return
      const message = err instanceof Error ? err.message : ''
      const lower = message.toLowerCase()

      if (lower.includes('active session not found') || lower.includes('already completed')) {
        try {
          const latest = await fetchSessionById(currentSessionId)
          if (!mountedRef.current || sessionRef.current.id !== currentSessionId) return
          if (latest?.status === 'completed') {
            await onExitRef.current({
              kind: 'completed',
              sessionId: currentSessionId,
              xpAwarded: latest.xp_awarded ?? null,
              fishAwarded: latest.fish_awarded ?? null,
            })
            return
          }
        } catch {
          // Fall through to show error banner if fallback lookup fails.
        }
      }

      if (lower.includes('not reached target')) {
        completedAttemptedRef.current = false
        actionInFlightRef.current = false
        setBusyAction(null)
        setCompletionFailed(false)
        setError(null)
        void onSyncClockRef.current?.()
        return
      }

      setCompletionFailed(true)
      setError(
        err instanceof Error
          ? `Failed to complete session: ${err.message}`
          : 'Failed to complete session.',
      )
      actionInFlightRef.current = false
      setBusyAction(null)
    }
  }, [clearGraceTimer, fetchSessionById, releaseWakeLock])

  const handleTabLeaveExceeded = useCallback(async () => {
    clearGraceTimer()
    hiddenAtRef.current = null

    const current = sessionRef.current
    const activeDifficulty = difficultyRef.current
    if (actionInFlightRef.current || current.status !== 'active') return
    if (activeDifficulty === 'cozy') return

    actionInFlightRef.current = true
    setError(null)
    void releaseWakeLock()

    if (activeDifficulty === 'balanced') {
      setBusyAction('pausing')
      try {
        const { data, error: rpcError } = await supabase.rpc('pause_study_session', {
          p_session_id: current.id,
        })
        if (rpcError) throw rpcError

        let pausedRow = normalizeStudySession(data)
        if (!pausedRow) {
          pausedRow = await fetchSessionById(current.id)
        }
        if (!pausedRow) {
          pausedRow = {
            ...current,
            status: 'paused',
            paused_at: new Date(getSyncedNow()).toISOString(),
          }
        }

        setPausedFallbackMs(getSyncedNow())
        setShowEscapeModal(false)
        onSessionUpdateRef.current(pausedRow)
      } catch (err) {
        const message = err instanceof Error ? err.message : ''
        if (message.toLowerCase().includes('target reached')) {
          actionInFlightRef.current = false
          setBusyAction(null)
          setShowEscapeModal(false)
          void handleComplete()
          return
        }
        setError(
          err instanceof Error
            ? `Failed to pause session: ${err.message}`
            : 'Failed to pause session.',
        )
      } finally {
        actionInFlightRef.current = false
        setBusyAction(null)
      }
      return
    }

    // Strict mode: tab-leave grace exceeded -> abandon & show failure summary.
    setBusyAction('abandoning')
    try {
      const { data, error: rpcError } = await supabase.rpc('abandon_study_session', {
        p_session_id: current.id,
      })
      if (rpcError) throw rpcError

      const xpPenalty = extractXpAmount(data, XP_PENALTY_KEYS)
      await onExitRef.current({ kind: 'failed_strict', xpPenalty })
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message.toLowerCase().includes('target reached')) {
        actionInFlightRef.current = false
        setBusyAction(null)
        setShowEscapeModal(false)
        void handleComplete()
        return
      }
      setError(
        err instanceof Error
          ? `Failed to end strict session: ${err.message}`
          : 'Failed to end strict session.',
      )
      actionInFlightRef.current = false
      setBusyAction(null)
    }
  }, [clearGraceTimer, fetchSessionById, getSyncedNow, handleComplete, releaseWakeLock])

  const handleResume = useCallback(async () => {
    if (actionInFlightRef.current) return
    const current = sessionRef.current
    actionInFlightRef.current = true
    setError(null)
    setBusyAction('resuming')

    try {
      const { data, error: rpcError } = await supabase.rpc('resume_study_session', {
        p_session_id: current.id,
      })
      if (rpcError) throw rpcError

      if (isResumeExpired(data)) {
        await onExitRef.current({ kind: 'expired' })
        return
      }

      let updatedRow = normalizeStudySession(data)
      if (!updatedRow) {
        updatedRow = await fetchSessionById(current.id)
      }

      if (!updatedRow || updatedRow.status === 'expired') {
        await onExitRef.current({ kind: 'expired' })
        return
      }

      setNowMs(getSyncedNow())
      onSessionUpdateRef.current(updatedRow)
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to resume session: ${err.message}`
          : 'Failed to resume session.',
      )
    } finally {
      actionInFlightRef.current = false
      setBusyAction(null)
    }
  }, [fetchSessionById])

  const handleConfirmAbandon = useCallback(async () => {
    if (actionInFlightRef.current) return
    const current = sessionRef.current
    const activeDifficulty = difficultyRef.current

    actionInFlightRef.current = true
    clearGraceTimer()
    hiddenAtRef.current = null
    setError(null)
    setBusyAction('abandoning')
    void releaseWakeLock()

    try {
      const { data, error: rpcError } = await supabase.rpc('abandon_study_session', {
        p_session_id: current.id,
      })
      if (rpcError) throw rpcError

      const xpPenalty = extractXpAmount(data, XP_PENALTY_KEYS)
      await onExitRef.current({
        kind: 'abandoned',
        difficulty: activeDifficulty,
        xpPenalty,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message.toLowerCase().includes('target reached')) {
        actionInFlightRef.current = false
        setBusyAction(null)
        setShowEscapeModal(false)
        void handleComplete()
        return
      }
      setError(
        err instanceof Error
          ? `Failed to abandon session: ${err.message}`
          : 'Failed to abandon session.',
      )
      setShowEscapeModal(false)
      actionInFlightRef.current = false
      setBusyAction(null)
    }
  }, [clearGraceTimer, handleComplete, releaseWakeLock])

  // Keep Screen Wake Lock active only while the session is actively running.
  useEffect(() => {
    let cancelled = false

    if (studySession.status === 'active') {
      void requestWakeLock(() => cancelled)
    } else {
      void releaseWakeLock()
    }

    return () => {
      cancelled = true
      void releaseWakeLock()
    }
  }, [studySession.status, requestWakeLock, releaseWakeLock])

  // Unlock AudioContext on first user gesture after reload, even if Wake Lock succeeded.
  useEffect(() => {
    if (studySession.status !== 'active') return
    const onFirstPointerDown = () => {
      unlockAudioContext()
    }
    window.addEventListener('pointerdown', onFirstPointerDown, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onFirstPointerDown)
    }
  }, [studySession.status])

  // Recover Wake Lock + AudioContext on first tap when initial request failed (e.g. page reload).
  useEffect(() => {
    if (!wakeLockUnavailable || studySession.status !== 'active') return
    const onPointerDown = () => {
      unlockAudioContext()
      void requestWakeLock()
    }
    window.addEventListener('pointerdown', onPointerDown, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [wakeLockUnavailable, studySession.status, requestWakeLock])

  // Zero-drift countdown tick using server-synced clock offset.
  useEffect(() => {
    if (studySession.status !== 'active') return

    const tick = () => {
      const localNow = Date.now()
      const activeDifficulty = difficultyRef.current
      const syncedNow = getSyncedNowMs(clockOffsetMsRef.current, localNow)
      setNowMs(syncedNow)

      const nextRemaining = calculateRemainingMs(sessionRef.current, syncedNow)
      if (nextRemaining <= 0) {
        if (!completedAttemptedRef.current && !actionInFlightRef.current) {
          void handleComplete()
        }
        return
      }

      if (
        (activeDifficulty === 'balanced' || activeDifficulty === 'strict') &&
        hasExceededTabLeaveGrace(hiddenAtRef.current, localNow)
      ) {
        void handleTabLeaveExceeded()
      }
    }

    tick()
    const intervalId = window.setInterval(tick, 250)
    return () => window.clearInterval(intervalId)
  }, [
    studySession.id,
    studySession.status,
    studySession.started_at,
    studySession.target_minutes,
    studySession.total_paused_seconds,
    handleComplete,
    handleTabLeaveExceeded,
  ])

  // Discord-style tab-leave detection using visibilitychange ONLY (no window.blur).
  useEffect(() => {
    const onVisibilityChange = () => {
      const current = sessionRef.current
      const activeDifficulty = difficultyRef.current

      if (document.hidden) {
        if (
          activeDifficulty === 'cozy' ||
          current.status !== 'active' ||
          actionInFlightRef.current
        ) {
          return
        }
        if (hiddenAtRef.current === null) {
          hiddenAtRef.current = Date.now()
          clearGraceTimer()
          graceTimerRef.current = window.setTimeout(() => {
            if (document.hidden) {
              if (
                sessionRef.current.status === 'active' &&
                calculateRemainingMs(sessionRef.current, getSyncedNow()) <= 0
              ) {
                void handleComplete()
                return
              }
              void handleTabLeaveExceeded()
            }
          }, TAB_LEAVE_GRACE_MS)
        }
        return
      }

      const hiddenAt = hiddenAtRef.current
      clearGraceTimer()
      hiddenAtRef.current = null

      if (current.status === 'active') {
        const syncedNow = getSyncedNow()
        setNowMs(syncedNow)
        if (calculateRemainingMs(current, syncedNow) <= 0) {
          if (!completedAttemptedRef.current && !actionInFlightRef.current) {
            void handleComplete()
          }
          return
        }
      }

      if (
        (activeDifficulty === 'balanced' || activeDifficulty === 'strict') &&
        current.status === 'active' &&
        hasExceededTabLeaveGrace(hiddenAt, Date.now())
      ) {
        void handleTabLeaveExceeded()
        return
      }

      if (current.status === 'active') {
        void requestWakeLock()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      clearGraceTimer()
    }
  }, [clearGraceTimer, getSyncedNow, handleComplete, handleTabLeaveExceeded, requestWakeLock])

  const remainingMs = calculateRemainingMs(studySession, nowMs, pausedFallbackMs)
  const countdownText = formatCountdown(remainingMs)
  const isPaused = studySession.status === 'paused'
  const penaltyInfo = DIFFICULTY_PENALTIES[difficulty]
  const hasBossQuest = Boolean(studySession.deadline_id)

  const modeBadgeClass =
    difficulty === 'strict'
      ? 'bg-terra text-on-accent'
      : difficulty === 'cozy'
        ? 'bg-sage text-on-accent'
        : 'bg-balanced text-ink'

  return (
    <main className="min-h-dvh w-full bg-page text-ink flex flex-col items-center justify-center p-6 px-[max(1.5rem,env(safe-area-inset-left))] pb-[max(1.5rem,env(safe-area-inset-bottom))] relative select-none">
      <div className="w-full max-w-md rounded-2xl border-2 border-border-ink bg-card p-8 shadow-[4px_4px_0px_var(--shadow-ink)] flex flex-col items-center text-center gap-5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center rounded-lg border-2 border-border-ink px-3 py-1 text-xs font-bold uppercase tracking-wider ${modeBadgeClass}`}
          >
            {penaltyInfo.label} Mode
          </span>
          {hasBossQuest && (
            <span className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-amber-soft px-2.5 py-1 text-xs font-bold text-ink">
              <Swords className="h-3.5 w-3.5 text-terra" />
              Boss Quest · +{bossQuestBonusPct}%
            </span>
          )}
        </div>

        {hasBossQuest && bossQuestTitle && (
          <p className="text-xs font-semibold text-ink-muted max-w-xs truncate">
            {bossQuestTitle}
          </p>
        )}

        <div
          aria-live="polite"
          className="font-mono tabular-nums text-[clamp(3rem,17vw,6rem)] font-bold tracking-tight text-ink py-2"
        >
          {countdownText}
        </div>

        <p className="text-xs text-ink-muted">{penaltyInfo.summary}</p>

        {wakeLockUnavailable && !isPaused && (
          <button
            type="button"
            onClick={() => {
              unlockAudioContext()
              void requestWakeLock()
            }}
            className="text-[11px] font-medium text-amber-ink bg-amber-warn border border-[#C79A3B] rounded-lg min-h-11 px-3 py-1.5 hover:bg-amber-soft transition cursor-pointer"
          >
            Screen Wake Lock paused — tap anywhere to keep screen awake (or use Cozy mode).
          </button>
        )}

        {busyAction === 'completing' && (
          <p className="inline-flex items-center gap-2 rounded-lg border border-border-ink bg-sage-soft px-3 py-1.5 text-xs font-bold text-ink">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sage" />
            Recording session...
          </p>
        )}

        {error && !isPaused && (
          <div
            role="alert"
            className="w-full rounded-lg border-2 border-terra bg-terra-soft px-4 py-3 text-xs font-medium text-terra-ink space-y-2"
          >
            <p>{error}</p>
            {completionFailed && (
              <button
                type="button"
                onClick={() => {
                  completedAttemptedRef.current = false
                  void handleComplete()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage min-h-11 px-3 py-1.5 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Complete
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => setShowEscapeModal(true)}
          className="mt-2 min-h-11 inline-flex items-center gap-2 rounded-lg border-2 border-border-ink bg-inset px-5 py-2.5 text-sm font-bold text-ink shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-terra-soft hover:text-terra-text active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Escape / Give Up
        </button>
      </div>

      {/* Cozy pixel cat companion in corner */}
      <div className="fixed bottom-0 right-0 pb-[max(1.5rem,env(safe-area-inset-bottom))] pr-[max(1.5rem,env(safe-area-inset-right))] flex flex-col items-end gap-1 z-10 pointer-events-none">
        <div className="relative">
          <button
            type="button"
            onClick={onPetCat}
            disabled={!onPetCat}
            aria-label={catName ? `Pet ${catName}` : 'Pet companion cat'}
            title={catName ? `Pet ${catName}` : 'Pet companion cat'}
            className="pointer-events-auto relative rounded-xl border-2 border-border-ink bg-card p-2 shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-hover active:translate-y-0.5 transition cursor-pointer disabled:cursor-default disabled:hover:bg-card"
          >
            <CatSprite breed={catBreed} className="h-12 w-12 cat-idle-bob" />
            <FloatingHearts burstKey={heartBurstKey} />
          </button>
          {activeBubble && (
            <CatSpeechBubble
              key={activeBubble.key}
              text={activeBubble.text}
              placement="top-right"
            />
          )}
        </div>
        {catName && (
          <span className="rounded border border-border-ink bg-card px-2 py-0.5 text-[11px] font-bold text-ink max-w-28 truncate">
            {catName}
          </span>
        )}
      </div>

      {/* Paused overlay (balanced mode after 10s tab leave or recovered paused session) */}
      {isPaused && (
        <div className="fixed inset-0 bg-overlay flex items-center justify-center p-6 z-20">
          <div className="w-full max-w-sm rounded-xl border-2 border-border-ink bg-card p-6 text-center space-y-4 shadow-[4px_4px_0px_var(--shadow-ink)]">
            <h2 className="text-xl font-bold text-ink">Session Paused</h2>
            <p className="font-mono tabular-nums text-4xl font-bold text-terra">
              {countdownText}
            </p>
            <p className="text-xs text-ink-muted leading-relaxed">
              You left the tab for more than 10 seconds. Resume within the{' '}
              {Math.round(pauseLimitSeconds / 60)}-minute pause limit to keep this session
              alive.
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleResume()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-sage px-4 py-2.5 text-sm font-bold text-on-accent shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'resuming' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Resume
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setShowEscapeModal(true)}
                className="w-full min-h-11 rounded-lg border-2 border-border-ink bg-inset px-4 py-2 text-xs font-bold text-ink hover:bg-terra-soft hover:text-terra-text transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Escape / Give Up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escape confirmation modal */}
      {showEscapeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="escape-modal-title"
          className="fixed inset-0 bg-overlay flex items-center justify-center p-6 z-30"
        >
          <div className="w-full max-w-sm rounded-xl border-2 border-border-ink bg-card p-6 space-y-4 shadow-[4px_4px_0px_var(--shadow-ink)]">
            <div className="flex items-center gap-2.5 text-terra">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 id="escape-modal-title" className="text-lg font-bold text-ink">
                Give up this session?
              </h2>
            </div>

            <p className="text-sm text-ink-secondary leading-relaxed">
              {penaltyInfo.escapeWarning}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setShowEscapeModal(false)}
                className="min-h-11 rounded-lg border-2 border-border-ink bg-inset px-4 py-2 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
              >
                Keep Focusing
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleConfirmAbandon()}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-terra min-h-11 px-4 py-2 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-terra-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'abandoning' && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Confirm Give Up
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
