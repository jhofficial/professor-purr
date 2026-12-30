import { useMemo, useState } from 'react'
import { ArrowUpCircle, Fish, Heart, Info, Loader2, MapPin, Plus, Sparkles, X } from 'lucide-react'
import { CatSpeechBubble, FloatingHearts } from './CatSpeechBubble.tsx'
import { BuildingSprite, CatSprite } from './PixelSprites.tsx'
import { getCatPersonality } from '../data/catPersonalities.ts'
import {
  AFFECTION_MAX_HEARTS,
  getAffectionTier,
  type CatAffectionMap,
} from '../lib/catAffection.ts'
import { supabase } from '../lib/supabase.ts'
import { getCatDisplayName, type CatRow } from '../lib/focusSession.ts'
import {
  BUILDABLE_TYPES,
  BUILDING_META,
  CAT_BREEDS,
  CAT_BREED_META,
  MAX_CATS,
  MAX_PLOT_LEVEL,
  TREAT_FISH_COST,
  calculateVillageBuffs,
  formatBuildingPerk,
  formatPurringRemaining,
  getBuildingMeta,
  getCatAdoptionCost,
  getPlotUpgradeCost,
  isCatPurring,
  normalizeCatBreed,
  sortPlotsByIndex,
  validateCatName,
  type BuildableBuildingType,
  type CatBreed,
  type VillagePlot,
} from '../lib/village.ts'

interface VillageGridProps {
  plots: VillagePlot[]
  cats: CatRow[]
  fishBalance: number
  nowMs?: number
  affectionByCatId?: CatAffectionMap
  activeBubble?: { catId: string; text: string; key: number } | null
  heartBurstByCatId?: Record<string, number>
  onPetCat?: (cat: CatRow) => void
  onInspectCat?: (cat: CatRow) => void
  onRefresh: () => Promise<void>
  onNotice?: (message: string, variant?: 'success' | 'warning') => void
}

