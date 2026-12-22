import type { HistorySet } from '@/program/loads'
import { doneOn, type ExerciseGoal, goalReached, goalStatus, normalGoal, suggestedGoal } from './exercise-goal'

// Synimi për një ushtrim (V186).

const goal: ExerciseGoal = { exerciseId: 'bench', kg: 80, reps: 5, by: '2027-03-01', createdOn: '2026-12-22' }
const set = (sessionId: string, weightKg: number, reps: number, more: Partial<HistorySet> = {}): HistorySet => ({
  id: `${sessionId}-${weightKg}-${reps}`,
  exerciseId: 'bench',
  sessionId,
  run: 1,
  blockPosition: 0,
  blockName: 'Faza 1',
  blockWeeks: 4,
  week: 1,
  setNumber: 1,
  weightKg,
  reps,
  rir: null,
  isWarmup: false,
  loggedAt: '2026-12-29T18:00:00.000Z',
  ...more,
})
const sessions = new Map([
  ['before', '2026-12-15'],
  ['a', '2026-12-29'],
  ['b', '2027-01-05'],
])

describe('goalReached', () => {
  it('një set pune me të paktën atë peshë dhe ato përsëritje, nga dita e vendosjes, në një seancë të mbyllur', () => {
    expect(goalReached(goal, [set('b', 80, 5), set('a', 82.5, 6)], sessions)).toEqual({ on: '2026-12-29', sessionId: 'a' })
    expect(goalReached(goal, [set('before', 90, 6)], sessions)).toBeNull()
    expect(goalReached(goal, [set('e hapur', 90, 6)], sessions)).toBeNull()
    expect(goalReached(goal, [set('a', 80, 5, { isWarmup: true }), set('a', 80, 5, { exerciseId: 'squat' })], sessions)).toBeNull()
  })

  it('1RM-ja e vlerësuar nuk mjafton: as më lehtë me shumë përsëritje, as më rëndë me më pak', () => {
    expect(goalReached(goal, [set('a', 70, 12), set('a', 90, 4)], sessions)).toBeNull()
  })
})

describe('goalStatus', () => {
  const rate = { kgPerWeek: 1, levelKg: 88, comingBack: false }
  it('e arritur para gjithçkaje; pastaj data e kaluar; pastaj ritmi', () => {
    expect(goalStatus({ goal, sets: [set('a', 80, 5)], sessions, rate, today: '2027-01-20' })).toEqual({ kind: 'reached', on: '2026-12-29', sessionId: 'a' })
    expect(goalStatus({ goal, sets: [], sessions, rate, today: '2027-03-02' })).toEqual({ kind: 'expired' })
    expect(goalStatus({ goal, sets: [], sessions, rate, today: '2027-03-01' })).toMatchObject({ kind: 'date', late: true })
    expect(goalStatus({ goal, sets: [], sessions, rate, today: '2026-12-22' })).toMatchObject({ kind: 'date', late: false })
  })
})

describe('normalGoal', () => {
  it('pranon vetëm një synim të plotë brenda kufijve; çdo gjë tjetër lexohet si pa synim', () => {
    const raw = { kind: 'lift', exerciseId: 'bench', kg: 80, reps: 5, by: '2027-03-01', createdOn: '2026-12-22' }
    expect(normalGoal(raw)).toEqual(goal)
    for (const wrong of [null, 'x', [], { ...raw, kind: 'tjetër' }, { ...raw, kg: 0 }, { ...raw, kg: '80' }, { ...raw, reps: 16 }, { ...raw, reps: 2.5 }, { ...raw, by: 'mars' }, { ...raw, exerciseId: '' }]) {
      expect(normalGoal(wrong)).toBeNull()
    }
  })
})

describe('synimi i parë që propozohet', () => {
  const step = { round: (kg: number) => Math.floor(kg / 2.5) * 2.5, up: (kg: number) => kg + 2.5 }

  it('5% mbi 1RM-në e tanishme me 5 përsëritje, te hapi lart; kur ajo peshë sapo u bë, më lart', () => {
    expect(suggestedGoal(100, { recent: [], ...step })).toEqual({ kg: 92.5, reps: 5 })
    expect(suggestedGoal(100, { recent: [{ kg: 95, reps: 5, on: '2026-12-20' }], ...step })).toEqual({ kg: 97.5, reps: 5 })
  })

  it('doneOn: dita e fundit me të paktën atë peshë dhe ato përsëritje', () => {
    const recent = [{ kg: 80, reps: 6, on: '2026-12-10' }, { kg: 85, reps: 5, on: '2026-12-17' }, { kg: 90, reps: 3, on: '2026-12-20' }]
    expect(doneOn({ kg: 80, reps: 5 }, recent)).toBe('2026-12-17')
    expect(doneOn({ kg: 90, reps: 5 }, recent)).toBeNull()
  })
})
