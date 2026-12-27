import { basePlan, planSession } from './engine'
import { type LightWeek, lightRefusal, lightReason, lightSessionKey, lightSets, lightSlot, lightWeekKey, parseLightSessions, parseLightWeeks, remainingDays, storedWeekKeys } from './light-week'
import type { PlannedSlot, Pointer, Program, Target } from './types'

// Java e lehtë (V234): setet, RIR-i dhe rregullat se kur propozohet. Peshat 90%: `data/light-week.test.ts`.

const week: LightWeek = { programId: 'p', run: 1, blockId: 'f1', week: 3, on: '2026-12-27', days: ['d1', 'd2'] }

const program: Program = {
  id: 'p',
  blocks: [
    { id: 'j0', position: 0, name: 'Java 0', weeks: 1 },
    { id: 'f1', position: 1, name: 'Faza 1', weeks: 4 },
    { id: 'f2', position: 2, name: 'Faza 2', weeks: 4 },
  ],
  days: [
    { id: 'd1', position: 0, name: 'A' },
    { id: 'd2', position: 1, name: 'B' },
  ],
  slots: [
    { id: 's1', dayId: 'd1', position: 0, exerciseId: 'bench', sets: 4, restSeconds: 120 },
    { id: 's2', dayId: 'd2', position: 0, exerciseId: 'squat', sets: 3, restSeconds: 120 },
  ],
  overrides: [{ slotId: 's1', blockId: null, week: null, prescription: { type: 'rep_ladder', ladder: [{ min: 6, max: 8, beyond: true }] }, technique: { type: 'rest_pause' } }],
  exercises: { bench: { equipment: 'barbell', tracking: 'weight_reps' }, squat: { equipment: 'barbell', tracking: 'weight_reps' } } as unknown as Program['exercises'],
}
const at = (patch: Partial<Pointer> = {}): Pointer => ({ run: 1, blockId: 'f1', week: 3, dayId: 'd1', completed: false, ...patch })

describe('ruajtja', () => {
  it('një çelës për çdo javë; ajo pa asnjë ditë ose e prishur nuk lexohet', () => {
    expect(parseLightWeeks({ [lightWeekKey(week)]: week, programme_start: { programId: 'p' } })).toEqual([week])
    expect(parseLightWeeks({ [lightWeekKey(week)]: { ...week, days: [] } })).toEqual([])
    expect(parseLightWeeks({ [lightWeekKey(week)]: { ...week, week: '3' } })).toEqual([])
    expect(parseLightWeeks({ [lightWeekKey(week)]: { on: week.on, days: week.days } })).toEqual([])
    expect(parseLightWeeks({ [lightWeekKey(week)]: null })).toEqual([])
    expect(parseLightWeeks(undefined)).toEqual([])
  })

  it('id-të vijnë nga vlera, jo nga çelësi: pas një rikthimi çelësi mban ende të vjetrat', () => {
    const reminders = { 'light_weeks:old|1|old|3': week, [lightWeekKey({ ...week, week: 4 })]: { ...week, week: 4 }, 'light_sessions:old': 'new' }
    expect(parseLightWeeks(reminders)[0]).toEqual(week)
    expect(storedWeekKeys(reminders, week)).toEqual(['light_weeks:old|1|old|3'])
    expect(parseLightSessions(reminders)).toEqual(new Map([['new', 'light_sessions:old']]))
    expect(parseLightSessions({ [lightSessionKey('s')]: true })).toEqual(new Map())
    expect(parseLightSessions(null)).toEqual(new Map())
  })
})