export function VillageGrid({
  plots,
  cats,
  fishBalance,
  nowMs = Date.now(),
  affectionByCatId,
  activeBubble = null,
  heartBurstByCatId,
  onPetCat,
  onInspectCat,
  onRefresh,
  onNotice,
}: VillageGridProps) {
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState<'map' | 'cats'>('map')
  const [assigningCatId, setAssigningCatId] = useState<string | null>(null)
  const [rosterError, setRosterError] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)

  const [showAdoptModal, setShowAdoptModal] = useState(false)
  const [adoptName, setAdoptName] = useState('')
  const [adoptBreed, setAdoptBreed] = useState<CatBreed>('tuxedo')
  const [adopting, setAdopting] = useState(false)
  const [adoptError, setAdoptError] = useState<string | null>(null)

  const sortedPlots = useMemo(() => sortPlotsByIndex(plots), [plots])
  const builtPlots = useMemo(
    () =>
      sortedPlots.filter((p) => p.level > 0 && p.building_type !== 'empty'),
    [sortedPlots],
  )
  const villageBuffs = useMemo(
    () => calculateVillageBuffs(plots, cats, nowMs),
    [plots, cats, nowMs],
  )
  const buildCost = getPlotUpgradeCost(0) ?? 200
  const selectedPlot =
    selectedPlotIndex === null
      ? null
      : (sortedPlots.find((p) => p.plot_index === selectedPlotIndex) ?? null)
  const selectedPlotBuff = selectedPlot
    ? (villageBuffs.plotsByIndex[selectedPlot.plot_index] ?? null)
    : null

  const adoptionCost = getCatAdoptionCost(cats.length)
  const canAdoptMore = adoptionCost !== null

  function openPlot(plotIndex: number) {
    setSelectedPlotIndex(plotIndex)
    setModalError(null)
  }

  function closeModal() {
    if (busyAction !== null) return
    setSelectedPlotIndex(null)
    setModalError(null)
  }

  function openAdoptModal() {
    setAdoptName('')
    setAdoptBreed('tuxedo')
    setAdoptError(null)
    setShowAdoptModal(true)
  }

  function closeAdoptModal() {
    if (adopting) return
    setShowAdoptModal(false)
    setAdoptError(null)
  }

  async function handleAdoptSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (adoptionCost === null) return

    const validated = validateCatName(adoptName)
    if (!validated.ok) {
      setAdoptError(validated.error)
      return
    }
    if (fishBalance < adoptionCost) {
      setAdoptError(
        `Not enough fish (need ${adoptionCost}, have ${fishBalance}).`,
      )
      return
    }

    setAdopting(true)
    setAdoptError(null)
    try {
      const { error: rpcError } = await supabase.rpc('adopt_cat', {
        p_name: validated.value,
        p_breed: adoptBreed,
      })
      if (rpcError) throw rpcError
      setShowAdoptModal(false)
      setAdoptName('')
      onNotice?.(
        `Adopted ${validated.value} (${CAT_BREED_META[adoptBreed].label})! They arrived at Plot #1.`,
        'success',
      )
      void onRefresh().catch(() => {
        onNotice?.(
          `Adopted ${validated.value}, but failed to refresh village. Tap refresh to sync.`,
          'warning',
        )
      })
    } catch (err) {
      setAdoptError(err instanceof Error ? err.message : 'Failed to adopt cat.')
    } finally {
      setAdopting(false)
    }
  }

  async function handleBuild(plotIndex: number, buildingType: BuildableBuildingType) {
    setBusyAction(`build:${buildingType}`)
    setModalError(null)
    try {
      const { error: rpcError } = await supabase.rpc('upgrade_village_plot', {
        p_plot_index: plotIndex,
        p_building_type: buildingType,
      })
      if (rpcError) throw rpcError
      setSelectedPlotIndex(null)
      onNotice?.(
        `Built ${BUILDING_META[buildingType].label} on Plot #${plotIndex} (Lv 1).`,
        'success',
      )
      void onRefresh().catch(() => {
        onNotice?.(
          `Built ${BUILDING_META[buildingType].label}, but failed to refresh village. Tap refresh to sync.`,
          'warning',
        )
      })
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to build on this plot.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleUpgrade(plot: VillagePlot) {
    setBusyAction('upgrade')
    setModalError(null)
    try {
      const { error: rpcError } = await supabase.rpc('upgrade_village_plot', {
        p_plot_index: plot.plot_index,
        p_building_type: null,
      })
      if (rpcError) throw rpcError
      setSelectedPlotIndex(null)
      onNotice?.(
        `Upgraded ${getBuildingMeta(plot.building_type).label} to Lv ${plot.level + 1}.`,
        'success',
      )
      void onRefresh().catch(() => {
        onNotice?.(
          `Upgraded ${getBuildingMeta(plot.building_type).label}, but failed to refresh village. Tap refresh to sync.`,
          'warning',
        )
      })
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to upgrade building.')
    } finally {
      setBusyAction(null)
    }
  }

  function reportActionError(message: string) {
    if (selectedPlotIndex !== null) {
      setModalError(message)
    } else {
      setRosterError(message)
    }
  }

  function switchTab(next: 'map' | 'cats') {
    setActiveTab(next)
    setRosterError(null)
    setAssigningCatId(null)
  }

  async function handleMoveCat(cat: CatRow, plotIndex: number) {
    const catName = getCatDisplayName(cat)
    setBusyAction(`move_cat:${cat.id}`)
    setModalError(null)
    setRosterError(null)
    try {
      const { error: rpcError } = await supabase.rpc('assign_cat_to_plot', {
        p_cat_id: cat.id,
        p_plot_index: plotIndex,
      })
      if (rpcError) throw rpcError
      setSelectedPlotIndex(null)
      setAssigningCatId(null)
      onNotice?.(`Moved ${catName} to Plot #${plotIndex}.`, 'success')
      void onRefresh().catch(() => {
        onNotice?.(
          `Moved ${catName}, but failed to refresh village. Tap refresh to sync.`,
          'warning',
        )
      })
    } catch (err) {
      reportActionError(
        err instanceof Error ? err.message : 'Failed to move cat.',
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function handleFeedCat(cat: CatRow) {
    const catName = getCatDisplayName(cat)
    setModalError(null)
    setRosterError(null)
    if (fishBalance < TREAT_FISH_COST) {
      reportActionError(
        `Not enough fish (need ${TREAT_FISH_COST}, have ${fishBalance}).`,
      )
      return
    }
    setBusyAction(`feed_cat:${cat.id}`)
    try {
      const { error: rpcError } = await supabase.rpc('feed_cat', {
        p_cat_id: cat.id,
      })
      if (rpcError) throw rpcError
      setSelectedPlotIndex(null)
      onNotice?.(
        `Gave ${catName} a treat (-${TREAT_FISH_COST} Fish)! Purring (2×) active for 24h.`,
        'success',
      )
      void onRefresh().catch(() => {
        onNotice?.(
          `Fed ${catName}, but failed to refresh village. Tap refresh to sync.`,
          'warning',
        )
      })
    } catch (err) {
      reportActionError(
        err instanceof Error ? err.message : 'Failed to give treat.',
      )
    } finally {
      setBusyAction(null)
    }
  }

  const upgradeCost = selectedPlot ? getPlotUpgradeCost(selectedPlot.level) : null

  return (
    <section className="rounded-xl border-2 border-border-ink bg-card p-5 shadow-[3px_3px_0px_var(--shadow-ink)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Cat Village
          </h2>
          <p className="text-xs text-ink-muted">
            Click an empty plot to build ({buildCost} Fish) or a built plot to upgrade and
            assign cats to activate perks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-inset px-2.5 py-1 text-xs font-bold text-ink">
            {cats.length}/{MAX_CATS} Cats
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-warm px-2.5 py-1 text-xs font-bold text-ink">
            <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
            {fishBalance} Fish
          </span>
          {canAdoptMore && (
            <button
              type="button"
              onClick={openAdoptModal}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage min-h-11 sm:min-h-0 px-3 py-1 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Adopt a Cat
            </button>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Village view"
        className="inline-flex items-center rounded-lg border-2 border-border-ink bg-inset p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'map'}
          onClick={() => switchTab('map')}
          className={`min-h-11 sm:min-h-0 rounded-md px-3 py-1 text-xs font-bold transition cursor-pointer ${
            activeTab === 'map'
              ? 'bg-sage text-on-accent border border-border-ink shadow-[1px_1px_0px_var(--shadow-ink)]'
              : 'text-ink-muted hover:text-ink border border-transparent'
          }`}
        >
          Village Map
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cats'}
          onClick={() => switchTab('cats')}
          className={`min-h-11 sm:min-h-0 rounded-md px-3 py-1 text-xs font-bold transition cursor-pointer ${
            activeTab === 'cats'
              ? 'bg-sage text-on-accent border border-border-ink shadow-[1px_1px_0px_var(--shadow-ink)]'
              : 'text-ink-muted hover:text-ink border border-transparent'
          }`}
        >
          My Cats ({cats.length}/{MAX_CATS})
        </button>
      </div>

      {activeTab === 'map' ? (
        sortedPlots.length === 0 ? (
          <p className="rounded-lg border-2 border-dashed border-border-muted bg-inset p-6 text-center text-xs text-ink-muted">
            No village plots found for this account.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {sortedPlots.map((plot) => {
            const isEmpty = plot.level === 0 || plot.building_type === 'empty'
            const meta = getBuildingMeta(plot.building_type)
            const plotBuff = villageBuffs.plotsByIndex[plot.plot_index]
            const nextCost = getPlotUpgradeCost(plot.level)
            const perkLabel = isEmpty
              ? null
              : formatBuildingPerk(
                  plot.building_type,
                  plot.level,
                  plotBuff?.isPurring ? 2 : 1,
                )
            const seatedCats = cats.filter(
              (cat) => cat.assigned_plot_index === plot.plot_index,
            )
            return (
              <button
                key={plot.id}
                type="button"
                onClick={() => openPlot(plot.plot_index)}
                className={`group relative flex flex-col justify-between min-w-0 rounded-xl border-2 border-border-ink p-3 text-left transition shadow-[3px_3px_0px_var(--shadow-ink)] hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_var(--shadow-ink)] active:translate-y-0.5 active:shadow-[1px_1px_0px_var(--shadow-ink)] cursor-pointer min-h-36 ${
                  isEmpty ? 'bg-inset' : 'bg-card'
                }`}
                style={!isEmpty ? { backgroundColor: meta.badgeBg } : undefined}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Plot #{plot.plot_index}
                  </span>
                  <span
                    className={`rounded-md border border-border-ink px-1.5 py-0.5 text-[10px] font-bold ${
                      isEmpty
                        ? 'bg-card text-ink-muted'
                        : plot.level >= MAX_PLOT_LEVEL
                          ? 'bg-[#D99B52] text-[#2C241E]'
                          : 'bg-sage text-on-accent'
                    }`}
                  >
                    {isEmpty ? 'Empty' : `Lv ${plot.level}`}
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center py-2 gap-1.5">
                  <BuildingSprite
                    type={isEmpty ? 'empty' : plot.building_type}
                    className="h-14 w-14 transition-transform group-hover:scale-105"
                  />
                  <span className="text-xs font-bold text-ink">
                    {isEmpty ? 'Build Site' : meta.label}
                  </span>
                  {!isEmpty && (
                    <div className="flex flex-col items-center gap-1 w-full">
                      <span className="text-[10px] font-semibold text-ink-secondary text-center leading-tight">
                        {perkLabel}
                      </span>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span
                          className={`rounded border border-border-ink px-1.5 py-0.5 text-[9px] font-bold ${
                            plotBuff?.isStaffed
                              ? 'bg-sage-soft text-sage-ink'
                              : 'bg-card text-ink-muted'
                          }`}
                        >
                          {plotBuff?.isStaffed ? 'Staffed' : 'Unstaffed'}
                        </span>
                        {plotBuff?.isPurring && (
                          <span className="rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[9px] font-bold text-amber-ink">
                            Purring (2×)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 w-full min-h-6">
                  {seatedCats.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                      {seatedCats.map((cat, idx) => {
                        const breed = normalizeCatBreed(cat.breed)
                        const breedMeta = CAT_BREED_META[breed]
                        return (
                          <span
                            key={cat.id}
                            className="inline-flex items-center gap-1 rounded-md border border-border-ink px-1.5 py-0.5 text-[10px] font-bold text-ink max-w-full truncate"
                            style={{ backgroundColor: breedMeta.badgeBg }}
                            title={`${getCatDisplayName(cat)} · ${breedMeta.label}`}
                          >
                            <CatSprite
                              breed={breed}
                              className="h-4 w-4 shrink-0 cat-idle-bob"
                              style={{ animationDelay: `${idx * 0.35}s` }}
                            />
                            <span className="truncate">{getCatDisplayName(cat)}</span>
                          </span>
                        )
                      })}
                    </div>
                  ) : isEmpty ? (
                    <span className="mx-auto inline-flex items-center gap-1 text-[11px] font-semibold text-sage">
                      <Plus className="h-3 w-3" />
                      Build ({buildCost} Fish)
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-ink-muted">
                      {nextCost === null ? 'Max Level' : `Next: ${nextCost} Fish`}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
        )
      ) : (
        <div role="tabpanel" className="space-y-3">
          {rosterError && (
            <div
              role="alert"
              className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
            >
              {rosterError}
            </div>
          )}

          {cats.length === 0 ? (
            <p className="rounded-lg border-2 border-dashed border-border-muted bg-inset p-6 text-center text-xs text-ink-muted">
              You have no cats yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cats.map((cat, idx) => {
                const breed = normalizeCatBreed(cat.breed)
                const breedMeta = CAT_BREED_META[breed]
                const assignedPlot =
                  cat.assigned_plot_index != null
                    ? (sortedPlots.find(
                        (p) => p.plot_index === cat.assigned_plot_index,
                      ) ?? null)
                    : null
                const assignedLabel = assignedPlot
                  ? assignedPlot.level > 0 &&
                    assignedPlot.building_type !== 'empty'
                    ? `Plot #${assignedPlot.plot_index} · ${getBuildingMeta(assignedPlot.building_type).label} (Lv ${assignedPlot.level})`
                    : `Plot #${assignedPlot.plot_index} · Empty Plot`
                  : 'Unassigned'
                const purring = isCatPurring(cat, nowMs)
                const purringLeft = formatPurringRemaining(cat.fed_until, nowMs)
                const isFeeding = busyAction === `feed_cat:${cat.id}`
                const isMoving = busyAction === `move_cat:${cat.id}`
                const isAssignOpen = assigningCatId === cat.id
                const personality = getCatPersonality(cat)
                const affectionTier = getAffectionTier(
                  affectionByCatId?.[cat.id]?.affection ?? 0,
                )
                const catName = getCatDisplayName(cat)

                return (
                  <div
                    key={cat.id}
                    className="flex flex-col gap-3 rounded-xl border-2 border-border-ink bg-inset p-3.5 shadow-[3px_3px_0px_var(--shadow-ink)]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => onPetCat?.(cat)}
                          aria-label={`Pet ${catName}`}
                          title={`Pet ${catName}`}
                          className="relative rounded-lg border-2 border-border-ink p-1.5 hover:brightness-95 active:translate-y-0.5 transition cursor-pointer"
                          style={{ backgroundColor: breedMeta.badgeBg }}
                        >
                          <CatSprite
                            breed={breed}
                            className="h-11 w-11 cat-idle-bob"
                            style={{ animationDelay: `${idx * 0.25}s` }}
                          />
                          <FloatingHearts
                            burstKey={heartBurstByCatId?.[cat.id] ?? 0}
                          />
                        </button>
                        {activeBubble && activeBubble.catId === cat.id && (
                          <CatSpeechBubble
                            key={activeBubble.key}
                            text={activeBubble.text}
                            placement="top-left"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-ink truncate">
                            {catName}
                          </span>
                          <span
                            className="rounded border border-border-ink px-1.5 py-0.5 text-[10px] font-bold text-ink"
                            style={{ backgroundColor: breedMeta.badgeBg }}
                          >
                            {breedMeta.label}
                          </span>
                          {typeof cat.level === 'number' && (
                            <span className="rounded border border-border-ink bg-card px-1.5 py-0.5 text-[10px] font-bold text-ink">
                              Lv {cat.level}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-border-ink bg-sage-soft px-1.5 py-0.5 text-[10px] font-bold text-sage-ink">
                            {personality.personalityTag}
                          </span>
                          <span
                            className="inline-flex items-center gap-0.5 rounded border border-border-ink bg-card px-1.5 py-0.5 text-[10px] font-bold text-terra-text"
                            title={`${affectionTier.label} (${affectionTier.hearts}/${AFFECTION_MAX_HEARTS} hearts)`}
                          >
                            <Heart className="h-2.5 w-2.5 fill-terra text-terra" />
                            {affectionTier.hearts}/{AFFECTION_MAX_HEARTS}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-ink-muted truncate">
                          {assignedLabel}
                        </p>
                        {purring && (
                          <span className="inline-flex items-center rounded border border-border-ink bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold text-amber-ink">
                            Purring (2×){purringLeft ? ` · ${purringLeft}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-dashed border-border-muted">
                      {onPetCat && (
                        <button
                          type="button"
                          onClick={() => onPetCat(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-terra-soft min-h-11 sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold text-terra-ink shadow-[1px_1px_0px_var(--shadow-ink)] hover:brightness-95 active:translate-y-0.5 transition cursor-pointer"
                        >
                          <Heart className="h-3.5 w-3.5 text-terra fill-terra" />
                          Pet
                        </button>
                      )}
                      {onInspectCat && (
                        <button
                          type="button"
                          onClick={() => onInspectCat(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-border-ink bg-card min-h-11 sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold text-ink shadow-[1px_1px_0px_var(--shadow-ink)] hover:bg-hover active:translate-y-0.5 transition cursor-pointer"
                        >
                          <Info className="h-3.5 w-3.5 text-sage" />
                          Profile
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          busyAction !== null || fishBalance < TREAT_FISH_COST
                        }
                        onClick={() => void handleFeedCat(cat)}
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-warm min-h-11 sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold text-ink shadow-[1px_1px_0px_var(--shadow-ink)] hover:bg-amber-soft transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                      >
                        {isFeeding ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
                        )}
                        Give Treat ({TREAT_FISH_COST} Fish)
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          setAssigningCatId(isAssignOpen ? null : cat.id)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink min-h-11 sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold shadow-[1px_1px_0px_var(--shadow-ink)] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none ${
                          isAssignOpen
                            ? 'bg-sage text-on-accent'
                            : 'bg-card text-ink hover:bg-hover'
                        }`}
                      >
                        <MapPin
                          className={`h-3.5 w-3.5 ${isAssignOpen ? 'text-on-accent' : 'text-terra'}`}
                        />
                        Assign / Move Plot
                      </button>
                    </div>

                    {isAssignOpen && (
                      <div className="rounded-lg border-2 border-border-ink bg-card p-2.5 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          Choose a built plot
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {builtPlots.map((plot) => {
                            const isCurrent =
                              cat.assigned_plot_index === plot.plot_index
                            return (
                              <button
                                key={plot.id}
                                type="button"
                                disabled={isCurrent || busyAction !== null}
                                onClick={() =>
                                  void handleMoveCat(cat, plot.plot_index)
                                }
                                className={`inline-flex items-center gap-1 rounded-md border border-border-ink min-h-11 sm:min-h-0 px-2 py-1 text-[10px] font-bold transition ${
                                  isCurrent
                                    ? 'bg-sage-soft text-sage-ink cursor-default'
                                    : 'bg-inset text-ink hover:bg-hover cursor-pointer disabled:opacity-50'
                                }`}
                              >
                                {isMoving && !isCurrent && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Plot #{plot.plot_index} ·{' '}
                                {getBuildingMeta(plot.building_type).label} (Lv{' '}
                                {plot.level})
                                {isCurrent ? ' · Current' : ''}
                              </button>
                            )
                          })}
                        </div>
                        {builtPlots.length <= 1 && (
                          <p className="text-[10px] font-medium text-ink-muted">
                            Build on empty plots in the Village Map tab to move
                            cats there.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {canAdoptMore && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-dashed border-border-ink bg-warm px-4 py-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-ink">
                  Room for another companion ({cats.length}/{MAX_CATS})
                </p>
                <p className="text-[11px] text-ink-muted">
                  Adopt a new cat to staff another building and stack more perks.
                </p>
              </div>
              <button
                type="button"
                onClick={openAdoptModal}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage min-h-11 sm:min-h-0 px-3 py-1.5 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Adopt Cat ({adoptionCost} Fish)
              </button>
            </div>
          )}
        </div>
      )}

      {selectedPlot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="village-plot-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-overlay p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md rounded-xl border-2 border-border-ink bg-card p-5 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Plot #{selectedPlot.plot_index}
                </p>
                <h3
                  id="village-plot-modal-title"
                  className="text-lg font-bold text-ink"
                >
                  {selectedPlot.level === 0 || selectedPlot.building_type === 'empty'
                    ? 'Build on Empty Plot'
                    : getBuildingMeta(selectedPlot.building_type).label}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close plot modal"
                disabled={busyAction !== null}
                onClick={closeModal}
                className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
              >
                {modalError}
              </div>
            )}

            {selectedPlot.level === 0 || selectedPlot.building_type === 'empty' ? (
              <div className="space-y-2.5">
                <p className="text-xs text-ink-muted">
                  Choose a building to construct for{' '}
                  <strong className="text-ink">{buildCost} Fish</strong>. You currently have{' '}
                  <strong className="text-ink">{fishBalance} Fish</strong>.
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {BUILDABLE_TYPES.map((type) => {
                    const meta = BUILDING_META[type]
                    const canAfford = fishBalance >= buildCost
                    const isBuilding = busyAction === `build:${type}`
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={!canAfford || busyAction !== null}
                        onClick={() => void handleBuild(selectedPlot.plot_index, type)}
                        className="flex items-center gap-3 rounded-lg border-2 border-border-ink bg-inset p-2.5 text-left transition shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-hover cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none"
                      >
                        <div
                          className="rounded-lg border border-border-ink p-1"
                          style={{ backgroundColor: meta.badgeBg }}
                        >
                          <BuildingSprite type={type} className="h-10 w-10" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink">{meta.label}</p>
                          <p className="text-[11px] font-semibold text-sage">
                            {meta.perkSummary}
                          </p>
                          <p className="text-[11px] text-ink-muted truncate">
                            {meta.description}
                          </p>
                        </div>
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border-ink bg-sage px-2 py-1 text-xs font-bold text-on-accent">
                          {isBuilding && <Loader2 className="h-3 w-3 animate-spin" />}
                          {buildCost} Fish
                        </span>
                      </button>
                    )
                  })}
                </div>
                {fishBalance < buildCost && (
                  <p className="text-xs font-medium text-terra">
                    Complete a focus session to earn more fish before building.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className="flex items-center gap-4 rounded-xl border-2 border-border-ink p-3.5"
                  style={{
                    backgroundColor: getBuildingMeta(selectedPlot.building_type).badgeBg,
                  }}
                >
                  <BuildingSprite
                    type={selectedPlot.building_type}
                    className="h-16 w-16"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-md border border-border-ink bg-card px-2 py-0.5 text-xs font-bold text-ink">
                        Lv {selectedPlot.level} / {MAX_PLOT_LEVEL}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md border border-border-ink px-2 py-0.5 text-[10px] font-bold ${
                          selectedPlotBuff?.isStaffed
                            ? 'bg-sage-soft text-sage-ink'
                            : 'bg-card text-ink-muted'
                        }`}
                      >
                        {selectedPlotBuff?.isStaffed ? 'Staffed' : 'Unstaffed'}
                      </span>
                      {selectedPlotBuff?.isPurring && (
                        <span className="inline-flex items-center rounded-md border border-border-ink bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-ink">
                          Purring (2×)
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-ink">
                      Perk:{' '}
                      {formatBuildingPerk(
                        selectedPlot.building_type,
                        selectedPlot.level,
                        selectedPlotBuff?.isPurring ? 2 : 1,
                      )}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {selectedPlotBuff?.isStaffed
                        ? getBuildingMeta(selectedPlot.building_type).description
                        : 'Assign a cat below to activate this building perk.'}
                    </p>
                  </div>
                </div>

                {/* Upgrade Action */}
                <div className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">Building Upgrade</span>
                    <span className="font-semibold text-ink-muted">
                      Balance: {fishBalance} Fish
                    </span>
                  </div>
                  {upgradeCost === null ? (
                    <div className="rounded-lg border border-border-ink bg-[#D99B52]/30 px-3 py-2 text-xs font-bold text-ink text-center">
                      Max Level Reached (Lv {MAX_PLOT_LEVEL})
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={fishBalance < upgradeCost || busyAction !== null}
                        onClick={() => void handleUpgrade(selectedPlot)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-border-ink bg-sage min-h-11 px-4 py-2 text-sm font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                      >
                        {busyAction === 'upgrade' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowUpCircle className="h-4 w-4" />
                        )}
                        Upgrade to Lv {selectedPlot.level + 1} ({upgradeCost} Fish)
                      </button>
                      {fishBalance < upgradeCost && (
                        <p className="text-[11px] font-medium text-terra">
                          Need {upgradeCost - fishBalance} more fish to upgrade.
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Cat Assignment Action */}
                {cats.length > 0 && (
                  <div className="rounded-lg border-2 border-border-ink bg-inset p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        Assign Cats to Plot #{selectedPlot.plot_index}
                      </span>
                      <span className="text-[11px] font-semibold text-ink-muted">
                        {cats.length}/{MAX_CATS} cats
                      </span>
                    </div>

                    <div className="space-y-2">
                      {cats.map((cat) => {
                        const breed = normalizeCatBreed(cat.breed)
                        const breedMeta = CAT_BREED_META[breed]
                        const isHere = cat.assigned_plot_index === selectedPlot.plot_index
                        const isMoving = busyAction === `move_cat:${cat.id}`
                        const isFeeding = busyAction === `feed_cat:${cat.id}`
                        const purring = isCatPurring(cat, nowMs)
                        const purringLeft = formatPurringRemaining(cat.fed_until, nowMs)
                        return (
                          <div
                            key={cat.id}
                            className="flex flex-col gap-2 rounded-lg border border-border-ink bg-card px-2.5 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className="rounded-md border border-border-ink p-0.5 shrink-0"
                                  style={{ backgroundColor: breedMeta.badgeBg }}
                                >
                                  <CatSprite breed={breed} className="h-7 w-7" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold text-ink truncate">
                                      {getCatDisplayName(cat)}
                                    </span>
                                    <span
                                      className="rounded border border-border-ink px-1.5 py-0.25 text-[9px] font-bold text-ink"
                                      style={{ backgroundColor: breedMeta.badgeBg }}
                                    >
                                      {breedMeta.label}
                                    </span>
                                    {purring && (
                                      <span className="rounded border border-border-ink bg-amber-soft px-1.5 py-0.25 text-[9px] font-bold text-amber-ink">
                                        Purring (2×){purringLeft ? ` · ${purringLeft}` : ''}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] font-medium text-ink-muted">
                                    {cat.assigned_plot_index
                                      ? `Currently on Plot #${cat.assigned_plot_index}`
                                      : 'Unassigned'}
                                  </p>
                                </div>
                              </div>

                              {isHere ? (
                                <span className="shrink-0 rounded-md border border-border-ink bg-sage-soft px-2 py-1 text-[10px] font-bold text-sage-ink">
                                  On this plot
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void handleMoveCat(cat, selectedPlot.plot_index)
                                  }
                                  className="shrink-0 inline-flex items-center gap-1 rounded-md border-2 border-border-ink bg-inset min-h-11 sm:min-h-0 px-2.5 py-1 text-[11px] font-bold text-ink shadow-[1px_1px_0px_var(--shadow-ink)] hover:bg-hover transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                                >
                                  {isMoving ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <MapPin className="h-3 w-3 text-terra" />
                                  )}
                                  Move Here
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-dashed border-border-divider">
                              {onInspectCat && (
                                <button
                                  type="button"
                                  onClick={() => onInspectCat(cat)}
                                  className="inline-flex items-center gap-1 rounded-md border border-border-ink bg-inset min-h-11 sm:min-h-0 px-2.5 py-1 text-[10px] font-bold text-ink hover:bg-hover transition cursor-pointer"
                                >
                                  <Info className="h-3 w-3 text-sage" />
                                  Profile
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={
                                  busyAction !== null || fishBalance < TREAT_FISH_COST
                                }
                                onClick={() => void handleFeedCat(cat)}
                                className="inline-flex items-center gap-1 rounded-md border border-border-ink bg-warm min-h-11 sm:min-h-0 px-2.5 py-1 text-[10px] font-bold text-ink hover:bg-amber-soft transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isFeeding ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Fish className="h-3 w-3 text-[#5C8D96]" />
                                )}
                                Give Treat ({TREAT_FISH_COST} Fish)
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showAdoptModal && adoptionCost !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adopt-cat-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center bg-overlay p-4"
          onClick={closeAdoptModal}
        >
          <form
            onSubmit={(e) => void handleAdoptSubmit(e)}
            className="w-full max-w-md rounded-xl border-2 border-border-ink bg-card p-5 shadow-[4px_4px_0px_var(--shadow-ink)] space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {cats.length}/{MAX_CATS} Cats in Village
                </p>
                <h3
                  id="adopt-cat-modal-title"
                  className="text-lg font-bold text-ink"
                >
                  Adopt a New Cat
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close adoption modal"
                disabled={adopting}
                onClick={closeAdoptModal}
                className="inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 rounded-lg border-2 border-border-ink bg-inset p-1 text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-border-ink bg-warm px-3 py-2 text-xs">
              <span className="font-bold text-ink inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#D99B52]" />
                Adoption cost: {adoptionCost} Fish
              </span>
              <span className="font-semibold text-ink-muted inline-flex items-center gap-1">
                <Fish className="h-3.5 w-3.5 text-[#5C8D96]" />
                {fishBalance} Fish
              </span>
            </div>

            {adoptError && (
              <div
                role="alert"
                className="rounded-lg border-2 border-terra bg-terra-soft px-3 py-2 text-xs font-medium text-terra-ink"
              >
                {adoptError}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="adopt-cat-name-input"
                  className="text-xs font-bold text-ink"
                >
                  Cat Name
                </label>
                <span className="text-[11px] font-semibold text-ink-muted">
                  {adoptName.trim().length}/24
                </span>
              </div>
              <input
                id="adopt-cat-name-input"
                type="text"
                maxLength={24}
                value={adoptName}
                onChange={(e) => {
                  setAdoptName(e.target.value)
                  if (adoptError) setAdoptError(null)
                }}
                placeholder="e.g. Biscuit, Nori, Yuzu..."
                className="w-full rounded-lg border-2 border-border-ink bg-inset px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:bg-card"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold text-ink">
                Choose a Coat / Breed
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CAT_BREEDS.map((breed) => {
                  const meta = CAT_BREED_META[breed]
                  const isSelected = adoptBreed === breed
                  return (
                    <button
                      key={breed}
                      type="button"
                      disabled={adopting}
                      onClick={() => setAdoptBreed(breed)}
                      className={`flex flex-col items-center gap-1 rounded-lg border-2 border-border-ink p-2.5 text-center transition cursor-pointer disabled:opacity-50 ${
                        isSelected
                          ? 'shadow-[2px_2px_0px_var(--shadow-ink)] ring-2 ring-sage'
                          : 'bg-inset hover:bg-hover'
                      }`}
                      style={isSelected ? { backgroundColor: meta.badgeBg } : undefined}
                    >
                      <CatSprite
                        breed={breed}
                        className={`h-10 w-10 ${isSelected ? 'cat-idle-bob' : ''}`}
                      />
                      <span className="text-[11px] font-bold text-ink leading-tight">
                        {meta.label}
                      </span>
                      <span className="text-[9px] text-ink-muted leading-tight">
                        {meta.tagline}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {fishBalance < adoptionCost && (
              <p className="text-xs font-medium text-terra">
                Need {adoptionCost - fishBalance} more fish to adopt this cat.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-dashed border-border-muted">
              <button
                type="button"
                disabled={adopting}
                onClick={closeAdoptModal}
                className="rounded-lg border-2 border-border-ink bg-inset min-h-11 px-4 py-2 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adopting || fishBalance < adoptionCost}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-border-ink bg-sage min-h-11 px-4 py-2 text-xs font-bold text-on-accent shadow-[2px_2px_0px_var(--shadow-ink)] hover:bg-sage-hover active:translate-y-0.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {adopting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Adopt for {adoptionCost} Fish
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
