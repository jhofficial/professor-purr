import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateVillageBuffs,
  deadlineDateInputToIso,
  formatBuildingPerk,
  formatDeadlineDue,
  getCatAdoptionCost,
  getPlotUpgradeCost,
  normalizeCatBreed,
  sortPlotsByIndex,
  validateCatName,
  validateDeadlineTitle,
} from './village.ts'

test('getPlotUpgradeCost follows the 200 / 500 / 1200 curve and caps at level 3', () => {
  assert.equal(getPlotUpgradeCost(0), 200)
  assert.equal(getPlotUpgradeCost(1), 500)
  assert.equal(getPlotUpgradeCost(2), 1200)
  assert.equal(getPlotUpgradeCost(3), null)
  assert.equal(getPlotUpgradeCost(5), null)
  assert.equal(getPlotUpgradeCost(8), null)
})

test('sortPlotsByIndex orders plots 1..6 without mutating input', () => {
  const input = [
    { id: 'c', plot_index: 3, building_type: 'empty', level: 0 },
    { id: 'a', plot_index: 1, building_type: 'starter_hut', level: 1 },
    { id: 'b', plot_index: 2, building_type: 'library', level: 2 },
  ]
  const sorted = sortPlotsByIndex(input)
  assert.deepEqual(
    sorted.map((p) => p.plot_index),
    [1, 2, 3],
  )
  assert.deepEqual(
    input.map((p) => p.plot_index),
    [3, 1, 2],
  )
})

test('validateDeadlineTitle trims and enforces 1..120 character bounds', () => {
  assert.equal(validateDeadlineTitle('   ').ok, false)
  assert.equal(validateDeadlineTitle('a'.repeat(121)).ok, false)

  const ok = validateDeadlineTitle('  Organic Chem Midterm  ')
  assert.deepEqual(ok, { ok: true, value: 'Organic Chem Midterm' })
})

test('deadlineDateInputToIso and formatDeadlineDue handle valid and overdue dates', () => {
  assert.equal(deadlineDateInputToIso(''), null)
  assert.equal(deadlineDateInputToIso('not-a-date'), null)

  const iso = deadlineDateInputToIso('2026-12-30')
  assert.ok(iso)
  const dueMs = Date.parse(iso)

  const upcoming = formatDeadlineDue(iso, dueMs - 86_400_000)
  assert.equal(upcoming.isOverdue, false)
  assert.match(upcoming.label, /Dec/)

  const overdue = formatDeadlineDue(iso, dueMs + 86_400_000)
  assert.equal(overdue.isOverdue, true)
})

test('getCatAdoptionCost follows production curve and caps at 6 cats', () => {
  assert.equal(getCatAdoptionCost(0), 0)
  assert.equal(getCatAdoptionCost(1), 350)
  assert.equal(getCatAdoptionCost(2), 750)
  assert.equal(getCatAdoptionCost(3), 1400)
  assert.equal(getCatAdoptionCost(4), 2200)
  assert.equal(getCatAdoptionCost(5), 3500)
  assert.equal(getCatAdoptionCost(6), null)
  assert.equal(getCatAdoptionCost(9), null)
})

test('validateCatName trims and enforces 1..24 character bounds', () => {
  assert.equal(validateCatName('').ok, false)
  assert.equal(validateCatName('   ').ok, false)
  assert.equal(validateCatName('a'.repeat(25)).ok, false)

  assert.deepEqual(validateCatName('  Biscuit  '), { ok: true, value: 'Biscuit' })
  assert.equal(validateCatName('a'.repeat(24)).ok, true)
})

test('normalizeCatBreed accepts schema breeds and falls back to cream', () => {
  assert.equal(normalizeCatBreed('tuxedo'), 'tuxedo')
  assert.equal(normalizeCatBreed('calico'), 'calico')
  assert.equal(normalizeCatBreed('ginger'), 'ginger')
  assert.equal(normalizeCatBreed('russian_blue'), 'russian_blue')
  assert.equal(normalizeCatBreed('siamese'), 'siamese')
  assert.equal(normalizeCatBreed('cream'), 'cream')
  assert.equal(normalizeCatBreed('unknown_breed'), 'cream')
  assert.equal(normalizeCatBreed(null), 'cream')
})

