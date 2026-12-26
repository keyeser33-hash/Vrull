import library from '@/program/library.json'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { PROGRAM_TEMPLATES } from '@/program/templates'
import { muscleKeys } from '@/program/library'
import { liftPattern, type LiftCandidate, mainLifts, strengthAverage } from './main-lifts'
import type { StrengthRow } from './strength'

const lib = (name: string) => {
  const found = library.exercises.find((item) => item.name === name)!
  return { name, primary: muscleKeys(found.primary), equipment: found.equipment }
}
const sts = SHORTCUT_TO_SIZE.exercises

const app = (name: string) => {
  const found = sts.find((item) => item.name === name)!
  return liftPattern({ name, primary: found.primary })
}

describe('liftPattern (V218c)', () => {
  it.each([
    ['Squat', 'squat'],
    ['Front Squat', 'squat'],
    ['Leg Press', 'squat'],
    ['Romanian Deadlift', 'hinge'],
    ['Bench Press', 'bench'],
    ['Incline Bench Press', 'bench'],
    ['Incline Dumbbell Press', 'bench'],
    ['Close-Grip Bench Press', 'bench'],
    ['Dumbbell Shoulder Press', 'overhead'],
    ['Dumbbell Bent-Over Row', 'row'],
    ['Seated Cable Row', 'row'],
    ['Wide-Grip Pulldown', 'pull'],
    ['Reverse-Grip Pulldown', 'pull'],
  ])('Shortcut to Size: %s → %s', (name, pattern) => expect(app(name)).toBe(pattern))

  it.each([
    'Leg Extension',
    'Barbell Shrug',
    'Dumbbell Upright Row',
    'Smith Machine Upright Row',
    'Standing Calf Raise',
    'Seated Calf Raise',
    'Leg Press Calf Raise',
    'Triceps Pressdown',
    'Lying Leg Curl',
    'Straight-Arm Pulldown',
    'Dumbbell Flye',
    'Cable Crossover',
    'Barbell Curl',
    'Lying Triceps Extension',
    // Hip thrust-i i barkut, jo ai i vitheve.
    'Hip Thrust',
    'Smith Machine Hip Thrust',
  ])('Shortcut to Size: %s nuk është kryesor', (name) => expect(app(name)).toBeNull())

  it.each([
    ['Barbell Squat', 'squat'],
    ['Hack Squat', 'squat'],
    ['Front Squat (Clean Grip)', 'squat'],
    ['Barbell Deadlift', 'hinge'],
    ['Good Morning', 'hinge'],
    ['Barbell Hip Thrust', 'hinge'],
    ['Machine Bench Press', 'bench'],
    ['Cable Chest Press', 'bench'],
    ['Decline Dumbbell Bench Press', 'bench'],
    ['Standing Military Press', 'overhead'],
    ['Arnold Dumbbell Press', 'overhead'],
    ['Bent Over Barbell Row', 'row'],
    ['Wide-Grip Lat Pulldown', 'pull'],
    ['Weighted Pull Ups', 'pull'],
    ['Chin-Up', 'pull'],
  ])('biblioteka: %s → %s', (name, pattern) => expect(liftPattern(lib(name))).toBe(pattern))

  it('biblioteka: asnjë izolim, pulpë, shrug, upright row apo ndihmë', () => {
    const wrong = library.exercises
      .filter((item) => liftPattern({ name: item.name, primary: muscleKeys(item.primary) }) !== null)
      .map((item) => item.name)
      .filter((name) => /curl|raise|extension|fly|flye|shrug|upright|calf|pushdown|kickback|pullover|crossover|crunch|assist|rear[- ]delt|straight[- ]arm|skull|jump|clean and|push[- ]?up/i.test(name))
    expect(wrong).toEqual([])
  })

  it('programet e gatshme: secili ka të paktën katër lëvizje', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const exercises =
        template.source.kind === 'defs'
          ? template.source.exercises.map((item) => ({ name: item.name, primary: item.primary }))
          : [...new Set(template.program.slots.map((slot) => slot.exerciseId))].map((id) => {
              const entry = library.exercises.find((item) => item.id === id)!
              return { name: entry.name, primary: muscleKeys(entry.primary) }
            })
      const found = new Set(exercises.map(liftPattern))
      found.delete(null)
      expect([template.id, found.size >= 4]).toEqual([template.id, true])
    }
  })
})

const candidate = (exerciseId: string, name: string, dates: string[], rest: Partial<LiftCandidate> = {}): LiftCandidate => ({ exerciseId, name, primary: [], equipment: 'barbell', tracking: 'weight_reps', dates, ...rest })

describe('mainLifts', () => {
  const today = '2026-12-25'
  it('një për lëvizje: më shumë ditë në 8 javë, pastaj më i riu, pastaj emri', () => {
    const list = [
      candidate('incline', 'Incline Bench Press', ['2026-12-01', '2026-12-08', '2026-12-24']),
      candidate('bench', 'Bench Press', ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']),
      candidate('press', 'Leg Press', ['2026-12-23']),
      candidate('squat', 'Squat', ['2026-12-16']),
      candidate('rowB', 'Seated Cable Row', ['2026-12-20']),
      candidate('rowA', 'Barbell Row', ['2026-12-20']),
      // Jashtë 8 javëve, me shumë ditë dikur.
      candidate('dead', 'Deadlift', ['2026-08-01', '2026-08-08']),
      candidate('curl', 'Barbell Curl', ['2026-12-24']),
    ]
    expect(mainLifts(list, today)).toEqual(['press', 'bench', 'rowA'])
  })

  it('me kohë ose pa peshë nuk hyn', () => {
    expect(mainLifts([candidate('pull', 'Pullups', ['2026-12-20'], { tracking: 'bodyweight_reps' })], today)).toEqual([])
  })
})

const row = (exerciseId: string, latest: number, from: number | null, date = '2026-12-22'): StrengthRow => ({
  exerciseId,
  name: exerciseId,
  latest: { date, value: latest },
  change: from === null ? null : { from: { date: '2026-11-24', value: from }, delta: Math.round((latest - from) * 10) / 10 },
  points: 2,
})

describe('strengthAverage (V218b)', () => {
  const today = '2026-12-25'
  const average = (rows: StrengthRow[]) => strengthAverage(rows, rows.map((item) => item.exerciseId), today)

  it('mesatarja e thjeshtë e përqindjeve; "u rrit" nga +1%', () => {
    expect(average([row('a', 110, 100), row('b', 100.5, 100), row('c', 102, 100)])).toEqual({ percent: 4, up: 2, total: 3 })
  })
  it('rënia', () => expect(average([row('a', 95, 100), row('b', 99, 100)])).toEqual({ percent: -3, up: 0, total: 2 }))
  it('pa ndryshim dhe pa sete në 28 ditë nuk hyjnë; nën dy, null', () => {
    expect(average([row('a', 110, 100), row('b', 100, null)])).toBeNull()
    expect(average([row('a', 110, 100), row('b', 120, 100, '2026-11-20')])).toBeNull()
  })
  it('vetëm ushtrimet kryesore', () => expect(strengthAverage([row('a', 110, 100), row('b', 110, 100)], ['a'], today)).toBeNull())
})