describe('plani i javës së lehtë', () => {
  it('rreth një të tretën më pak sete, të paktën dy; një ushtrim me më pak nuk shtohet', () => {
    expect([1, 2, 3, 4, 5, 6, 8].map(lightSets)).toEqual([1, 2, 2, 3, 3, 4, 5])
  })

  it('RIR 3, pa dështim dhe pa teknikë; koha mbetet', () => {
    const slot = (target: Target): PlannedSlot => ({ slotId: 's', position: 0, exerciseId: 'e', sets: 3, restSeconds: 60, target, technique: { type: 'rest_pause' } })
    expect(lightSlot(slot({ kind: 'reps', min: 6, max: 8, beyond: true }))).toMatchObject({ sets: 2, technique: { type: 'none' }, target: { kind: 'reps', min: 6, max: 8, beyond: false, rir: { min: 3, max: 3 } } })
    expect(lightSlot(slot({ kind: 'reps', min: 5, max: 5, beyond: false, rpe: 9 })).target).toEqual({ kind: 'reps', min: 5, max: 5, beyond: false, rir: { min: 3, max: 3 } })
    // Një recetë edhe më larg dështimit nuk bëhet më e rëndë.
    expect(lightSlot(slot({ kind: 'reps', min: 12, max: 15, beyond: false, rir: { min: 4, max: 5 } })).target).toMatchObject({ rir: { min: 4, max: 5 } })
    expect(lightSlot(slot({ kind: 'percent_1rm', percent: 80, reps: 5, amrap: true })).target).toEqual({ kind: 'percent_1rm', percent: 72, reps: 5, amrap: false })
    expect(lightSlot(slot({ kind: 'timed', seconds: 40 })).target).toEqual({ kind: 'timed', seconds: 40 })
  })

  it('motori e jep vetëm për ditët e zgjedhura të asaj jave dhe xhiroje; plani bazë nuk ndryshon', () => {
    const light = { ...program, light: [{ ...week, days: ['d1'] }] }
    expect(planSession(light, at())).toMatchObject({ light: true, slots: [{ sets: 3, technique: { type: 'none' }, target: { rir: { min: 3, max: 3 } } }] })
    expect(basePlan(light, at())).toEqual(planSession(program, at()))
    for (const other of [at({ dayId: 'd2' }), at({ week: 4 }), at({ run: 2 }), at({ blockId: 'f2' })]) expect(planSession(light, other)).toEqual(planSession(program, other))
  })
})

describe('kur lejohet', () => {
  const refusal = (place: { blockId: string; week: number }, last: string | null = null) => lightRefusal(program, place, { last, today: '2026-12-27' })

  it('jo te Java 0, jo te java e parë e një faze', () => {
    expect(refusal({ blockId: 'j0', week: 1 })).toBe('technique')
    expect(refusal({ blockId: 'f1', week: 1 })).toBe('phase_start')
    expect(refusal({ blockId: 'f1', week: 2 })).toBeNull()
  })

  it('jo brenda katër javëve nga e fundit', () => {
    expect(refusal({ blockId: 'f1', week: 3 }, '2026-11-30')).toBe('recent')
    expect(refusal({ blockId: 'f1', week: 3 }, '2026-11-29')).toBeNull()
  })
})

describe('arsyeja e propozimit', () => {
  it('dy ushtrime kryesore të ngecura, ose katër ditë me gatishmëri të ulët nga shtatë', () => {
    expect(lightReason({ stalled: ['bench', 'squat'], lowDays: 0 })).toEqual({ kind: 'stall', exercises: ['bench', 'squat'] })
    expect(lightReason({ stalled: ['bench'], lowDays: 4 })).toEqual({ kind: 'readiness', days: 4 })
    expect(lightReason({ stalled: ['bench'], lowDays: 3 })).toBeNull()
  })
})

describe('ditët', () => {
  const sessions = [
    { dayId: 'd1', status: 'completed', sets: 9 },
    { dayId: 'd2', status: 'in_progress', sets: 0 },
  ]
  it('zgjedhja merr ditët e pabëra; një seancë pa sete është ende e pabërë', () => {
    expect(remainingDays(['d1', 'd2', 'd3'], sessions)).toEqual(['d2', 'd3'])
    expect(remainingDays(['d1', 'd2'], [{ dayId: 'd2', status: 'in_progress', sets: 1 }, { dayId: 'd1', status: 'skipped', sets: 0 }])).toEqual([])
  })
})
