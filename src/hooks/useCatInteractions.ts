import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getCatPersonality,
  type CatDialogueCategory,
} from '../data/catPersonalities.ts'
import {
  applyPetToAffection,
  isMissingSchemaError,
  mergeAffectionMaps,
  mergeAffectionRecords,
  normalizeAffectionRecord,
  pickDialogueLine,
  readLocalAffection,
  writeLocalAffection,
  type CatAffectionMap,
} from '../lib/catAffection.ts'
import type { CatRow } from '../lib/focusSession.ts'
import { supabase } from '../lib/supabase.ts'

export type CatBubbleSurface = 'header' | 'village' | 'focus' | 'modal'

export interface ActiveCatBubble {
  catId: string
  text: string
  category: CatDialogueCategory
  surface: CatBubbleSurface
  key: number
}

const BUBBLE_DISMISS_MS = 4200

export function useCatInteractions(userId: string) {
  const [affectionByCatId, setAffectionByCatId] = useState<CatAffectionMap>(() =>
    readLocalAffection(userId),
  )
  const [activeBubble, setActiveBubble] = useState<ActiveCatBubble | null>(null)
  const [heartBurstByCatId, setHeartBurstByCatId] = useState<Record<string, number>>(
    {},
  )

  const dbSyncAvailableRef = useRef(true)
  const bubbleTimerRef = useRef<number | null>(null)
  const bubbleSeqRef = useRef(0)
  const lastLineRef = useRef<Map<string, string>>(new Map())
  const affectionRef = useRef<CatAffectionMap>(affectionByCatId)

  useEffect(() => {
    affectionRef.current = affectionByCatId
  }, [affectionByCatId])

  useEffect(() => {
    let cancelled = false
    dbSyncAvailableRef.current = true
    const localMap = readLocalAffection(userId)
    affectionRef.current = localMap
    setAffectionByCatId(localMap)

    async function hydrateFromDb() {
      try {
        const { data, error } = await supabase
          .from('cats')
          .select('id, affection, last_petted_at, daily_pets_count, daily_pets_date')
          .eq('user_id', userId)

        if (cancelled) return

        if (error) {
          if (isMissingSchemaError(error)) {
            dbSyncAvailableRef.current = false
          }
          return
        }

        if (!Array.isArray(data)) return

        const remoteMap: CatAffectionMap = {}
        for (const row of data) {
          if (!row || typeof row.id !== 'string') continue
          remoteMap[row.id] = normalizeAffectionRecord(row)
        }

        const merged = mergeAffectionMaps(affectionRef.current, remoteMap)
        affectionRef.current = merged
        setAffectionByCatId(merged)
        writeLocalAffection(userId, merged)
      } catch {
        // Silent fallback to localStorage if DB hydration fails.
      }
    }

    void hydrateFromDb()

    return () => {
      cancelled = true
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current)
        bubbleTimerRef.current = null
      }
    }
  }, [userId])

  const triggerCatDialogue = useCallback(
    (
      cat: CatRow,
      category: CatDialogueCategory,
      surface: CatBubbleSurface,
    ) => {
      const personality = getCatPersonality(cat)
      const lines = personality.dialogue[category]
      const memoKey = `${cat.id}:${category}`
      const text = pickDialogueLine(lines, lastLineRef.current.get(memoKey))
      lastLineRef.current.set(memoKey, text)

      bubbleSeqRef.current += 1
      const key = bubbleSeqRef.current

      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current)
      }

      setActiveBubble({
        catId: cat.id,
        text,
        category,
        surface,
        key,
      })

      bubbleTimerRef.current = window.setTimeout(() => {
        setActiveBubble((prev) => (prev?.key === key ? null : prev))
        bubbleTimerRef.current = null
      }, BUBBLE_DISMISS_MS)
    },
    [],
  )

  const petCat = useCallback(
    (cat: CatRow, surface: CatBubbleSurface) => {
      setHeartBurstByCatId((prev) => ({
        ...prev,
        [cat.id]: (prev[cat.id] ?? 0) + 1,
      }))

      triggerCatDialogue(cat, 'onPet', surface)

      const petResult = applyPetToAffection(affectionRef.current[cat.id])
      const optimisticMap: CatAffectionMap = {
        ...affectionRef.current,
        [cat.id]: petResult.nextRecord,
      }
      affectionRef.current = optimisticMap
      setAffectionByCatId(optimisticMap)
      writeLocalAffection(userId, optimisticMap)

      if (dbSyncAvailableRef.current) {
        void (async () => {
          try {
            const { data, error } = await supabase.rpc('pet_cat', {
              p_cat_id: cat.id,
            })
            if (error) {
              if (isMissingSchemaError(error)) {
                dbSyncAvailableRef.current = false
              }
              return
            }
            if (data && typeof data === 'object') {
              const remoteRecord = normalizeAffectionRecord(data)
              const reconciled = mergeAffectionRecords(
                affectionRef.current[cat.id],
                remoteRecord,
              )
              const nextMap: CatAffectionMap = {
                ...affectionRef.current,
                [cat.id]: reconciled,
              }
              affectionRef.current = nextMap
              setAffectionByCatId(nextMap)
              writeLocalAffection(userId, nextMap)
            }
          } catch {
            // Keep optimistic localStorage state if RPC call fails.
          }
        })()
      }

      return {
        gainedPoint: petResult.gainedPoint,
        remainingToday: petResult.remainingToday,
      }
    },
    [triggerCatDialogue, userId],
  )

  return {
    affectionByCatId,
    activeBubble,
    heartBurstByCatId,
    triggerCatDialogue,
    petCat,
  }
}
