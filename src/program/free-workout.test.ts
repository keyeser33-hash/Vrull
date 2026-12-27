import type { HistorySet } from './loads'
import { addExercise, freeList, freePlan, freeSlotId, isFreeSlot, moveExercise, NO_BLOCK, removeExercise, repeatList, setCount, storedSlotId } from './free-workout'

// Stërvitja e lirë (V231), pa UI dhe pa bazë: lista e ushtrimeve, plani i saj dhe vendi i ushtrimit.

const done = (exerciseId: string, position: number, setNumber: number, minute = setNumber) => ({
  exerciseId,
  position,
  setNumber,
  loggedAt: `2026-12-27T10:${String(minute).padStart(2, '0')}:00.000Z`,
})

let next = 0
const past = (exerciseId: string, sessionId: string, day: string, setNumber: number, values: Partial<HistorySet> = {}): HistorySet => ({
  id: `h${++next}`,
  exerciseId,
  sessionId,
  run: 1,
  blockPosition: 1,
  blockName: 'Faza 1',
  blockWeeks: 4,
  week: 1,
  setNumber,
  weightKg: 60,
  reps: 10,
  rir: null,
  isWarmup: false,
  loggedAt: `${day}T10:0${setNumber}:00.000Z`,
  ...values,
})

const EXERCISES = {
  bench: { tracking: 'weight_reps', primary: ['pectoralis_major_sternocostal'] },
  plank: { tracking: 'timed', primary: ['rectus_abdominis'] },
  calf: { tracking: 'weight_reps', primary: ['gastrocnemius'] },
} as const

describe('vendi i ushtrimit te stërvitja e lirë', () => {
  it('sloti është i ushtrimit dhe te baza ruhet null', () => {
    const slotId = freeSlotId('bench')
    expect(isFreeSlot(slotId)).toBe(true)
    // Çelësi i setit është "sloti:numri" (session-local.ts, njoftimi): sloti vetë nuk ka dy pika.
    expect(slotId).not.toContain(':')
    expect(storedSlotId(slotId)).toBeNull()
    expect(storedSlotId('5a2f6c7e-0000-4000-8000-000000000001')).toBe('5a2f6c7e-0000-4000-8000-000000000001')
    expect(storedSlotId(null)).toBeNull()
    expect(isFreeSlot(null)).toBe(false)
  })
})

describe('lista e ushtrimeve', () => {
  it('shton me 3 sete në fund, dhe një ushtrim që është aty nuk dyfishohet', () => {
    const list = addExercise(addExercise([], 'bench'), 'calf')
    expect(list).toEqual([
      { exerciseId: 'bench', sets: 3 },
      { exerciseId: 'calf', sets: 3 },
    ])
    expect(addExercise(list, 'bench')).toEqual(list)
  })

  it('lëviz lart e poshtë pa dalë nga lista', () => {
    const list = [
      { exerciseId: 'a', sets: 3 },
      { exerciseId: 'b', sets: 3 },
      { exerciseId: 'c', sets: 3 },
    ]
    expect(moveExercise(list, 'c', -1).map((entry) => entry.exerciseId)).toEqual(['a', 'c', 'b'])
    expect(moveExercise(list, 'a', 1).map((entry) => entry.exerciseId)).toEqual(['b', 'a', 'c'])
    expect(moveExercise(list, 'a', -1)).toEqual(list)
    expect(moveExercise(list, 'c', 1)).toEqual(list)
    expect(moveExercise(list, 'x', 1)).toEqual(list)
  })

  it('numri i seteve mbetet mes atyre të bëra dhe 20', () => {
    const list = [{ exerciseId: 'a', sets: 3 }]
    expect(setCount(list, 'a', 4, 0)[0].sets).toBe(4)
    expect(setCount(list, 'a', 1, 2)[0].sets).toBe(2)
    expect(setCount(list, 'a', 0, 0)[0].sets).toBe(1)
    expect(setCount(list, 'a', 99, 0)[0].sets).toBe(20)
  })

  it('heq ushtrimin', () => {
    expect(removeExercise(addExercise(addExercise([], 'a'), 'b'), 'a')).toEqual([{ exerciseId: 'b', sets: 3 }])
  })
})

