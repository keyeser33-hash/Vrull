import { describe, expect, it } from 'vitest'
import { capDumbbell, DEFAULT_GYM, GYM_PLATES, gymKnown, parseGym, stepsWithGym } from './gym'
import { weightFor } from './loads'
import { adjustedWeight } from './start-weight'
import { slotTracking } from './engine'
import { platesPerSide } from './plates'
import { stepsKgFor } from '@/lib/weight-unit'

// Pajisjet e palestrës (V227c, d): leximi, hapat e motorit dhe kufiri i dumbbell-it.

describe('pajisjet e palestrës', () => {
  it('pa zgjedhje: disqet e zakonshme pa 0,5 dhe pa kufi dumbbell-i', () => {
    expect(GYM_PLATES).toEqual([25, 20, 15, 10, 5, 2.5, 1.25, 0.5])
    expect(parseGym(null)).toEqual(DEFAULT_GYM)
    expect(parseGym({ gym: 'x' })).toEqual(DEFAULT_GYM)
    expect(DEFAULT_GYM.plates).not.toContain(0.5)
  })

  it('lexon disqet e njohura, nga më i madhi, dhe dumbbell-in më të rëndë', () => {
    expect(parseGym({ gym: { plates: [2.5, 20, 7, 20], maxDumbbellKg: 30 } })).toEqual({ plates: [20, 2.5], maxDumbbellKg: 30 })
    expect(parseGym({ gym: { plates: [], maxDumbbellKg: -4 } })).toEqual(DEFAULT_GYM)
  })

  it('shufra dhe EZ marrin dyfishin e diskut më të vogël si hap, vetëm kur disqet u zgjodhën', () => {
    const steps = { barbell: 2.5, ez_bar: 2.5, dumbbell: 2.5, cable: 10 }
    expect(stepsWithGym({ weight_steps: steps, reminders: {} })).toEqual(steps)
    expect(stepsWithGym({ weight_steps: steps, reminders: { gym: { plates: [25, 20, 2.5] } } })).toEqual({ ...steps, barbell: 5, ez_bar: 5 })
    expect(stepsWithGym({ weight_steps: steps, reminders: { gym: { plates: [20, 1.25, 0.5] } } })).toMatchObject({ barbell: 1, ez_bar: 1 })
    expect(stepsWithGym({ reminders: { gym: { maxDumbbellKg: 30 } } })).toEqual({})
    expect(stepsWithGym(undefined)).toEqual({})
  })

  it('dumbbell-i nuk del kurrë mbi më të rëndin; pajisjet e tjera nuk preken', () => {
    expect(capDumbbell(34, 'dumbbell', 32)).toBe(32)
    expect(capDumbbell(32, 'dumbbell', 32)).toBe(32)
    expect(capDumbbell(34, 'barbell', 32)).toBe(34)
    expect(capDumbbell(34, 'dumbbell', null)).toBe(34)
  })
})

describe('disqet që ka palestra', () => {
  it('më pak disqe: kombinimi që ekziston, edhe kur zgjedhja e pangopur nuk e gjen', () => {
    expect(platesPerSide(80, 20, [20, 15])).toEqual({ barKg: 20, perSideKg: 30, plates: [15, 15] })
    expect(platesPerSide(70, 20, [20, 15, 10])).toMatchObject({ plates: [15, 10] })
  })
  it('asnjë kombinim: asgjë', () => {
    expect(platesPerSide(25, 20, [5, 10])).toBeNull()
  })
  it('disku 0,5 kg', () => {
    expect(platesPerSide(21, 20, [1.25, 0.5])).toEqual({ barKg: 20, perSideKg: 0.5, plates: [0.5] })
  })
})

describe('propozimi brenda pajisjeve (V227d)', () => {
  const now = new Date('2026-12-21T10:00:00Z')
  const history = [
    { id: 'a', exerciseId: 'press', sessionId: 's', run: 1, blockPosition: 1, blockName: 'Faza 1', blockWeeks: 4, week: 1, setNumber: 1, weightKg: 34, reps: 10, rir: 0, isWarmup: false, loggedAt: '2026-12-14T10:00:00Z' },
  ]
  const base = { exerciseId: 'press', target: { kind: 'reps' as const, min: 6, max: 8, beyond: false }, exercise: { equipment: 'dumbbell' as const, tracking: 'weight_reps' as const }, history, now }

  it('mbetet te dumbbell-i më i rëndë dhe e thotë', () => {
    expect(weightFor(base).weightKg).toBeGreaterThan(30)
    expect(weightFor({ ...base, maxDumbbellKg: 30 })).toEqual({ weightKg: 30, basis: { kind: 'gym_max', maxKg: 30 } })
    expect(weightFor({ ...base, maxDumbbellKg: 60 }).basis?.kind).not.toBe('gym_max')
  })

  it('shufra me disqe 2,5 kg propozon vetëm hapa 5 kg', () => {
    const barbell = { ...base, exercise: { equipment: 'barbell' as const, tracking: 'weight_reps' as const }, steps: stepsWithGym({ reminders: { gym: { plates: [20, 2.5] } } }) }
    expect(weightFor(barbell).weightKg! % 5).toBe(0)
  })

  it('pesha e ndrequr e setit të dytë nuk kalon më të rëndin', () => {
    const last = { id: 'x', slotId: 's', setNumber: 1, weightKg: 30, reps: 20, seconds: null, rir: 0, technique: 'none' as const, segments: [] }
    const at = { last, target: base.target, exercise: base.exercise, stepKg: 2, fresh: true }
    expect(adjustedWeight(at)!.weightKg).toBeGreaterThan(32)
    expect(adjustedWeight({ ...at, maxDumbbellKg: 32 })).toEqual({ weightKg: 32, was: 'light' })
    expect(adjustedWeight({ ...at, maxDumbbellKg: 30 })).toBeNull()
  })
})

