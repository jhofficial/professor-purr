import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  BookOpen,
  Check,
  Fish,
  Flame,
  HelpCircle,
  Loader2,
  LogOut,
  Pencil,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { CatProfileModal } from './CatProfileModal.tsx'
import { CatSpeechBubble, FloatingHearts } from './CatSpeechBubble.tsx'
import { DailyProgressCard } from './DailyProgressCard.tsx'
import { DeadlinesPanel } from './DeadlinesPanel.tsx'
import { FocusSessionView } from './FocusSessionView.tsx'
import { GuideModal } from './GuideModal.tsx'
import { CatSprite } from './PixelSprites.tsx'
import { SessionNotePrompt } from './SessionNotePrompt.tsx'
import { StudyLogDrawer } from './StudyLogDrawer.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'
import { VillageGrid } from './VillageGrid.tsx'
import { studyLogContent } from '../content/studyLogContent.ts'
import { useCatInteractions } from '../hooks/useCatInteractions.ts'
import { useStudyLog } from '../hooks/useStudyLog.ts'
import { supabase } from '../lib/supabase.ts'
import type { ThemeMode } from '../lib/theme.ts'
import {
  playCompletionChime,
  readSoundMuted,
  unlockAudioContext,
  writeSoundMuted,
} from '../lib/sound.ts'
import {
  DIFFICULTY_MODES,
  DIFFICULTY_PENALTIES,
  MAX_TARGET_MINUTES,
  MIN_TARGET_MINUTES,
  calculateExpectedRewards,
  clampTargetMinutes,
  computeClockOffsetMs,
  getCatDisplayName,
  getEffectiveStreakCount,
  getSyncedNowMs,
  normalizeStudySession,
  resolveSessionDifficulty,
  validateUsername,
  type CatRow,
  type DifficultyMode,
  type Profile,
  type SessionOutcome,
  type StudySession,
} from '../lib/focusSession.ts'
import {
  calculateVillageBuffs,
  type DeadlineRow,
  type VillagePlot,
} from '../lib/village.ts'

const DURATION_PRESETS = [15, 25, 45, 60] as const

interface OutcomeBanner {
  variant: 'success' | 'error' | 'warning'
  title: string
  detail: string
}

interface DashboardProps {
  session: Session
  theme?: ThemeMode
  onToggleTheme?: () => void
}

