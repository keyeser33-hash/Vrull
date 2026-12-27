import { describe, expect, it } from 'vitest'
import { freeSlotId } from './free-workout'
import { extraSlots, NO_EXTRA, placeOf, planSetCounts, setSlotId, slotTotal, techniqueSet, withExtraWork } from './extra-work'
import type { PlannedSlot } from './types'

const slot = (slotId: string, exerciseId: string, position: number, sets = 3, more: Partial<PlannedSlot> = {}): PlannedSlot => ({
  slotId,
  position,
  exerciseId,
  sets,
  restSeconds: 90,
  target: { kind: 'reps', min: 8, max: 10, beyond: false },
  technique: { type: 'none' },
  ...more,
})

let clock = 0
const set = (id: string, slotId: string | null, exerciseId: string, setNumber: number) => ({ id, slotId, exerciseId, setNumber, loggedAt: new Date(Date.UTC(2026, 11, 27, 10, clock++)).toISOString() })

/** Slotet e ushtrimeve të shtuara, si i jep `freePlan` te baza. */
const added = (list: readonly { exerciseId: string; sets: number }[]) => list.map((entry, index) => slot(freeSlotId(entry.exerciseId), entry.exerciseId, index, entry.sets))

const plan = [slot('s1', 'bench', 0), slot('s2', 'row', 1)]
const base = { slots: plan, planned: plan, swaps: {}, dropped: [], places: new Map<string, number>(), kept: NO_EXTRA, added }

describe('withExtraWork', () => {
  it('leaves the plan alone without extra work', () => {
    const sets = [set('a', 's1', 'bench', 1)]
    const today = withExtraWork({ ...base, sets })
    expect(today.slots).toBe(plan)
    expect(today.sets).toEqual(sets)
  })

  it('adds an open row to an exercise and keeps the number of plan sets', () => {
    const sets = [1, 2, 3].map((n) => set(`a${n}`, 's1', 'bench', n))
    const today = withExtraWork({ ...base, sets, kept: { exercises: [], sets: { s1: 4 } } })
    expect(today.slots[0]).toMatchObject({ sets: 4, planSets: 3 })
    expect(today.slots[1]).toBe(plan[1])
  })

  it('shows a set without a slot as the next row of its exercise, also on a second phone', () => {
    const sets = [...[1, 2, 3].map((n) => set(`a${n}`, 's1', 'bench', n)), set('x', null, 'bench', 4)]
    const today = withExtraWork({ ...base, sets })
    expect(today.slots[0]).toMatchObject({ sets: 4, planSets: 3 })
    expect(today.sets.at(-1)).toMatchObject({ id: 'x', slotId: 's1', setNumber: 4 })
  })

  it('gives a set without a slot the first free number, whatever number it was stored with', () => {
    const sets = [set('x', null, 'bench', 1), set('a1', 's1', 'bench', 1), set('a2', 's1', 'bench', 2)]
    const today = withExtraWork({ ...base, sets })
    expect(today.sets.map((entry) => [entry.id, entry.setNumber])).toEqual([['x', 3], ['a1', 1], ['a2', 2]])
    expect(today.slots[0].sets).toBe(3)
  })

  it('appends an added exercise after the plan, with its own rows', () => {
    const today = withExtraWork({ ...base, sets: [], kept: { exercises: [{ exerciseId: 'curl', sets: 3 }], sets: {} } })
    expect(today.slots.map((entry) => [entry.slotId, entry.sets, entry.position])).toEqual([
      ['s1', 3, 0],
      ['s2', 3, 1],
      ['free-curl', 3, 2],
    ])
  })

  it('shows an exercise known only from its sets with exactly those', () => {
    const sets = [set('c1', null, 'curl', 1), set('c2', null, 'curl', 2)]
    const today = withExtraWork({ ...base, sets })
    expect(today.slots.at(-1)).toMatchObject({ slotId: 'free-curl', sets: 2 })
    expect(today.sets.every((entry) => entry.slotId === 'free-curl')).toBe(true)
  })

  it('keeps an added exercise after a dropped one that has the highest place', () => {
    const today = withExtraWork({ ...base, slots: [plan[0]], dropped: ['s2'], sets: [], kept: { exercises: [{ exerciseId: 'curl', sets: 3 }], sets: {} } })
    expect(today.slots.at(-1)?.position).toBe(2)
  })

  it('does not add an exercise that today\'s plan already has', () => {
    const today = withExtraWork({ ...base, sets: [], kept: { exercises: [{ exerciseId: 'bench', sets: 3 }], sets: {} } })
    expect(today.slots).toHaveLength(2)
  })

  it('finds the right place of an exercise that the day has twice', () => {
    const twice = [slot('s1', 'bench', 0), slot('s2', 'row', 1), slot('s3', 'bench', 2)]
    const sets = [set('x', null, 'bench', 4), set('y', null, 'bench', 4)]
    const today = withExtraWork({ ...base, slots: twice, planned: twice, sets, places: new Map([['x', 0]]) })
    expect(today.sets.map((entry) => entry.slotId)).toEqual(['s1', 's3'])
  })

  it('keeps an extra set with its place after the exercise is swapped', () => {
    const swapped = [{ ...plan[0], exerciseId: 'press' }, plan[1]]
    const sets = [...[1, 2, 3].map((n) => set(`a${n}`, 's1', 'bench', n)), set('x', null, 'bench', 4)]
    const today = withExtraWork({ ...base, slots: swapped, swaps: { s1: 'bench' }, sets, places: new Map([['x', 0]]), kept: { exercises: [], sets: { s1: 5 } } })
    expect(today.slots).toHaveLength(2)
    expect(today.slots[0]).toMatchObject({ exerciseId: 'press', sets: 5, planSets: 3 })
    expect(today.sets.at(-1)?.slotId).toBe('s1')
  })

  it('gives the swapped-out exercise its own row when it was added back (V270a)', () => {
    const swapped = [{ ...plan[0], exerciseId: 'press' }, plan[1]]
    const sets = [set('x', null, 'bench', 1)]
    const today = withExtraWork({ ...base, slots: swapped, swaps: { s1: 'bench' }, sets, places: new Map([['x', 2]]) })
    expect(today.slots.map((entry) => entry.slotId)).toEqual(['s1', 's2', 'free-bench'])
    expect(today.sets[0].slotId).toBe('free-bench')
  })

  it('closes a dropped exercise at the sets it has', () => {
    const closed = [{ ...plan[0], sets: 2 }, plan[1]]
    const sets = [set('a1', 's1', 'bench', 1), set('a2', 's1', 'bench', 2)]
    const today = withExtraWork({ ...base, slots: closed, dropped: ['s1'], sets, kept: { exercises: [], sets: { s1: 4 } } })
    expect(today.slots[0].sets).toBe(2)
  })

  it('counts sets logged with the slot past the plan as extra', () => {
    const sets = [1, 2, 3, 4].map((n) => set(`a${n}`, 's1', 'bench', n))
    expect(withExtraWork({ ...base, sets }).slots[0]).toMatchObject({ sets: 4, planSets: 3 })
  })
})

