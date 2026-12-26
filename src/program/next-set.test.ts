import { lastInSlot, type LoggedSet, pendingSegment, segmentDefaults, setDefaults, soleSet } from './next-set'
import type { PlannedSlot, SessionPlan } from './types'

// Vlerat e propozuara të setit të radhës (V2-E1-07), të përbashkëta për ekranin e seancës dhe
// njoftimin e seancës (V2-E1-08): njëra nuk llogarit peshë më vete nga tjetra.

const bench: PlannedSlot = {
  slotId: 'bench',
  position: 0,
  exerciseId: 'bench-ex',
  sets: 4,
  restSeconds: 90,
  target: { kind: 'reps', min: 9, max: 11, beyond: false },
  technique: { type: 'rest_pause', restSeconds: 15 },
}
const plank: PlannedSlot = { ...bench, slotId: 'plank', exerciseId: 'plank-ex', sets: 3, target: { kind: 'timed', seconds: 60 }, technique: { type: 'none' } }
const java0: PlannedSlot = { ...bench, slotId: 'java0', target: { kind: 'reps', min: 8, max: 10, beyond: false, rir: { min: 2, max: 3 } }, technique: { type: 'none' } }
const plan = { slots: [bench, plank] } as SessionPlan

const logged = (values: Partial<LoggedSet> & Pick<LoggedSet, 'slotId' | 'setNumber'>): LoggedSet => ({
  id: `${values.slotId}-${values.setNumber}`,
  weightKg: 62.5,
  reps: 9,
  seconds: null,
  rir: null,
  technique: 'none',
  segments: [],
  ...values,
})

describe('seti i radhës: vlerat e propozuara', () => {
  it('seti i parë i ushtrimit merr peshën e javës dhe kufirin e poshtëm të intervalit', () => {
    expect(setDefaults(bench, undefined, 62.5)).toEqual({ weightKg: 62.5, reps: 9, seconds: null, rir: null })
  })

  it('pa peshë jave (ushtrimi pa histori) pesha mbetet 0, që përdoruesi ta zgjedhë', () => {
    expect(setDefaults(bench, undefined, null)).toMatchObject({ weightKg: 0, reps: 9 })
  })

  it('setet e tjera mbajnë peshën dhe përsëritjet e setit të mëparshëm të seancës, jo peshën e javës', () => {
    expect(setDefaults(bench, logged({ slotId: 'bench', setNumber: 2, weightKg: 60, reps: 11 }), 62.5)).toMatchObject({ weightKg: 60, reps: 11 })
  })

  it('setet me kohë propozojnë gjithnjë sekondat e recetës, jo ato të mbajtura te seti i mëparshëm (V211)', () => {
    expect(setDefaults(plank, undefined, null)).toEqual({ weightKg: 0, reps: null, seconds: 60, rir: null })
    expect(setDefaults(plank, logged({ slotId: 'plank', setNumber: 1, weightKg: null, reps: null, seconds: 45 }), null)).toMatchObject({ seconds: 60 })
  })

  it('RIR-i vetëm kur receta e kërkon: kufiri i poshtëm, pastaj ai i setit të mëparshëm', () => {
    expect(setDefaults(java0, undefined, 40)).toMatchObject({ rir: 2 })
    expect(setDefaults(java0, logged({ slotId: 'java0', setNumber: 1, rir: 3 }), 40)).toMatchObject({ rir: 3 })
    expect(setDefaults(bench, undefined, 62.5).rir).toBeNull()
  })
})