export function Dashboard({ session, theme = 'light', onToggleTheme }: DashboardProps) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cats, setCats] = useState<CatRow[]>([])
  const [plots, setPlots] = useState<VillagePlot[]>([])
  const [deadlines, setDeadlines] = useState<DeadlineRow[]>([])
  const [recentSessions, setRecentSessions] = useState<StudySession[]>([])
  const [soundMuted, setSoundMuted] = useState<boolean>(() => readSoundMuted())
  const [activeStudySession, setActiveStudySession] = useState<StudySession | null>(
    null,
  )
  const [clockOffsetMs, setClockOffsetMs] = useState(0)
  const [targetMinutes, setTargetMinutes] = useState<number>(25)
  const [selectedCatId, setSelectedCatId] = useState<string>('')
  const [selectedDeadlineId, setSelectedDeadlineId] = useState<string>('')
  const [initialized, setInitialized] = useState(false)
  const [loading, setLoading] = useState(true)
  const [updatingMode, setUpdatingMode] = useState<DifficultyMode | null>(null)
  const [startingSession, setStartingSession] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [showGuideModal, setShowGuideModal] = useState(false)
  const [showStudyLog, setShowStudyLog] = useState(false)
  const [pendingNoteSessionId, setPendingNoteSessionId] = useState<string | null>(null)
  const [inspectingCatId, setInspectingCatId] = useState<string | null>(null)
  const justStartedSessionIdRef = useRef<string | null>(null)
  const catInteractions = useCatInteractions(session.user.id)
  const syncedNowMs = getSyncedNowMs(clockOffsetMs)
  const studyLog = useStudyLog(session.user.id, syncedNowMs)
  const [showSaveModal, setShowSaveModal] = useState(false)
  const [saveUsername, setSaveUsername] = useState('')
  const [saveEmail, setSaveEmail] = useState('')
  const [savePassword, setSavePassword] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editingUsername, setEditingUsername] = useState(false)
  const [usernameDraft, setUsernameDraft] = useState('')
  const [savingUsername, setSavingUsername] = useState(false)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [banner, setBanner] = useState<OutcomeBanner | null>(null)
  const [error, setError] = useState<string | null>(null)

  const syncSelectedCat = useCallback((rows: CatRow[]) => {
    setSelectedCatId((prev) => {
      if (prev && rows.some((row) => row.id === prev)) return prev
      return rows[0]?.id ?? ''
    })
  }, [])

  const syncSelectedDeadline = useCallback((rows: DeadlineRow[]) => {
    setSelectedDeadlineId((prev) => {
      if (!prev) return ''
      return rows.some((row) => row.id === prev && !row.completed) ? prev : ''
    })
  }, [])

  const fetchActiveStudySession = useCallback(async () => {
    const { data, error: sessionError } = await supabase
      .from('study_sessions')
      .select('*')
      .eq('user_id', session.user.id)
      .in('status', ['active', 'paused'])
      .order('started_at', { ascending: false })
      .limit(1)

    if (sessionError) throw sessionError
    return normalizeStudySession(data?.[0] ?? null)
  }, [session.user.id])

  const refreshWorld = useCallback(async (): Promise<Profile> => {
    const [
      profileResult,
      catsResult,
      plotsResult,
      deadlinesResult,
      sessionsResult,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('username, total_xp, fish, streak_count, difficulty_mode, last_study_date')
        .eq('id', session.user.id)
        .single(),
      supabase
        .from('cats')
        .select('id, user_id, name, breed, assigned_plot_index, xp, level, fed_until, created_at')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('village_plots')
        .select('*')
        .eq('user_id', session.user.id)
        .order('plot_index', { ascending: true }),
      supabase
        .from('deadlines')
        .select('*')
        .eq('user_id', session.user.id)
        .order('completed', { ascending: true })
        .order('due_date', { ascending: true }),
      supabase
        .from('study_sessions')
        .select('*')
        .eq('user_id', session.user.id)
        .order('started_at', { ascending: false })
        .limit(20),
    ])

    if (profileResult.error) throw profileResult.error
    if (catsResult.error) throw catsResult.error
    if (plotsResult.error) throw plotsResult.error
    if (deadlinesResult.error) throw deadlinesResult.error
    if (sessionsResult.error) throw sessionsResult.error

    const nextProfile = profileResult.data as Profile
    const nextCats = (catsResult.data ?? []) as CatRow[]
    const nextPlots = (plotsResult.data ?? []) as VillagePlot[]
    const nextDeadlines = (deadlinesResult.data ?? []) as DeadlineRow[]
    const nextSessions = (sessionsResult.data ?? [])
      .map((row) => normalizeStudySession(row))
      .filter((row): row is StudySession => row !== null)

    setProfile(nextProfile)
    setCats(nextCats)
    setPlots(nextPlots)
    setDeadlines(nextDeadlines)
    setRecentSessions(nextSessions)
    syncSelectedCat(nextCats)
    syncSelectedDeadline(nextDeadlines)
    return nextProfile
  }, [session.user.id, syncSelectedCat, syncSelectedDeadline])

  const syncServerClock = useCallback(async () => {
    const t0 = Date.now()
    const { data, error: timeError } = await supabase.rpc('get_server_time')
    const t1 = Date.now()
    if (!timeError && data !== null) {
      setClockOffsetMs(computeClockOffsetMs(data, t0, t1))
    }
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [, recoveredSession] = await Promise.all([
        refreshWorld(),
        fetchActiveStudySession(),
        syncServerClock(),
        studyLog.refreshStudyLog(),
      ])

      setActiveStudySession(recoveredSession)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load dashboard data.',
      )
    } finally {
      setLoading(false)
      setInitialized(true)
    }
  }, [refreshWorld, fetchActiveStudySession, syncServerClock, studyLog.refreshStudyLog])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (!document.hidden) {
        void syncServerClock()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [syncServerClock])

  async function handleDifficultyChange(mode: DifficultyMode) {
    setUpdatingMode(mode)
    setError(null)
    try {
      const { error: rpcError } = await supabase.rpc('update_difficulty_mode', {
        p_mode: mode,
      })
      if (rpcError) throw rpcError
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('username, total_xp, fish, streak_count, difficulty_mode, last_study_date')
        .eq('id', session.user.id)
        .single()
      if (profileError) throw profileError
      setProfile(data as Profile)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to switch mode to ${mode}.`,
      )
    } finally {
      setUpdatingMode(null)
    }
  }

  async function handleStartFocus() {
    if (!selectedCatId) {
      setError('Select a cat before starting a focus session.')
      return
    }

    if (!soundMuted) {
      unlockAudioContext()
    }

    const minutes = clampTargetMinutes(targetMinutes)
    setTargetMinutes(minutes)
    setStartingSession(true)
    setError(null)
    setBanner(null)
    setPendingNoteSessionId(null)

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'start_study_session',
        {
          p_target_minutes: minutes,
          p_cat_id: selectedCatId,
          p_deadline_id: selectedDeadlineId || null,
        },
      )
      if (rpcError) throw rpcError

      let startedRow = normalizeStudySession(data)
      if (!startedRow && typeof data === 'string' && data.trim().length > 0) {
        const { data: byId, error: byIdError } = await supabase
          .from('study_sessions')
          .select('*')
          .eq('id', data)
          .maybeSingle()
        if (byIdError) throw byIdError
        startedRow = normalizeStudySession(byId)
      }
      if (!startedRow) {
        startedRow = await fetchActiveStudySession()
      }
      if (!startedRow) {
        throw new Error(
          'Session started, but could not load the active session row.',
        )
      }

      justStartedSessionIdRef.current = startedRow.id
      setActiveStudySession(startedRow)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to start focus session.',
      )
    } finally {
      setStartingSession(false)
    }
  }

  const handleToggleSound = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev
      writeSoundMuted(next)
      if (!next) {
        unlockAudioContext()
      }
      return next
    })
  }, [])

  const handleFocusExit = useCallback(
    async (outcome: SessionOutcome) => {
      if (outcome.kind === 'completed') {
        playCompletionChime(soundMuted)
      }
      const xpBefore = profile?.total_xp ?? null
      const fishBefore = profile?.fish ?? null
      const completedCatId = activeStudySession?.cat_id ?? selectedCatId
      const completedSessionId =
        outcome.kind === 'completed'
          ? (outcome.sessionId ?? activeStudySession?.id ?? null)
          : null
      justStartedSessionIdRef.current = null
      setActiveStudySession(null)

      let updatedProfile: Profile | null = null
      try {
        const [worldResult] = await Promise.all([
          refreshWorld(),
          studyLog.refreshStudyLog(),
        ])
        updatedProfile = worldResult
      } catch (err) {
        setError(
          err instanceof Error
            ? `Session ended, but failed to refresh village data: ${err.message}`
            : 'Session ended, but failed to refresh village data.',
        )
      }

      const xpAfter = updatedProfile?.total_xp ?? null
      const fishAfter = updatedProfile?.fish ?? null
      const xpDelta =
        xpBefore !== null && xpAfter !== null ? xpAfter - xpBefore : null
      const fishDelta =
        fishBefore !== null && fishAfter !== null ? fishAfter - fishBefore : null

      if (outcome.kind === 'completed') {
        const completedCat =
          cats.find((cat) => cat.id === completedCatId) ?? cats[0] ?? null
        if (completedCat) {
          catInteractions.triggerCatDialogue(
            completedCat,
            'onFocusComplete',
            'header',
          )
        }
        const awardedXp =
          outcome.xpAwarded ??
          (xpDelta !== null && xpDelta >= 0 ? xpDelta : null)
        const awardedFish =
          outcome.fishAwarded ??
          (fishDelta !== null && fishDelta >= 0 ? fishDelta : null)
        const detail =
          awardedXp !== null && awardedFish !== null
            ? `Awarded +${awardedXp} XP & +${awardedFish} Fish.`
            : awardedXp !== null
              ? `Awarded +${awardedXp} XP.`
              : awardedFish !== null
                ? `Awarded +${awardedFish} Fish.`
                : 'Rewards added to your profile.'
        setBanner({
          variant: 'success',
          title: 'Focus Session Complete!',
          detail,
        })
        setPendingNoteSessionId(completedSessionId)
        return
      }

      if (outcome.kind === 'failed_strict') {
        const lost =
          outcome.xpPenalty !== null
            ? Math.abs(outcome.xpPenalty)
            : xpDelta !== null && xpDelta < 0
              ? Math.abs(xpDelta)
              : null
        setBanner({
          variant: 'error',
          title: 'Session Failed',
          detail:
            lost !== null
              ? `Strict mode tab-leave exceeded 10 seconds. Penalty: -${lost} XP (-50% XP) and streak reset.`
              : 'Strict mode tab-leave exceeded 10 seconds. Penalty applied: -50% XP and streak reset.',
        })
        return
      }

      if (outcome.kind === 'expired') {
        setBanner({
          variant: 'warning',
          title: 'Pause Limit Expired',
          detail:
            'Your pause limit expired and the session could not be resumed.',
        })
        return
      }

      const lost =
        outcome.xpPenalty !== null
          ? Math.abs(outcome.xpPenalty)
          : xpDelta !== null && xpDelta < 0
            ? Math.abs(xpDelta)
            : null
      const penaltyNote =
        outcome.difficulty === 'cozy'
          ? 'Cozy mode: 0 XP penalty.'
          : outcome.difficulty === 'balanced'
            ? 'Balanced mode: -25% XP penalty.'
            : 'Strict mode: -50% XP penalty + streak reset.'
      setBanner({
        variant: 'warning',
        title: 'Session Abandoned',
        detail: lost !== null ? `${penaltyNote} (-${lost} XP)` : penaltyNote,
      })
    },
    [
      activeStudySession?.cat_id,
      activeStudySession?.id,
      catInteractions.triggerCatDialogue,
      cats,
      profile?.fish,
      profile?.total_xp,
      refreshWorld,
      selectedCatId,
      soundMuted,
      studyLog.refreshStudyLog,
    ],
  )

  async function handleSignOut() {
    setSigningOut(true)
    setError(null)
    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign out.')
      setSigningOut(false)
    }
  }

  function startEditingUsername() {
    setUsernameDraft(profile?.username?.trim() ?? '')
    setUsernameError(null)
    setEditingUsername(true)
  }

  function cancelEditingUsername() {
    if (savingUsername) return
    setEditingUsername(false)
    setUsernameError(null)
  }

  async function handleUsernameSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validated = validateUsername(usernameDraft)
    if (!validated.ok) {
      setUsernameError(validated.error)
      return
    }

    setSavingUsername(true)
    setUsernameError(null)
    try {
      const { data, error: rpcError } = await supabase.rpc('update_username', {
        p_username: validated.value,
      })
      if (rpcError) throw rpcError
      const savedName =
        typeof data === 'string' && data.trim().length > 0
          ? data.trim()
          : validated.value
      setProfile((prev) => (prev ? { ...prev, username: savedName } : prev))
      setEditingUsername(false)
      setBanner({
        variant: 'success',
        title: 'Username Updated',
        detail: `You are now known as ${savedName}.`,
      })
    } catch (err) {
      setUsernameError(
        err instanceof Error ? err.message : 'Failed to update username.',
      )
    } finally {
      setSavingUsername(false)
    }
  }

  function openSaveModal() {
    const existingName = profile?.username?.trim() ?? ''
    setSaveUsername(existingName && existingName !== 'Villager' ? existingName : '')
    setSaveEmail('')
    setSavePassword('')
    setSaveError(null)
    setConfirmDiscard(false)
    setShowSaveModal(true)
  }

  function closeSaveModal() {
    if (savingAccount || signingOut) return
    setShowSaveModal(false)
    setSaveError(null)
    setConfirmDiscard(false)
  }

  async function handleSaveVillage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaveError(null)
    const trimmedEmail = saveEmail.trim()
    if (!trimmedEmail || !savePassword) {
      setSaveError('Please enter both an email address and password.')
      return
    }
    if (savePassword.length < 6) {
      setSaveError('Password must be at least 6 characters.')
      return
    }

    let cleanUsername: string | null = null
    if (saveUsername.trim().length > 0) {
      const validated = validateUsername(saveUsername)
      if (!validated.ok) {
        setSaveError(validated.error)
        return
      }
      cleanUsername = validated.value
    }

    setSavingAccount(true)
    try {
      const { data, error: updateError } = await supabase.auth.updateUser({
        email: trimmedEmail,
        password: savePassword,
        ...(cleanUsername ? { data: { username: cleanUsername } } : {}),
      })
      if (updateError) throw updateError

      if (cleanUsername) {
        try {
          const { data: savedName } = await supabase.rpc('update_username', {
            p_username: cleanUsername,
          })
          const finalName =
            typeof savedName === 'string' && savedName.trim().length > 0
              ? savedName.trim()
              : cleanUsername
          setProfile((prev) => (prev ? { ...prev, username: finalName } : prev))
        } catch {
          // Best-effort profile update; auth metadata was already saved.
        }
      }

      setShowSaveModal(false)
      setSaveUsername('')
      setSaveEmail('')
      setSavePassword('')
      setConfirmDiscard(false)

      if (!data.user?.is_anonymous) {
        void refreshWorld().catch(() => {})
        setBanner({
          variant: 'success',
          title: 'Village Saved!',
          detail: `Your village is now linked to ${trimmedEmail}.`,
        })
      } else {
        setBanner({
          variant: 'success',
          title: 'Confirmation Email Sent',
          detail: `Check ${trimmedEmail} to confirm your email and finish saving your village.`,
        })
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save your village.',
      )
    } finally {
      setSavingAccount(false)
    }
  }

  // Wait for initial session recovery query so active/paused sessions never flash the dashboard.
  if (!initialized) {
    return (
      <main className="min-h-dvh bg-page text-ink-muted flex items-center justify-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-sage" />
        Opening your village...
      </main>
    )
  }

  const villageBuffs = calculateVillageBuffs(plots, cats, syncedNowMs)
  const bossQuestTotalBonusPct = 20 + villageBuffs.bossQuestBonusPct

  if (activeStudySession) {
    const matchedCat = cats.find((cat) => cat.id === activeStudySession.cat_id)
    const activeDifficulty = resolveSessionDifficulty(
      activeStudySession,
      profile,
    )
    const bossQuestTitle = activeStudySession.deadline_id
      ? (deadlines.find((d) => d.id === activeStudySession.deadline_id)
          ?.title ?? null)
      : null
    return (
      <FocusSessionView
        studySession={activeStudySession}
        difficulty={activeDifficulty}
        catName={matchedCat ? getCatDisplayName(matchedCat) : null}
        catBreed={matchedCat?.breed ?? null}
        clockOffsetMs={clockOffsetMs}
        bossQuestTitle={bossQuestTitle}
        pauseLimitSeconds={villageBuffs.totalPauseLimitSeconds}
        bossQuestBonusPct={bossQuestTotalBonusPct}
        isNewSessionStart={
          justStartedSessionIdRef.current === activeStudySession.id
        }
        activeBubble={
          catInteractions.activeBubble?.surface === 'focus' &&
          matchedCat &&
          catInteractions.activeBubble.catId === matchedCat.id
            ? {
                text: catInteractions.activeBubble.text,
                key: catInteractions.activeBubble.key,
              }
            : null
        }
        heartBurstKey={
          matchedCat ? (catInteractions.heartBurstByCatId[matchedCat.id] ?? 0) : 0
        }
        onPetCat={
          matchedCat
            ? () => {
                catInteractions.petCat(matchedCat, 'focus')
              }
            : undefined
        }
        onStartReaction={
          matchedCat
            ? (category) => {
                justStartedSessionIdRef.current = null
                catInteractions.triggerCatDialogue(
                  matchedCat,
                  category,
                  'focus',
                )
              }
            : undefined
        }
        onSessionUpdate={setActiveStudySession}
        onExit={handleFocusExit}
        onSyncClock={syncServerClock}
      />
    )
  }

  const currentMode: DifficultyMode = profile?.difficulty_mode ?? 'cozy'
  const incompleteDeadlines = deadlines.filter((d) => !d.completed)
  const hasBossQuest = Boolean(
    selectedDeadlineId &&
      incompleteDeadlines.some((d) => d.id === selectedDeadlineId),
  )
  const expectedRewards = calculateExpectedRewards(
    targetMinutes,
    hasBossQuest,
    villageBuffs,
  )
  const activeBuffBadges: string[] = []
  if (villageBuffs.xpBonusPct > 0) {
    activeBuffBadges.push(`+${villageBuffs.xpBonusPct}% XP`)
  }
  if (villageBuffs.fishBonusPct > 0) {
    activeBuffBadges.push(`+${villageBuffs.fishBonusPct}% Fish`)
  }
  if (villageBuffs.bossQuestBonusPct > 0) {
    activeBuffBadges.push(`+${villageBuffs.bossQuestBonusPct}% Boss Quest`)
  }
  if (villageBuffs.fishPondFlatBonus > 0) {
    activeBuffBadges.push(`+${villageBuffs.fishPondFlatBonus} Fish (25m+)`)
  }
  if (villageBuffs.pauseBonusSeconds > 0) {
    activeBuffBadges.push(
      `+${Math.round(villageBuffs.pauseBonusSeconds / 60)}m Pause`,
    )
  }
  const activeCompanionCat =
    cats.find((cat) => cat.id === selectedCatId) ?? cats[0] ?? null
  const inspectingCat = inspectingCatId
    ? (cats.find((cat) => cat.id === inspectingCatId) ?? null)
    : null
  const isGuest = Boolean(session.user.is_anonymous)
  const displayUsername =
    profile?.username?.trim() || session.user.email || 'Villager'
  const streakCount = getEffectiveStreakCount(
    profile?.streak_count,
    profile?.last_study_date,
    syncedNowMs,
  )

  return (
    <main className="min-h-dvh bg-page text-ink p-4 px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))] md:p-8 md:px-[max(2rem,env(safe-area-inset-left))] md:pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-border-ink bg-card px-5 py-3.5 shadow-[3px_3px_0px_var(--shadow-ink)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (activeCompanionCat) {
                    catInteractions.petCat(activeCompanionCat, 'header')
                  }
                }}
                disabled={!activeCompanionCat}
                title={
                  activeCompanionCat
                    ? `Pet ${getCatDisplayName(activeCompanionCat)}`
                    : 'Companion cat'
                }
                aria-label={
                  activeCompanionCat
                    ? `Pet ${getCatDisplayName(activeCompanionCat)}`
                    : 'Companion cat'
                }
                className="relative rounded-lg border-2 border-border-ink bg-hover p-1 hover:brightness-95 active:translate-y-0.5 transition cursor-pointer disabled:cursor-default disabled:hover:brightness-100"
              >
                <CatSprite
                  breed={activeCompanionCat?.breed}
                  className="h-9 w-9 cat-idle-bob"
                />
                <FloatingHearts
                  burstKey={
                    activeCompanionCat
                      ? (catInteractions.heartBurstByCatId[
                          activeCompanionCat.id
                        ] ?? 0)
                      : 0
                  }
                />
              </button>
              {catInteractions.activeBubble?.surface === 'header' && (
                <CatSpeechBubble
                  key={catInteractions.activeBubble.key}
                  text={catInteractions.activeBubble.text}
                  placement="bottom-left"
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-ink leading-tight">
                  Professor Purr
                </h1>
                {isGuest && (
                  <span className="inline-flex items-center rounded-md border border-border-ink bg-amber-warn px-1.5 py-0.5 text-[10px] font-bold text-amber-ink">
                    Guest · Unsaved
                  </span>
                )}
              </div>
              {editingUsername ? (
                <form
                  onSubmit={(e) => void handleUsernameSave(e)}
                  className="mt-0.5 space-y-1"
                >
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      aria-label="New username"
                      maxLength={20}
                      autoFocus
                      disabled={savingUsername}
                      value={usernameDraft}
                      onChange={(e) => {
                        setUsernameDraft(e.target.value)
                        if (usernameError) setUsernameError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') cancelEditingUsername()
                      }}
                      placeholder="2–20 chars"
                      className="w-36 rounded-md border-2 border-border-ink bg-inset px-2 py-0.5 text-xs font-semibold text-ink focus:outline-none focus:bg-card disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      aria-label="Save username"
                      disabled={savingUsername}
                      className="inline-flex items-center justify-center rounded-md border-2 border-border-ink bg-sage p-1 min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 text-on-accent hover:bg-sage-hover transition cursor-pointer disabled:opacity-50"
                    >
                      {savingUsername ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel username edit"
                      disabled={savingUsername}
                      onClick={cancelEditingUsername}
                      className="inline-flex items-center justify-center rounded-md border-2 border-border-ink bg-inset p-1 min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  {usernameError && (
                    <p role="alert" className="text-[10px] font-semibold text-terra-text">
                      {usernameError}
                    </p>
                  )}
                </form>
              ) : (
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-xs font-semibold text-ink-muted truncate">
                    {displayUsername}
                  </p>
                  <button
                    type="button"
                    aria-label="Edit username"
                    title="Edit username"
                    onClick={startEditingUsername}
                    className="shrink-0 inline-flex items-center justify-center min-h-11 min-w-11 -my-3 sm:my-0 sm:min-h-0 sm:min-w-0 rounded p-0.5 text-ink-muted hover:text-ink hover:bg-hover transition cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-inset px-2.5 py-1.5 text-xs font-bold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-[#D99B52]" />
              <span>{profile?.total_xp ?? 0} XP</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-inset px-2.5 py-1.5 text-xs font-bold text-ink">
              <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
              <span>{profile?.fish ?? 0} Fish</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-inset px-2.5 py-1.5 text-xs font-bold text-ink">
              <Flame className="h-3.5 w-3.5 text-terra" />
              <span>
                {streakCount} {streakCount === 1 ? 'day' : 'days'}
              </span>
            </div>

            <button
              type="button"
              aria-label={studyLogContent.dashboardTrigger.ariaLabel}
              title={studyLogContent.dashboardTrigger.label}
              onClick={() => setShowStudyLog(true)}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-inset px-2 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-sage" />
              <span>{studyLogContent.dashboardTrigger.label}</span>
            </button>

            <button
              type="button"
              aria-label="Open Village Guide"
              title="Village Guide"
              onClick={() => setShowGuideModal(true)}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-inset px-2 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5 text-sage" />
              <span>Guide</span>
            </button>

            {onToggleTheme && (
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            )}

            <button
              type="button"
              aria-label={
                soundMuted ? 'Unmute completion chime' : 'Mute completion chime'
              }
              aria-pressed={soundMuted}
              title={
                soundMuted ? 'Completion chime muted' : 'Completion chime enabled'
              }
              onClick={handleToggleSound}
              className="inline-flex items-center justify-center rounded-lg border-2 border-border-ink bg-inset p-1.5 min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 text-ink hover:bg-hover transition cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4 text-terra" />
              ) : (
                <Volume2 className="h-4 w-4 text-sage" />
              )}
            </button>

            <button
              type="button"
              aria-label="Refresh village"
              disabled={loading}
              onClick={() => void loadAll()}
              className="inline-flex items-center justify-center rounded-lg border-2 border-border-ink bg-inset p-1.5 min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              />
            </button>

            {isGuest ? (
              <button
                type="button"
                onClick={openSaveModal}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage px-3 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Save My Village
              </button>
            ) : (
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-btn-ink px-3 py-1.5 min-h-11 sm:min-h-9 text-xs font-bold text-btn-ink-text hover:bg-btn-ink-hover transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {signingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                Sign Out
              </button>
            )}
          </div>
        </header>

        {banner && (
          <div
            role="status"
            className={`rounded-xl border-2 border-border-ink px-4 py-3 shadow-[3px_3px_0px_var(--shadow-ink)] flex items-start justify-between gap-3 ${
              banner.variant === 'success'
                ? 'bg-sage-soft text-sage-ink'
                : banner.variant === 'error'
                  ? 'bg-terra-soft text-terra-ink'
                  : 'bg-amber-warn text-amber-ink'
            }`}
          >
            <div className="space-y-0.5">
              <p className="text-sm font-bold">{banner.title}</p>
              <p className="text-xs font-medium">{banner.detail}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setBanner(null)}
              className="shrink-0 -m-2.5 inline-flex items-center justify-center min-h-11 min-w-11 rounded-md p-1 opacity-70 hover:opacity-100 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {pendingNoteSessionId && (
          <SessionNotePrompt
            sessionId={pendingNoteSessionId}
            onSave={studyLog.saveSessionNote}
            onDismiss={() => setPendingNoteSessionId(null)}
          />
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border-2 border-terra bg-terra-soft px-4 py-3 text-sm font-medium text-terra-ink"
          >
            {error}
          </div>
        )}

        {/* Interactive 6-Plot Cat Village */}
        <VillageGrid
          plots={plots}
          cats={cats}
          fishBalance={profile?.fish ?? 0}
          nowMs={syncedNowMs}
          affectionByCatId={catInteractions.affectionByCatId}
          activeBubble={
            catInteractions.activeBubble?.surface === 'village'
              ? {
                  catId: catInteractions.activeBubble.catId,
                  text: catInteractions.activeBubble.text,
                  key: catInteractions.activeBubble.key,
                }
              : null
          }
          heartBurstByCatId={catInteractions.heartBurstByCatId}
          onPetCat={(cat) => {
            catInteractions.petCat(cat, 'village')
          }}
          onInspectCat={(cat) => setInspectingCatId(cat.id)}
          onRefresh={async () => {
            await refreshWorld()
          }}
          onNotice={(msg, variant = 'success') =>
            setBanner({
              variant,
              title: variant === 'warning' ? 'Refresh Needed' : 'Village Updated',
              detail: msg,
            })
          }
        />

        {/* Focus Launcher + Deadlines */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Focus Launcher */}
          <section className="lg:col-span-7 rounded-xl border-2 border-border-ink bg-card p-5 shadow-[3px_3px_0px_var(--shadow-ink)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">
                  Focus Session
                </h2>
                <p className="text-xs text-ink-muted">
                  {DIFFICULTY_PENALTIES[currentMode].summary}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-lg border-2 border-border-ink px-2.5 py-1 text-xs font-bold ${
                  hasBossQuest
                    ? 'bg-amber-soft text-ink'
                    : 'bg-inset text-ink'
                }`}
              >
                {hasBossQuest && (
                  <Swords className="h-3.5 w-3.5 text-terra" />
                )}
                {expectedRewards.xp === expectedRewards.fish
                  ? `+${expectedRewards.xp} XP & Fish`
                  : `+${expectedRewards.xp} XP · +${expectedRewards.fish} Fish`}
              </span>
            </div>

            {/* Active Village Buffs */}
            <div className="rounded-lg border-2 border-border-ink bg-inset px-3 py-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Active Village Buffs
                </span>
                {villageBuffs.purringPlotCount > 0 && (
                  <span className="rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold text-amber-ink">
                    Purring 2× ({villageBuffs.purringPlotCount})
                  </span>
                )}
              </div>
              {activeBuffBadges.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {activeBuffBadges.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-md border border-border-ink bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-sage-ink"
                    >
                      {badge}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-ink-muted">
                  Assign a cat to a built plot to activate village perks.
                </p>
              )}
            </div>

            <div className="space-y-4">
              {/* Duration */}
              <div className="space-y-2">
                <label
                  htmlFor="focus-duration-input"
                  className="block text-xs font-bold text-ink"
                >
                  Duration ({MIN_TARGET_MINUTES}–{MAX_TARGET_MINUTES} minutes)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      id="focus-duration-input"
                      type="number"
                      min={MIN_TARGET_MINUTES}
                      max={MAX_TARGET_MINUTES}
                      step={1}
                      value={targetMinutes}
                      onChange={(e) => setTargetMinutes(Number(e.target.value))}
                      onBlur={() =>
                        setTargetMinutes((prev) => clampTargetMinutes(prev))
                      }
                      className="w-20 rounded-lg border-2 border-border-ink bg-inset px-2.5 py-1.5 text-sm font-bold text-ink focus:outline-none focus:bg-card"
                    />
                    <span className="text-xs font-semibold text-ink-muted">
                      min
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTargetMinutes(preset)}
                        className={`rounded-lg border-2 border-border-ink min-h-11 min-w-11 sm:min-h-0 px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                          targetMinutes === preset
                            ? 'bg-sage text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)]'
                            : 'bg-inset text-ink hover:bg-hover'
                        }`}
                      >
                        {preset}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cat + Boss Quest */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="focus-cat-select"
                    className="block text-xs font-bold text-ink"
                  >
                    Companion Cat
                  </label>
                  {cats.length === 0 ? (
                    <p className="text-xs text-ink-muted pt-1">
                      No cats available.
                    </p>
                  ) : (
                    <select
                      id="focus-cat-select"
                      value={selectedCatId}
                      onChange={(e) => setSelectedCatId(e.target.value)}
                      className="w-full truncate rounded-lg border-2 border-border-ink bg-inset pl-3 pr-8 py-2 text-sm font-semibold text-ink focus:outline-none focus:bg-card"
                    >
                      {cats.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {getCatDisplayName(cat)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="focus-deadline-select"
                      className="block text-xs font-bold text-ink"
                    >
                      Boss Quest (Optional)
                    </label>
                    {hasBossQuest && (
                      <span className="rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold text-ink">
                        +{bossQuestTotalBonusPct}% XP &amp; Fish
                      </span>
                    )}
                  </div>
                  <select
                    id="focus-deadline-select"
                    value={hasBossQuest ? selectedDeadlineId : ''}
                    onChange={(e) => setSelectedDeadlineId(e.target.value)}
                    className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:bg-card"
                  >
                    <option value="">None (Standard session)</option>
                    {incompleteDeadlines.map((deadline) => (
                      <option key={deadline.id} value={deadline.id}>
                        {deadline.title} (+{bossQuestTotalBonusPct}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Difficulty */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-ink">
                  Focus Mode
                </span>
                <div className="flex flex-wrap gap-2">
                  {DIFFICULTY_MODES.map((mode) => {
                    const isActive = currentMode === mode
                    const isUpdating = updatingMode === mode
                    const activeColor =
                      mode === 'strict'
                        ? 'bg-terra text-on-accent'
                        : mode === 'cozy'
                          ? 'bg-sage text-on-accent'
                          : 'bg-balanced text-ink'
                    return (
                      <button
                        key={mode}
                        type="button"
                        disabled={updatingMode !== null || startingSession}
                        onClick={() => void handleDifficultyChange(mode)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink min-h-11 sm:min-h-0 px-3.5 py-1.5 text-xs font-bold capitalize transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isActive
                            ? `${activeColor} shadow-[2px_2px_0px_var(--shadow-ink)]`
                            : 'bg-inset text-ink hover:bg-hover'
                        }`}
                      >
                        {isUpdating && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {mode}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-border-muted">
              <p className="text-xs font-medium text-ink-muted">
                {hasBossQuest
                  ? `Boss Quest active: +${bossQuestTotalBonusPct}% XP & Fish bonus on completion.`
                  : `Attach an open deadline to earn +${bossQuestTotalBonusPct}% XP & Fish.`}
              </p>
              <button
                type="button"
                disabled={
                  startingSession || !selectedCatId || updatingMode !== null
                }
                onClick={() => void handleStartFocus()}
                className="inline-flex items-center gap-2 rounded-lg border-2 border-border-ink bg-sage px-5 py-2.5 text-sm font-bold text-on-accent shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {startingSession ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Start Focus
              </button>
            </div>
          </section>

          {/* Deadlines Panel */}
          <div className="lg:col-span-5">
            <DeadlinesPanel
              userId={session.user.id}
              deadlines={deadlines}
              selectedDeadlineId={selectedDeadlineId}
              nowMs={syncedNowMs}
              bossQuestBonusPct={bossQuestTotalBonusPct}
              onSelectBossQuest={setSelectedDeadlineId}
              onRefresh={async () => {
                await refreshWorld()
              }}
              onNotice={(msg, variant = 'success') =>
                setBanner({
                  variant,
                  title:
                    variant === 'warning'
                      ? 'Refresh Needed'
                      : 'Deadlines Updated',
                  detail: msg,
                })
              }
            />
          </div>
        </div>

        {/* Daily Progress & Recent Sessions */}
        <DailyProgressCard sessions={recentSessions} nowMs={syncedNowMs} />
      </div>

      {showGuideModal && (
        <GuideModal onClose={() => setShowGuideModal(false)} />
      )}

      <StudyLogDrawer
        isOpen={showStudyLog}
        sessions={studyLog.completedSessions}
        stats={studyLog.stats}
        deadlines={deadlines}
        loading={studyLog.loading}
        onSaveNote={studyLog.saveSessionNote}
        onClose={() => setShowStudyLog(false)}
      />

      {showSaveModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-village-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-overlay p-4"
          onClick={closeSaveModal}
        >
          <div
            className="w-full max-w-md rounded-xl border-2 border-border-ink bg-card p-5 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Guest Account Upgrade
                </p>
                <h2
                  id="save-village-modal-title"
                  className="text-lg font-bold text-ink"
                >
                  Save My Village
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close save village modal"
                disabled={savingAccount || signingOut}
                onClick={closeSaveModal}
                className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Link an email and password to keep all your cats, buildings, fish,
              and study history across devices. Your current village stays
              intact.
            </p>

            <form
              onSubmit={(e) => void handleSaveVillage(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="save-village-username"
                  className="block text-xs font-bold text-ink"
                >
                  Username (optional)
                </label>
                <input
                  id="save-village-username"
                  type="text"
                  autoComplete="username"
                  maxLength={20}
                  disabled={savingAccount || signingOut}
                  value={saveUsername}
                  onChange={(e) => setSaveUsername(e.target.value)}
                  placeholder="2–20 characters"
                  className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="save-village-email"
                  className="block text-xs font-bold text-ink"
                >
                  Email
                </label>
                <input
                  id="save-village-email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={savingAccount || signingOut}
                  value={saveEmail}
                  onChange={(e) => setSaveEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="save-village-password"
                  className="block text-xs font-bold text-ink"
                >
                  Password
                </label>
                <input
                  id="save-village-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  disabled={savingAccount || signingOut}
                  value={savePassword}
                  onChange={(e) => setSavePassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-card disabled:opacity-50"
                />
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
                >
                  {saveError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingAccount || signingOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-sage py-2.5 px-4 text-sm font-bold text-on-accent shadow-[3px_3px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingAccount ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Village...
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Save My Village
                  </>
                )}
              </button>
            </form>

            <div className="pt-3 border-t border-dashed border-border-muted space-y-2.5">
              {!confirmDiscard ? (
                <button
                  type="button"
                  disabled={savingAccount || signingOut}
                  onClick={() => setConfirmDiscard(true)}
                  className="w-full min-h-11 rounded-lg py-1.5 text-xs font-semibold text-ink-muted hover:text-terra-text transition cursor-pointer disabled:opacity-50"
                >
                  Discard Guest Village
                </button>
              ) : (
                <div className="rounded-lg border-2 border-terra bg-terra-soft p-3 space-y-2.5">
                  <div className="flex items-start gap-2 text-terra-ink">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <p className="text-xs font-medium leading-relaxed">
                      Signing out without linking an email permanently loses
                      access to this guest village (cats, buildings, fish, and
                      history).
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => setConfirmDiscard(false)}
                      className="rounded-lg border-2 border-border-ink bg-inset min-h-11 px-3 py-1.5 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => void handleSignOut()}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-terra min-h-11 px-3 py-1.5 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-terra-hover transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {signingOut && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Yes, Discard Guest Village
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {inspectingCat && (
        <CatProfileModal
          cat={inspectingCat}
          plots={plots}
          nowMs={syncedNowMs}
          affectionRecord={catInteractions.affectionByCatId[inspectingCat.id]}
          activeBubble={
            catInteractions.activeBubble?.surface === 'modal' &&
            catInteractions.activeBubble.catId === inspectingCat.id
              ? {
                  text: catInteractions.activeBubble.text,
                  key: catInteractions.activeBubble.key,
                }
              : null
          }
          heartBurstKey={
            catInteractions.heartBurstByCatId[inspectingCat.id] ?? 0
          }
          onPet={(cat) => {
            catInteractions.petCat(cat, 'modal')
          }}
          onClose={() => setInspectingCatId(null)}
        />
      )}
    </main>
  )
}