describe('setSlotId', () => {
  it('stores the sets of the plan with the slot and the others without', () => {
    const at = slot('s1', 'bench', 0, 4, { planSets: 3 })
    expect(setSlotId(at, 3)).toBe('s1')
    expect(setSlotId(at, 4)).toBeNull()
    expect(setSlotId(slot('s1', 'bench', 0), 4)).toBe('s1')
    expect(setSlotId(slot('free-curl', 'curl', 2), 1)).toBeNull()
    expect(setSlotId({ slotId: null }, 1)).toBeNull()
  })
})

describe('placeOf', () => {
  it('finds the exercise of the plan for a set that the notification saves without a slot', () => {
    const twice = [slot('s1', 'bench', 0), slot('s2', 'row', 1), slot('s3', 'bench', 2)]
    expect(placeOf(twice, { slotId: 's2' })?.slotId).toBe('s2')
    expect(placeOf(twice, { slotId: 'free-bench', position: 0 })?.slotId).toBe('s1')
    expect(placeOf(twice, { slotId: 'free-bench' })?.slotId).toBe('s3')
    expect(placeOf(twice, { slotId: 'gone' })).toBeUndefined()
  })
})

describe('the technique of the last set', () => {
  it('stays on the last set of the plan', () => {
    expect(techniqueSet(slot('s1', 'bench', 0, 3))).toBe(3)
    expect(techniqueSet(slot('s1', 'bench', 0, 5, { planSets: 3 }))).toBe(3)
  })
})

describe('planSetCounts', () => {
  const curl = slot(freeSlotId('curl'), 'curl', 2)

  it('leaves the extra sets out of the plan sets', () => {
    const slots = [slot('s1', 'bench', 0, 4, { planSets: 3 }), plan[1], curl]
    expect(planSetCounts(slots.map((entry, index) => ({ slot: entry, done: [4, 1, 2][index] })))).toEqual({ done: 4, total: 6, extra: 3 })
  })

  it('counts everything in a free workout', () => {
    expect(planSetCounts([{ slot: curl, done: 2 }])).toEqual({ done: 2, total: 3, extra: 0 })
  })

  it('knows which exercises were added today', () => {
    expect(extraSlots([plan[0], curl]).map((entry) => entry.slotId)).toEqual(['free-curl'])
    expect(extraSlots([curl])).toEqual([])
  })
})

describe('slotTotal', () => {
  it('adds one row after the sets there are, and removes only an empty one', () => {
    expect(slotTotal(slot('s1', 'bench', 0, 3), 3, 1)).toBe(4)
    expect(slotTotal(slot('s1', 'bench', 0, 5, { planSets: 3 }), 4, -1)).toBe(4)
    expect(slotTotal(slot('s1', 'bench', 0, 4, { planSets: 3 }), 4, -1)).toBe(4)
    expect(slotTotal(slot('s1', 'bench', 0, 3), 1, -1)).toBe(3)
    expect(slotTotal(slot('s1', 'bench', 0, 20), 20, 1)).toBe(20)
  })
})