describe('propozimi i shufrës me disqet e palestrës (pa 1,25)', () => {
  const now = new Date('2026-12-21T10:00:00Z')
  const plates = [25, 20, 15, 10, 5, 2.5]
  const steps = stepsWithGym({ reminders: { gym: { plates } } })
  const set = (weightKg: number, reps: number, week = 1) => ({
    id: 'a', exerciseId: 'press', sessionId: 's', run: 1, blockPosition: 1, blockName: 'Faza 1', blockWeeks: 4, week, setNumber: 1, weightKg, reps, rir: 2, isWarmup: false, loggedAt: '2026-12-14T10:00:00Z',
  })
  const reps = { kind: 'reps' as const, min: 6, max: 8, beyond: false }
  const base = { exerciseId: 'press', target: reps, exercise: { equipment: 'barbell' as const, tracking: 'weight_reps' as const }, now, steps, plates, barKg: 20, gymKnown: true }
  const rule = { incrementKg: 2.5, minRir: 1 }
  const loadable = (kg: number | null, bar = 20, with_ = plates) => platesPerSide(kg!, bar, with_) !== null

  it('pesha e mbajtur, e fituar, e fundit dhe ajo e rregullit bëhen me disqet', () => {
    const held = weightFor({ ...base, history: [set(62.5, 8)] })
    const missed = weightFor({ ...base, history: [set(62.5, 5)], progression: { rule, topReps: 8 } })
    const earned = weightFor({ ...base, history: [set(62.5, 8)], progression: { rule, topReps: 8 } })
    const last = weightFor({ ...base, history: [set(62.5, 30)] })
    for (const proposal of [held, missed, earned, last]) expect(loadable(proposal.weightKg)).toBe(true)
    expect(missed).toEqual({ weightKg: 60, basis: { kind: 'gym_step', fromKg: 62.5, weightKg: 60 } })
    expect(last).toEqual({ weightKg: 60, basis: { kind: 'gym_step', fromKg: 62.5, weightKg: 60 } })
    expect(earned).toMatchObject({ weightKg: 65, basis: { kind: 'progression', earned: true, incrementKg: 2.5 } })
  })

  it('me shufrën e ushtrimit: 15 kg dhe vetëm disqe 5 kg e lart', () => {
    const coarse = [20, 10, 5]
    const proposal = weightFor({ ...base, plates: coarse, barKg: 15, steps: stepsWithGym({ reminders: { gym: { plates: coarse } } }), history: [set(62.5, 30)] })
    expect(proposal.weightKg).toBe(55)
    expect(loadable(proposal.weightKg, 15, coarse)).toBe(true)
  })

  it('pa pajisje të thëna, pesha e bërë mbetet: 17,5 kg dumbbell dhe 61 kg shufër', () => {
    const unset = { ...base, gymKnown: false, plates: undefined, steps: {} }
    const dumbbell = { ...unset, exercise: { equipment: 'dumbbell' as const, tracking: 'weight_reps' as const } }
    expect(weightFor({ ...dumbbell, history: [set(17.5, 30)] }).weightKg).toBe(17.5)
    expect(weightFor({ ...unset, history: [set(61, 30)] }).weightKg).toBe(61)
    expect([gymKnown({}), gymKnown(null), gymKnown({ gym: {} }), gymKnown({ gym: { plates: [20] } })]).toEqual([false, false, false, true])
  })

  it('nën shufrën pesha nuk ngrihet te shufra', () => {
    expect(weightFor({ ...base, history: [set(17.5, 30)] }).weightKg).toBe(15)
  })

  it('dumbbell-i bie te rrjeta e hapit, edhe pas rregullit të progresit', () => {
    const dumbbell = { ...base, exercise: { equipment: 'dumbbell' as const, tracking: 'weight_reps' as const }, steps: { dumbbell: 2.5 } }
    expect(weightFor({ ...dumbbell, history: [set(16, 5)], progression: { rule, topReps: 8 } }).weightKg).toBe(15)
    expect(weightFor({ ...dumbbell, history: [set(16, 10)], progression: { rule, topReps: 8 } })).toMatchObject({ weightKg: 17.5, basis: { incrementKg: 1.5 } })
  })

  it('me lb, pesha e ruajtur me rrumbullakim nuk humbet një hap', () => {
    const lb = { ...base, plates: undefined, barKg: undefined, steps: stepsKgFor('lb') }
    expect(weightFor({ ...lb, history: [set(61.23, 30)] }).weightKg).toBe(61.23)
  })
})

it('një recetë "Kohë" te një ushtrim me përsëritje regjistrohet me sekonda (V228e)', () => {
  expect(slotTracking('weight_reps', { kind: 'timed', seconds: 30 })).toBe('timed')
  expect(slotTracking('weight_reps', { kind: 'reps', min: 8, max: 12, beyond: false })).toBe('weight_reps')
})
