import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isMissingSchemaError } from '../lib/catAffection.ts'
import { normalizeStudySession, type StudySession } from '../lib/focusSession.ts'
import {
  applyLocalNoteChange,
  computeStudyStats,
  readLocalSessionNotes,
  reconcileLocalNotesWithRemote,
  resolveSessionNote,
  sanitizeSessionNote,
  writeLocalSessionNotes,
  type LocalSessionNotesMap,
} from '../lib/studyStats.ts'
import { supabase } from '../lib/supabase.ts'

const STUDY_LOG_LIMIT = 500

export function useStudyLog(userId: string, nowMs: number) {
  const [sessions, setSessions] = useState<StudySession[]>([])
  const [localNotes, setLocalNotes] = useState<LocalSessionNotesMap>(() =>
    readLocalSessionNotes(userId),
  )
  const [hasRemoteNoteColumn, setHasRemoteNoteColumn] = useState(false)
  const [loading, setLoading] = useState(true)

  const dbSyncAvailableRef = useRef(true)
  const hasRemoteNoteColumnRef = useRef(false)
  const localNotesRef = useRef<LocalSessionNotesMap>(localNotes)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    localNotesRef.current = localNotes
  }, [localNotes])

  const refreshStudyLog = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('study_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(STUDY_LOG_LIMIT)

      if (!mountedRef.current) return
      if (error || !Array.isArray(data)) return

      const remoteHasNote = data.some(
        (row) => row !== null && typeof row === 'object' && 'note' in row,
      )
      if (remoteHasNote) {
        hasRemoteNoteColumnRef.current = true
        setHasRemoteNoteColumn(true)
      }

      const normalized = data
        .map((row) => normalizeStudySession(row))
        .filter((row): row is StudySession => row !== null)

      const reconciled = reconcileLocalNotesWithRemote(
        localNotesRef.current,
        normalized,
        hasRemoteNoteColumnRef.current,
      )
      localNotesRef.current = reconciled
      setLocalNotes(reconciled)
      writeLocalSessionNotes(userId, reconciled)
      setSessions(normalized)
    } catch {
      // Keep existing state and localStorage notes if DB refresh fails.
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }, [userId])

  useEffect(() => {
    dbSyncAvailableRef.current = true
    hasRemoteNoteColumnRef.current = false
    setHasRemoteNoteColumn(false)
    const initialLocal = readLocalSessionNotes(userId)
    localNotesRef.current = initialLocal
    setLocalNotes(initialLocal)
    setSessions([])
    void refreshStudyLog()
  }, [userId, refreshStudyLog])

  const saveSessionNote = useCallback(
    async (sessionId: string, rawNote: string): Promise<boolean> => {
      if (!sessionId) return false
      const cleanNote = sanitizeSessionNote(rawNote)

      const optimisticNotes = applyLocalNoteChange(
        localNotesRef.current,
        sessionId,
        cleanNote,
        false,
      )
      localNotesRef.current = optimisticNotes
      setLocalNotes(optimisticNotes)
      writeLocalSessionNotes(userId, optimisticNotes)

      setSessions((prev) =>
        prev.map((row) =>
          row.id === sessionId ? { ...row, note: cleanNote } : row,
        ),
      )

      if (dbSyncAvailableRef.current) {
        try {
          const { error } = await supabase.rpc('update_study_session_note', {
            p_session_id: sessionId,
            p_note: cleanNote,
          })
          if (error) {
            if (isMissingSchemaError(error)) {
              dbSyncAvailableRef.current = false
            }
            return true
          }

          if (!mountedRef.current) return true
          const syncedNotes = applyLocalNoteChange(
            localNotesRef.current,
            sessionId,
            cleanNote,
            true,
          )
          localNotesRef.current = syncedNotes
          setLocalNotes(syncedNotes)
          writeLocalSessionNotes(userId, syncedNotes)
        } catch {
          // Keep optimistic local state if RPC fails transiently.
        }
      }

      return true
    },
    [userId],
  )

  const hydratedSessions = useMemo(
    () =>
      sessions.map((row) => ({
        ...row,
        note: resolveSessionNote(row, localNotes, hasRemoteNoteColumn),
      })),
    [sessions, localNotes, hasRemoteNoteColumn],
  )

  const completedSessions = useMemo(
    () => hydratedSessions.filter((row) => row.status === 'completed'),
    [hydratedSessions],
  )

  const stats = useMemo(
    () => computeStudyStats(hydratedSessions, nowMs),
    [hydratedSessions, nowMs],
  )

  return {
    sessions: hydratedSessions,
    completedSessions,
    stats,
    loading,
    refreshStudyLog,
    saveSessionNote,
  }
}
