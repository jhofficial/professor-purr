import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CAT_PERSONALITIES_BY_BREED,
  DEFAULT_CAT_PERSONALITY,
  getCatPersonality,
} from '../data/catPersonalities.ts'
import {
  MAX_DAILY_AFFECTION_PETS,
  applyPetToAffection,
  getAffectionTier,
  isMissingSchemaError,
  mergeAffectionMaps,
  mergeAffectionRecords,
  pickDialogueLine,
} from './catAffection.ts'

test('getCatPersonality resolves Mochi by name (case-insensitive), all 6 breeds, and fallback', () => {
  const mochi = getCatPersonality({ id: 'u-1', name: '  MoChI ', breed: 'tuxedo' })
  assert.equal(mochi.personalityTag, 'Cozy Strategist')
  assert.ok(mochi.dialogue.onPet.length >= 3)

  for (const breed of [
    'cream',
    'tuxedo',
    'calico',
    'ginger',
    'russian_blue',
    'siamese',
  ] as const) {
    const resolved = getCatPersonality({ id: `id-${breed}`, name: 'Biscuit', breed })
    assert.equal(resolved, CAT_PERSONALITIES_BY_BREED[breed])
  }

  assert.equal(getCatPersonality({ id: 'x', name: 'Mystery', breed: 'unknown' }), DEFAULT_CAT_PERSONALITY)
  assert.equal(getCatPersonality(null), DEFAULT_CAT_PERSONALITY)
})

test('pickDialogueLine avoids repeating previous line and handles short arrays safely', () => {
  const lines = ['Alpha', 'Beta', 'Gamma']
  assert.equal(pickDialogueLine(lines, 'Alpha', () => 0), 'Beta')
  assert.equal(pickDialogueLine(lines, 'Beta', () => 0), 'Alpha')
  assert.equal(pickDialogueLine(lines, 'Gamma', () => 0.99), 'Beta')
  assert.equal(pickDialogueLine(['Solo'], 'Solo', () => 0), 'Solo')
  assert.equal(pickDialogueLine([], null, () => 0), 'Purr...')
})

test('applyPetToAffection enforces daily cap and resets on next UTC day', () => {
  const day1Start = Date.parse('2026-12-30T10:00:00.000Z')
  let record = undefined

  for (let i = 1; i <= MAX_DAILY_AFFECTION_PETS; i += 1) {
    const result = applyPetToAffection(record, day1Start + i * 1000)
    assert.equal(result.gainedPoint, true)
    assert.equal(result.nextRecord.affection, i)
    assert.equal(result.dailyUsed, i)
    assert.equal(result.remainingToday, MAX_DAILY_AFFECTION_PETS - i)
    record = result.nextRecord
  }

  // 6th pet same day: timestamp updates, affection stays capped
  const capped = applyPetToAffection(record, day1Start + 60_000)
  assert.equal(capped.gainedPoint, false)
  assert.equal(capped.nextRecord.affection, MAX_DAILY_AFFECTION_PETS)
  assert.equal(capped.dailyUsed, MAX_DAILY_AFFECTION_PETS)
  assert.equal(capped.remainingToday, 0)
  assert.equal(capped.nextRecord.lastPettedAt, new Date(day1Start + 60_000).toISOString())

  // Next UTC day resets daily counter and allows gaining affection again
  const day2 = Date.parse('2026-12-31T00:00:05.000Z')
  const nextDay = applyPetToAffection(capped.nextRecord, day2)
  assert.equal(nextDay.gainedPoint, true)
  assert.equal(nextDay.nextRecord.affection, MAX_DAILY_AFFECTION_PETS + 1)
  assert.equal(nextDay.dailyUsed, 1)
  assert.equal(nextDay.nextRecord.dailyPetsDate, '2026-12-31')
})

test('getAffectionTier maps boundary affection scores accurately', () => {
  assert.equal(getAffectionTier(0).hearts, 0)
  assert.equal(getAffectionTier(2).hearts, 0)
  assert.equal(getAffectionTier(3).hearts, 1)
  assert.equal(getAffectionTier(10).hearts, 2)
  assert.equal(getAffectionTier(20).hearts, 3)
  assert.equal(getAffectionTier(35).hearts, 4)
  assert.equal(getAffectionTier(55).hearts, 5)
  assert.equal(getAffectionTier(55).nextThreshold, null)
  assert.equal(getAffectionTier(999).hearts, 5)
})

test('mergeAffectionRecords and mergeAffectionMaps keep highest affection and latest date', () => {
  const merged = mergeAffectionRecords(
    {
      affection: 7,
      lastPettedAt: '2026-12-30T12:00:00.000Z',
      dailyPetsCount: 4,
      dailyPetsDate: '2026-12-30',
    },
    {
      affection: 5,
      lastPettedAt: '2026-12-30T11:00:00.000Z',
      dailyPetsCount: 5,
      dailyPetsDate: '2026-12-30',
    },
  )
  assert.equal(merged.affection, 7)
  assert.equal(merged.dailyPetsCount, 5)
  assert.equal(merged.lastPettedAt, '2026-12-30T12:00:00.000Z')

  const mergedMap = mergeAffectionMaps(
    { a: { affection: 2, lastPettedAt: null, dailyPetsCount: 2, dailyPetsDate: '2026-12-30' } },
    {
      a: { affection: 4, lastPettedAt: '2026-12-30T08:00:00.000Z', dailyPetsCount: 1, dailyPetsDate: '2026-12-30' },
      b: { affection: 1, lastPettedAt: null, dailyPetsCount: 1, dailyPetsDate: '2026-12-30' },
    },
  )
  assert.equal(mergedMap.a.affection, 4)
  assert.equal(mergedMap.a.dailyPetsCount, 2)
  assert.equal(mergedMap.b.affection, 1)
})

test('isMissingSchemaError detects missing column/function errors and ignores others', () => {
  assert.equal(isMissingSchemaError({ code: '42703', message: 'column does not exist' }), true)
  assert.equal(isMissingSchemaError({ code: 'PGRST202', message: 'Could not find the function' }), true)
  assert.equal(isMissingSchemaError({ code: 'PGRST204', message: 'schema cache' }), true)
  assert.equal(isMissingSchemaError({ code: '42501', message: 'permission denied' }), false)
  assert.equal(isMissingSchemaError(new Error('network timeout')), false)
  assert.equal(isMissingSchemaError(null), false)
})