describe('seti i vetëm i ushtrimit në seancë (V212)', () => {
  const first = logged({ slotId: 'bench', setNumber: 1, exerciseId: 'bench-ex' })

  it('pas setit të parë po, pas të dytit jo: ndreqja bëhet një herë', () => {
    expect(soleSet([], bench)).toBeUndefined()
    expect(soleSet([first], bench)).toBe(first)
    expect(soleSet([first, logged({ slotId: 'bench', setNumber: 2, exerciseId: 'bench-ex' })], bench)).toBeUndefined()
  })

  it('pas "Vetëm sot" në mes të slotit: seti i parë i ushtrimit të ri vlen, edhe pse ka numrin 2', () => {
    const old = logged({ slotId: 'bench', setNumber: 1, exerciseId: 'dips-ex' })
    const second = logged({ slotId: 'bench', setNumber: 2, exerciseId: 'bench-ex' })
    expect(soleSet([old, second], bench)).toBe(second)
  })

  it('i njëjti ushtrim te një slot tjetër e mbyll çështjen: pesha njihet tashmë', () => {
    expect(soleSet([logged({ slotId: 'java0', setNumber: 1, exerciseId: 'bench-ex' })], bench)).toBeUndefined()
    expect(soleSet([logged({ slotId: 'java0', setNumber: 1, exerciseId: 'bench-ex' }), first], bench)).toBeUndefined()
  })
})

describe('segmenti që pret', () => {
  it('seti i fundit me rest-pause pa segment pret segmentin; me segment jo më', () => {
    const last = logged({ slotId: 'bench', setNumber: 4, reps: 9, technique: 'rest_pause' })
    expect(pendingSegment(plan, [last])).toEqual({ set: last, slot: bench })
    expect(pendingSegment(plan, [{ ...last, segments: [{ weightKg: 62.5, reps: 3 }] }])).toBeNull()
  })

  it('vetëm seti i fundit i seancës dhe vetëm seti i fundit i slotit', () => {
    const fourth = logged({ slotId: 'bench', setNumber: 4, technique: 'rest_pause' })
    expect(pendingSegment(plan, [fourth, logged({ slotId: 'plank', setNumber: 1 })])).toBeNull()
    expect(pendingSegment(plan, [logged({ slotId: 'bench', setNumber: 3, technique: 'rest_pause' })])).toBeNull()
    expect(pendingSegment(plan, [])).toBeNull()
  })

  it('segmenti i rest-pause: e njëjta peshë, një e treta e përsëritjeve (të paktën 1)', () => {
    expect(segmentDefaults(logged({ slotId: 'bench', setNumber: 4, reps: 9, technique: 'rest_pause' }), null)).toEqual({ weightKg: 62.5, reps: 3, seconds: null, rir: null })
    expect(segmentDefaults(logged({ slotId: 'bench', setNumber: 4, reps: 1, technique: 'rest_pause' }), null).reps).toBe(1)
  })

  it('segmenti i drop set-it: pesha e uljes kur dihet, përndryshe pesha e setit', () => {
    const drop = logged({ slotId: 'bench', setNumber: 4, weightKg: 70, reps: 6, technique: 'drop_set' })
    expect(segmentDefaults(drop, 50)).toMatchObject({ weightKg: 50, reps: 2 })
    expect(segmentDefaults(drop, null)).toMatchObject({ weightKg: 70 })
  })
})

describe('seti i fundit i slotit pas "Vetëm sot" (V111)', () => {
  it('setet e ushtrimit të vjetër nuk japin peshën e ushtrimit të ri', () => {
    const sets = [logged({ slotId: 'bench', setNumber: 1, exerciseId: 'bench-ex', weightKg: 100 }), logged({ slotId: 'bench', setNumber: 2, exerciseId: 'bench-ex', weightKg: 100 })]
    const swapped = { ...bench, exerciseId: 'db-bench-ex' }
    expect(lastInSlot(sets, swapped)).toBeUndefined()
    expect(setDefaults(swapped, lastInSlot(sets, swapped), null).weightKg).toBe(0)
    expect(lastInSlot(sets, bench)?.setNumber).toBe(2)
  })

  it('setet pa ushtrim (të simuluara) mbeten të slotit', () => {
    expect(lastInSlot([logged({ slotId: 'bench', setNumber: 1 })], bench)?.setNumber).toBe(1)
  })
})