test('calculateVillageBuffs: unstaffed plots contribute 0, staffed plots grant exact perks', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z')
  const plots = [
    { id: 'p1', plot_index: 1, building_type: 'starter_hut', level: 2 },
    { id: 'p2', plot_index: 2, building_type: 'library', level: 3 },
    { id: 'p3', plot_index: 3, building_type: 'bakery', level: 1 },
    { id: 'p4', plot_index: 4, building_type: 'garden', level: 2 },
    { id: 'p5', plot_index: 5, building_type: 'observatory', level: 3 },
    { id: 'p6', plot_index: 6, building_type: 'fish_pond', level: 3 },
  ]

  // No cats -> all perks are 0
  const unstaffed = calculateVillageBuffs(plots, [], nowMs)
  assert.equal(unstaffed.xpBonusPct, 0)
  assert.equal(unstaffed.fishBonusPct, 0)
  assert.equal(unstaffed.bossQuestBonusPct, 0)
  assert.equal(unstaffed.fishPondFlatBonus, 0)
  assert.equal(unstaffed.pauseBonusSeconds, 0)
  assert.equal(unstaffed.totalPauseLimitSeconds, 900)
  assert.equal(unstaffed.staffedPlotCount, 0)
  assert.equal(unstaffed.purringPlotCount, 0)

  // Staff all 6 plots without treats
  const cats = plots.map((p) => ({ assigned_plot_index: p.plot_index, fed_until: null }))
  const staffed = calculateVillageBuffs(plots, cats, nowMs)
  assert.equal(staffed.xpBonusPct, 4 + 15)
  assert.equal(staffed.fishBonusPct, 4 + 5)
  assert.equal(staffed.bossQuestBonusPct, 15)
  assert.equal(staffed.fishPondFlatBonus, 50)
  assert.equal(staffed.pauseBonusSeconds, 240)
  assert.equal(staffed.totalPauseLimitSeconds, 1140)
  assert.equal(staffed.staffedPlotCount, 6)
  assert.equal(staffed.purringPlotCount, 0)
})

test('calculateVillageBuffs: multi-cat non-stacking and purring 2x multiplier + expiry', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z')
  const futureIso = '2026-12-28T12:00:01.000Z'
  const exactNowIso = '2026-12-28T12:00:00.000Z'
  const plots = [
    { id: 'p1', plot_index: 1, building_type: 'library', level: 2 },
    { id: 'p2', plot_index: 2, building_type: 'fish_pond', level: 2 },
    { id: 'p3', plot_index: 3, building_type: 'fish_pond', level: 1 },
  ]

  // Two cats on Plot 1 (one purring, one not) counts once at 2x
  // Two purring cats on Plot 2 still counts once at 2x
  // Plot 3 has an expired treat (fed_until === nowMs) -> 1x
  const cats = [
    { assigned_plot_index: 1, fed_until: null },
    { assigned_plot_index: 1, fed_until: futureIso },
    { assigned_plot_index: 2, fed_until: futureIso },
    { assigned_plot_index: 2, fed_until: futureIso },
    { assigned_plot_index: 3, fed_until: exactNowIso },
  ]

  const summary = calculateVillageBuffs(plots, cats, nowMs)
  assert.equal(summary.xpBonusPct, 20) // Lv 2 library (10%) * 2
  assert.equal(summary.fishPondFlatBonus, 30 * 2 + 15) // Plot 2 (60) + Plot 3 (15)
  assert.equal(summary.staffedPlotCount, 3)
  assert.equal(summary.purringPlotCount, 2)
  assert.equal(summary.plotsByIndex[1]?.isPurring, true)
  assert.equal(summary.plotsByIndex[3]?.isPurring, false)
})

test('formatBuildingPerk matches exact 1x and 2x strings', () => {
  assert.equal(formatBuildingPerk('starter_hut', 3, 1), '+6% XP & Fish')
  assert.equal(formatBuildingPerk('starter_hut', 3, 2), '+12% XP & Fish')
  assert.equal(formatBuildingPerk('library', 2, 1), '+10% XP')
  assert.equal(formatBuildingPerk('bakery', 1, 2), '+10% Fish')
  assert.equal(formatBuildingPerk('garden', 3, 1), '+6m pause limit')
  assert.equal(formatBuildingPerk('observatory', 2, 2), '+20% Boss Quest')
  assert.equal(formatBuildingPerk('fish_pond', 1, 1), '+15 Fish (25m+)')
  assert.equal(formatBuildingPerk('fish_pond', 2, 1), '+30 Fish (25m+)')
  assert.equal(formatBuildingPerk('fish_pond', 3, 2), '+100 Fish (25m+)')
})