describe('lista nga telefoni dhe setet', () => {
  it('pa listë të ruajtur (telefoni i dytë) ushtrimet dalin nga setet, sipas vendit të tyre', () => {
    expect(freeList([], [done('calf', 1, 1, 30), done('bench', 0, 1, 1), done('bench', 0, 2, 5)])).toEqual([
      { exerciseId: 'bench', sets: 3 },
      { exerciseId: 'calf', sets: 3 },
    ])
  })

  it('më shumë se 3 sete të bëra: aq sa janë bërë', () => {
    expect(freeList([], [1, 2, 3, 4, 5].map((n) => done('bench', 0, n)))).toEqual([{ exerciseId: 'bench', sets: 5 }])
  })

  it('radha dhe setet e telefonit mbeten, dhe një ushtrim i bërë te një telefon tjetër shtohet në fund', () => {
    const kept = [
      { exerciseId: 'calf', sets: 5 },
      { exerciseId: 'bench', sets: 1 },
    ]
    expect(freeList(kept, [done('bench', 1, 1), done('bench', 1, 2), done('plank', 0, 1)])).toEqual([
      { exerciseId: 'calf', sets: 5 },
      // Dy sete të bëra: lista nuk fsheh asnjë.
      { exerciseId: 'bench', sets: 2 },
      { exerciseId: 'plank', sets: 3 },
    ])
  })
})

describe('plani i stërvitjes së lirë', () => {
  const list = [
    { exerciseId: 'bench', sets: 3 },
    { exerciseId: 'plank', sets: 2 },
    { exerciseId: 'calf', sets: 3 },
  ]

  it('synimi është seti i parë i herës së fundit, dhe 8–12 pa histori', () => {
    const history = [
      past('bench', 's1', '2026-12-01', 1, { reps: 12 }),
      past('bench', 's2', '2026-12-10', 1, { reps: 9, isWarmup: true, weightKg: 20 }),
      past('bench', 's2', '2026-12-10', 2, { reps: 8 }),
      past('bench', 's2', '2026-12-10', 3, { reps: 6 }),
      past('plank', 's2', '2026-12-10', 1, { weightKg: null, reps: null, seconds: 45 }),
    ]
    const plan = freePlan(list, EXERCISES, history)
    expect(plan.slots.map((slot) => [slot.slotId, slot.position, slot.sets, slot.target])).toEqual([
      [freeSlotId('bench'), 0, 3, { kind: 'reps', min: 8, max: 8, beyond: false }],
      [freeSlotId('plank'), 1, 2, { kind: 'timed', seconds: 45 }],
      [freeSlotId('calf'), 2, 3, { kind: 'reps', min: 8, max: 12, beyond: false }],
    ])
    expect(plan.slots.every((slot) => slot.technique.type === 'none')).toBe(true)
  })

  it('pushimi është 90 s, 60 s për barkun dhe pulpat, si te një ushtrim i ri i programit', () => {
    expect(freePlan(list, EXERCISES, []).slots.map((slot) => slot.restSeconds)).toEqual([90, 60, 60])
    expect(freePlan(list, EXERCISES, []).slots[1].target).toEqual({ kind: 'timed', seconds: 30 })
  })

  it('nuk është e asnjë blloku: asnjë set i programit nuk bëhet "faza e kaluar" e saj', () => {
    const plan = freePlan(list, EXERCISES, [])
    expect(plan.blockPosition).toBe(NO_BLOCK)
    expect(plan.blockPosition).toBeLessThan(-1)
    expect(plan.blockName).toBe('')
    expect(plan.dayNumber).toBe(0)
  })

  it('një ushtrim i fshirë nga lista e ushtrimeve nuk del', () => {
    expect(freePlan([{ exerciseId: 'zhdukur', sets: 3 }], EXERCISES, []).slots).toEqual([])
  })
})

describe('"Përsërite"', () => {
  it('jep ushtrimet dhe setet si atëherë, sipas radhës së bërë', () => {
    const sets = [done('calf', 1, 1, 30), done('bench', 0, 1, 1), done('bench', 0, 2, 5), done('calf', 1, 2, 31), done('calf', 1, 3, 32), done('calf', 1, 4, 33)]
    expect(repeatList(sets)).toEqual([
      { exerciseId: 'bench', sets: 2 },
      { exerciseId: 'calf', sets: 4 },
    ])
  })
})
