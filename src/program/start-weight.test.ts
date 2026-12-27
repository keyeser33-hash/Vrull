import data from './library.json'
import type { HistorySet } from './loads'
import type { LoggedSet } from './next-set'
import { SHORTCUT_TO_SIZE } from './shortcut-to-size'
import { adjustedWeight, loadFactor, muscleGroup, perDumbbell, type StartExercise, type StartSource, startWeight, strengthSources } from './start-weight'
import type { Equipment, Target } from './types'

// Pesha e nisjes (V212): tabela e ushtrimeve të bibliotekës për tri profile, dhe seti i dytë.

interface Entry {
  name: string
  equipment: Equipment
  primary: string[]
  secondary: string[]
}

function exercise(name: string): StartExercise {
  const found = (data.exercises as Entry[]).find((entry) => entry.name === name)
  if (!found) throw new Error(`Mungon te biblioteka: ${name}`)
  return { ...found, tracking: found.equipment === 'bodyweight' || found.equipment === 'band' ? 'bodyweight_reps' : 'weight_reps' }
}

const STEPS: Partial<Record<Equipment, number>> = { barbell: 2.5, ez_bar: 2.5, dumbbell: 2, cable: 5, machine: 5, kettlebell: 4 }

/** Bench 80, Squat 100, Deadlift 120, nga 8 përsëritje secila. */
const lifted = (name: string, kg: number): StartSource => ({ exerciseId: name, exercise: exercise(name), e1rmKg: kg * (1 + 8 / 30), at: '2026-12-01T10:00:00.000Z' })
const BENCH = 'Barbell Bench Press - Medium Grip'
const PROFILES = {
  man: { body: { weightKg: 80, sex: 'male', level: 'intermediate' }, sources: [lifted(BENCH, 80), lifted('Barbell Squat', 100), lifted('Barbell Deadlift', 120)] },
  woman: { body: { weightKg: 60, sex: 'female', level: 'beginner' }, sources: [] as StartSource[] },
  strong: { body: { weightKg: 95, sex: 'male', level: 'advanced' }, sources: [] as StartSource[] },
} as const

const propose = (name: string, profile: keyof typeof PROFILES, target = { min: 8, max: 10, rir: 1 }) => {
  const entry = exercise(name)
  const { body, sources } = PROFILES[profile]
  return startWeight({ exercise: entry, target, stepKg: STEPS[entry.equipment] ?? 2.5, sources, body })?.weightKg ?? null
}

// Për 8–10 përsëritje: [ushtrimi, burri 80 kg me histori, gruaja 60 kg fillestare, burri 95 kg i avancuar].
const TABLE: [string, number | null, number | null, number | null][] = [
  [BENCH, 40, null, 60],
  ['Barbell Incline Bench Press - Medium Grip', 52.5, null, 50],
  ['Decline Barbell Bench Press', 62.5, null, 60],
  ['Dumbbell Bench Press', 22, 4, 22],
  ['Incline Dumbbell Press', 20, 2, 18],
  ['Dumbbell Flyes', 10, 2, 10],
  ['Incline Dumbbell Flyes', 10, 2, 10],
  ['Butterfly', 35, 5, 35],
  ['Cable Crossover', 10, null, 10],
  ['Machine Bench Press', 50, 5, 45],
  ['Cable Chest Press', 40, 5, 40],
  ['Smith Machine Bench Press', 50, 5, 45],
  ['Leverage Chest Press', 50, 5, 45],
  ['Barbell Shoulder Press', 25, null, 37.5],
  ['Standing Military Press', 25, null, 37.5],
  ['Dumbbell Shoulder Press', 10, 2, 14],
  ['Arnold Dumbbell Press', 10, 2, 14],
  ['Side Lateral Raise', 2, null, 4],
  ['Front Dumbbell Raise', 2, null, 4],
  ['Seated Bent-Over Rear Delt Raise', 2, null, 4],
  ['Machine Shoulder (Military) Press', 20, 5, 30],
  ['Cable Seated Lateral Raise', null, null, 5],
  ['Face Pull', 10, null, 10],
  ['Upright Barbell Row', 20, null, 27.5],
  ['Close-Grip Barbell Bench Press', 32.5, null, 45],
  ['Triceps Pushdown', 10, null, 20],
  ['Triceps Overhead Extension with Rope', 10, null, 20],
  ['EZ-Bar Skullcrusher', 12.5, null, 20],
  ['Dumbbell One-Arm Triceps Extension', 4, null, 6],
  ['Tricep Dumbbell Kickback', 4, null, 6],
  ['Machine Triceps Extension', 15, null, 25],
  ['Barbell Curl', null, null, 25],
  ['EZ-Bar Curl', 15, null, 22.5],
  ['Dumbbell Bicep Curl', 6, null, 10],
  ['Hammer Curls', 6, null, 10],
  ['Concentration Curls', 6, null, 8],
  ['Standing Biceps Cable Curl', 10, null, 20],
  ['Preacher Curl', null, null, 20],
  ['Machine Bicep Curl', 10, null, 15],
  ['Wide-Grip Lat Pulldown', 30, 5, 40],
  ['Close-Grip Front Lat Pulldown', 30, 5, 40],
  ['Straight-Arm Pulldown', 15, null, 20],
  ['Bent Over Barbell Row', 35, null, 50],
  ['One-Arm Dumbbell Row', 12, 2, 18],
  ['Seated Cable Rows', 30, 5, 40],
  ['Lying T-Bar Row', 25, 5, 40],
  ['Barbell Squat', 50, null, 72.5],
  ['Front Barbell Squat', 57.5, null, 52.5],
  ['Dumbbell Squat', 28, 6, 26],
  ['Goblet Squat', 24, 8, 24],
  ['Dumbbell Lunges', 20, 4, 18],
  ['Barbell Lunge', 55, null, 50],
  ['Hack Squat', 60, 15, 55],
  ['Leg Extensions', 35, 5, 30],
  ['Smith Machine Squat', 60, 15, 55],
  ['Romanian Deadlift', 42.5, null, 62.5],
  ['Stiff-Legged Dumbbell Deadlift', 16, 6, 24],
  ['Lying Leg Curls', 15, 5, 20],
  ['Seated Leg Curl', 15, 5, 20],
  ['Barbell Deadlift', 52.5, 20, 75],
  ['Good Morning', 20, null, 30],
  ['Cable Crunch', 15, null, 25],
  ['Ab Crunch Machine', 15, null, 25],
  ['Thigh Abductor', 20, 5, 30],
  ['Thigh Adductor', 20, 5, 30],
  ['Palms-Up Dumbbell Wrist Curl Over A Bench', 2, null, 4],
  ['Pull Through', 30, 10, 45],
]

it('tabela ka të paktën 60 ushtrime dhe asnjë propozim nuk është zero, nën shufrën ose jashtë hapit', () => {
  expect(TABLE.length).toBeGreaterThanOrEqual(60)
  for (const [name] of TABLE) {
    for (const profile of Object.keys(PROFILES) as (keyof typeof PROFILES)[]) {
      const weight = propose(name, profile)
      if (weight === null) continue
      const { equipment } = exercise(name)
      expect(weight, name).toBeGreaterThan(0)
      expect(weight % STEPS[equipment]!, name).toBeCloseTo(0)
      if (equipment === 'barbell') expect(weight, name).toBeGreaterThanOrEqual(20)
      if (equipment === 'dumbbell') expect(weight, name).toBeLessThanOrEqual(30)
    }
  }
})

it.each(TABLE)('%s', (name, man, woman, strong) => {
  expect([propose(name, 'man'), propose(name, 'woman'), propose(name, 'strong')]).toEqual([man, woman, strong])
})

it('asnjë ushtrim i bibliotekës nuk del mbi kufijtë, as për më të fortin te 3–5 përsëritje', () => {
  const sources = [lifted(BENCH, 180), lifted('Barbell Squat', 250), lifted('Barbell Deadlift', 280)]
  const limits: Partial<Record<Equipment, number>> = { barbell: 100, ez_bar: 40, dumbbell: 30, cable: 50, machine: 80, kettlebell: 24 }
  for (const entry of data.exercises as Entry[]) {
    const weight = startWeight({ exercise: exercise(entry.name), target: { min: 3, max: 5, rir: 0 }, stepKg: STEPS[entry.equipment] ?? 2.5, sources, body: { weightKg: 130, sex: 'male', level: 'advanced' } })
    if (weight) expect(weight.weightKg, entry.name).toBeLessThanOrEqual(limits[entry.equipment]!)
  }
})

it('ku pesha nuk krahasohet nuk propozohet asgjë', () => {
  for (const name of ['Leg Press', 'Standing Calf Raises', 'Dumbbell Shrug', 'Barbell Hip Thrust', 'Barbell Glute Bridge', 'Pullups', 'Clean', 'Weighted Jump Squat', 'Dip Machine', 'Barbell Guillotine Bench Press']) {
    expect(loadFactor(exercise(name)), name).toBeNull()
  }
})

it('ushtrimet e app-it mbajnë çelësat e modelit: secili gjen grupin e vet', () => {
  const byName = new Map(SHORTCUT_TO_SIZE.exercises.map((entry) => [entry.name, entry]))
  const group = (name: string) => muscleGroup(byName.get(name)!.primary)
  expect([group('Bench Press'), group('Incline Dumbbell Press'), group('Squat'), group('Lying Leg Curl')]).toEqual(['chest', 'chest', 'quadriceps', 'hamstrings'])
  expect(muscleGroup(['gluteus_medius', 'tensor_fasciae_latae'])).toBe('abductors')
  for (const entry of SHORTCUT_TO_SIZE.exercises) {
    if (entry.tracking === 'weight_reps') expect(muscleGroup(entry.primary), entry.name).not.toBeNull()
    expect(loadFactor(entry) === null || entry.tracking === 'weight_reps', entry.name).toBe(true)
  }
})

it('burimi: i njëjti muskul, më i afërti sipas pajisjes, pastaj më i riu; një flye nuk vlerëson bench-in', () => {
  const at = (name: string, kg: number, day: string): StartSource => ({ ...lifted(name, kg), at: `2026-12-${day}T10:00:00.000Z` })
  const run = (name: string, sources: StartSource[]) => startWeight({ exercise: exercise(name), target: { min: 8, max: 10, rir: 1 }, stepKg: 2, sources, body: null })
  expect(run('Dumbbell Bench Press', [at(BENCH, 80, '09'), at('Incline Dumbbell Press', 30, '01')])?.from).toEqual({ kind: 'exercise', name: 'Incline Dumbbell Press' })
  expect(run('Dumbbell Bench Press', [at(BENCH, 80, '01'), at('Decline Barbell Bench Press', 90, '09')])?.from).toEqual({ kind: 'exercise', name: 'Decline Barbell Bench Press' })
  expect(run('Dumbbell Bench Press', [at('Dumbbell Flyes', 20, '09')])).toBeNull()
  expect(run('Dumbbell Flyes', [at(BENCH, 80, '09')])?.from).toEqual({ kind: 'exercise', name: BENCH })
  expect(run('Dumbbell Bench Press', [at('Barbell Squat', 100, '09')])).toBeNull()
})

it('pa forcë dhe pa peshë trupi nuk propozohet; pa gjini dhe nivel merren më të ulëtat', () => {
  const entry = exercise('Dumbbell Bench Press')
  const run = (body: Parameters<typeof startWeight>[0]['body']) => startWeight({ exercise: entry, target: { min: 12, max: 15, rir: 0 }, stepKg: 2, sources: [], body })
  expect(run(null)).toBeNull()
  expect(run({ weightKg: 80, sex: null, level: null })).toEqual(run({ weightKg: 80, sex: 'female', level: 'beginner' }))
})

it('forca vjen nga 84 ditët e fundit, pa ngrohjen', () => {
  const set = (over: Partial<HistorySet>): HistorySet => ({
    id: crypto.randomUUID(), exerciseId: 'a', sessionId: 's', run: 1, blockPosition: 0, blockName: '', blockWeeks: 1, week: 1,
    setNumber: 1, weightKg: 60, reps: 10, rir: 0, isWarmup: false, loggedAt: '2026-12-01T10:00:00.000Z', ...over,
  })
  const sources = strengthSources(
    [set({}), set({ weightKg: 200, isWarmup: true }), set({ weightKg: 150, loggedAt: '2026-08-01T10:00:00.000Z' })],
    { a: exercise(BENCH) },
    new Date('2026-12-20T10:00:00.000Z'),
  )
  expect(sources).toHaveLength(1)
  expect(sources[0].e1rmKg).toBeCloseTo(80)
})

describe('burimet që e bënin peshën e nisjes të rëndë', () => {
  const body = { weightKg: 80, sex: 'male', level: 'beginner' } as const
  const from = (source: string, kg: number, reps: number, rir: number, target: string, who: Parameters<typeof startWeight>[0]['body'] = body) =>
    startWeight({
      exercise: exercise(target),
      target: { min: 8, max: 10, rir: 1 },
      stepKg: STEPS[exercise(target).equipment] ?? 2.5,
      sources: [{ exerciseId: 'a', exercise: exercise(source), e1rmKg: kg * (1 + (reps + rir) / 30), at: '2026-12-01T10:00:00.000Z' }],
      body: who,
    })?.weightKg ?? null

  it('goblet-i është një peshë në dy duar, në të dy drejtimet', () => {
    for (const [goblet, most] of [[16, 25], [20, 32.5], [24, 35]]) {
      expect(from('Goblet Squat', goblet, 12, 3, 'Barbell Squat', null)).toBeLessThanOrEqual(most)
    }
    // Nga shufra te goblet-i: pesha e vetme, jo gjysma e saj.
    expect(from('Barbell Squat', 60, 10, 1, 'Goblet Squat', null)).toBe(24)
  })

  it('makina, Smith-i dhe hack-u nuk e rrisin peshën e lirë', () => {
    expect(from('Hack Squat', 100, 10, 1, 'Barbell Squat')).toBeLessThanOrEqual(70)
    expect(from('Smith Machine Squat', 80, 10, 1, 'Barbell Squat')).toBeLessThanOrEqual(57.5)
    expect(from('Machine Bench Press', 80, 10, 1, BENCH)).toBeLessThanOrEqual(57.5)
    expect(from('Cable Chest Press', 50, 10, 1, BENCH)).toBeLessThanOrEqual(37.5)
    // Makinë te makinë mbetet si më parë.
    expect(from('Hack Squat', 100, 10, 1, 'Smith Machine Squat', null)).toBe(80)
  })

  it('JM press dhe skull crusher nga bench-i me kapje të ngushtë nuk janë bench', () => {
    for (const target of ['JM Press', 'Decline Close-Grip Bench To Skull Crusher']) {
      expect(from('Close-Grip Barbell Bench Press', 80, 8, 1, target, null)).toBeLessThanOrEqual(40)
    }
  })

  it('face pull dhe tricepsi me dy duar nuk i rëndojnë izolimet', () => {
    expect(from('Face Pull', 25, 15, 1, 'Side Lateral Raise')).toBeLessThanOrEqual(6)
    expect(from('Face Pull', 25, 15, 1, 'Cable Seated Lateral Raise')).toBeLessThanOrEqual(7.5)
    expect(from('Face Pull', 25, 15, 1, 'Cable Rear Delt Fly') ?? 0).toBeLessThanOrEqual(10)
    expect(from('Standing Dumbbell Triceps Extension', 22, 12, 0, 'Tricep Dumbbell Kickback', null)).toBeLessThanOrEqual(10)
    expect(from('Standing Dumbbell Triceps Extension', 22, 12, 0, 'EZ-Bar Skullcrusher', null)).toBeLessThanOrEqual(27.5)
  })

  it('squat mbi kokë me një dorë nuk ka peshë nisjeje', () => {
    expect(loadFactor(exercise('One-Arm Overhead Kettlebell Squats'))).toBeNull()
  })

  it('tavani i trupit: burimi tjetër nuk kalon 1,3 herë vlerësimin, e njëjta lëvizje po', () => {
    // Dumbbell nga shufra: tavani i trupit; pa trup, forca siç është.
    expect(from(BENCH, 160, 5, 0, 'Dumbbell Bench Press')).toBeLessThan(from(BENCH, 160, 5, 0, 'Dumbbell Bench Press', null)!)
    // Bench te decline bench (shufër, shtytje): përdoruesi i fortë nuk ulet.
    expect(from(BENCH, 90, 5, 0, 'Decline Barbell Bench Press')).toBe(from(BENCH, 90, 5, 0, 'Decline Barbell Bench Press', null))
  })

  it('një dumbbell mbahet me dy duar vetëm kur është vërtet një', () => {
    expect(perDumbbell(exercise('Standing Dumbbell Triceps Extension'))).toBe(false)
    expect(perDumbbell(exercise('Seated Bent-Over Two-Arm Dumbbell Triceps Extension'))).toBe(true)
  })
})

describe('seti i dytë', () => {
  const target: Target = { kind: 'reps', min: 12, max: 15, beyond: false }
  const set = (weightKg: number, reps: number, setNumber = 1): LoggedSet => ({ id: 'x', slotId: 's', setNumber, weightKg, reps, seconds: null, rir: null, technique: 'none', segments: [] })
  const run = (last: LoggedSet, over: { equipment?: Equipment; fresh?: boolean; stepKg?: number } = {}) =>
    adjustedWeight({ last, target, exercise: { equipment: over.equipment ?? 'dumbbell', tracking: 'weight_reps' }, stepKg: over.stepKg ?? 2, fresh: over.fresh ?? true })

  it('3 ose më shumë mbi intervalin: pesha që i bën intervalit, jo mbi 30%', () => {
    expect(run(set(14, 20))).toEqual({ weightKg: 16, was: 'light' })
    // Epley vetëm deri në 20 përsëritje.
    expect(run(set(20, 40))).toEqual({ weightKg: 22, was: 'light' })
    expect(adjustedWeight({ last: set(20, 20), target: { kind: 'reps', min: 3, max: 5, beyond: false }, exercise: { equipment: 'dumbbell', tracking: 'weight_reps' }, stepKg: 2, fresh: true })).toEqual({ weightKg: 26, was: 'light' })
    expect(run(set(14, 17))).toBeNull()
    // Hapi mbi 30% të peshës: mbetet.
    expect(run(set(4, 30), { stepKg: 4 })).toBeNull()
  })

  it('nën intervalin: pesha ulet, kurrë në zero dhe shufra jo nën 20', () => {
    expect(run(set(16, 6))).toEqual({ weightKg: 12, was: 'heavy' })
    expect(run(set(2, 3))).toBeNull()
    expect(run(set(22.5, 3), { equipment: 'barbell', stepKg: 2.5 })).toEqual({ weightKg: 20, was: 'heavy' })
  })

  it('vetëm te një ushtrim pa histori', () => {
    expect(run(set(14, 20), { fresh: false })).toBeNull()
    expect(run(set(14, 20), { fresh: true })).not.toBeNull()
  })

  // Pas "Vetëm sot" në mes të slotit seti i parë i ushtrimit të ri ka numrin 2.
  it('numri i setit në slot nuk ka rëndësi', () => {
    expect(run(set(14, 20, 2))).toEqual({ weightKg: 16, was: 'light' })
    expect(run(set(16, 6, 3))).toEqual({ weightKg: 12, was: 'heavy' })
  })

  it('në lb shufra bosh është 45 lb, jo 20 kg', () => {
    const lb = 0.45359237
    expect(run(set(20.41, 3), { equipment: 'barbell', stepKg: 5 * lb })).toBeNull()
    expect(run(set(27.22, 3), { equipment: 'barbell', stepKg: 5 * lb })).toEqual({ weightKg: 20.41, was: 'heavy' })
    expect(run(set(13.61, 3), { equipment: 'ez_bar', stepKg: 5 * lb })).toEqual({ weightKg: 11.34, was: 'heavy' })
  })
})

it('mungesa e gjinisë ose e nivelit nuk e ul një forcë të njohur: tavani merr faktorët më të lartë', () => {
  const lifted8 = (name: string, kg: number) => ({ exerciseId: name, exercise: exercise(name), e1rmKg: kg * (1 + 10 / 30), at: '2026-12-01T10:00:00.000Z' })
  const sources = [lifted8(BENCH, 100), lifted8('Barbell Squat', 130), lifted8('Bent Over Barbell Row', 90), lifted8('Standing Military Press', 60), lifted8('Barbell Curl', 40)]
  const run = (target: string, body: Parameters<typeof startWeight>[0]['body']) =>
    startWeight({ exercise: exercise(target), target: { min: 8, max: 12, rir: 2 }, stepKg: STEPS[exercise(target).equipment] ?? 2.5, sources, body })?.weightKg ?? null
  for (const target of ['Dumbbell Bench Press', 'Smith Machine Bench Press', 'Butterfly', 'Upright Barbell Row']) {
    const free = run(target, null)
    expect(free).not.toBeNull()
    for (const body of [{ weightKg: 95, sex: null, level: null }, { weightKg: 95, sex: 'male', level: null }, { weightKg: 95, sex: null, level: 'advanced' }] as const) {
      expect(run(target, body)).toBe(free)
    }
  }
  // Profili i plotë e mban tavanin.
  expect(run('Dumbbell Bench Press', { weightKg: 60, sex: 'female', level: 'beginner' })!).toBeLessThan(run('Dumbbell Bench Press', null)!)
})

describe('V251c: emrat e Shortcut to Size dhe shpina', () => {
  const sts = (name: string): StartExercise => SHORTCUT_TO_SIZE.exercises.find((entry) => entry.name === name)!
  const source = (entry: StartExercise, e1rmKg: number, day = '01'): StartSource => ({ exerciseId: entry.name, exercise: entry, e1rmKg, at: `2026-12-${day}T10:00:00.000Z` })
  const run = (target: string, sources: StartSource[]) => startWeight({ exercise: exercise(target), target: { min: 10, max: 12, rir: 1 }, stepKg: 2, sources, body: null })

  it('tricepsi mbi kokë me një dumbbell është me dy duar edhe me emrin e Shortcut to Size', () => {
    const own = sts('Dumbbell Overhead Triceps Extension')
    const library = exercise('Standing Dumbbell Triceps Extension')
    expect(loadFactor(own)).toBe(loadFactor(library))
    expect(perDumbbell(own)).toBe(false)
    expect(run('Lying Dumbbell Tricep Extension', [source(own, 28)])?.weightKg).toBe(run('Lying Dumbbell Tricep Extension', [source(library, 28)])?.weightKg)
    expect(run('Lying Dumbbell Tricep Extension', [source(own, 28)])?.weightKg).toBe(8)
  })

  it('"lats" dhe "middle back" janë një muskul kur kërkohet forca, në të dyja anët', () => {
    expect(run('One-Arm Dumbbell Row', [source(sts('Seated Cable Row'), 78)])?.from).toEqual({ kind: 'exercise', name: 'Seated Cable Row' })
    expect(run('Wide-Grip Lat Pulldown', [source(exercise('Bent Over Barbell Row'), 78)])?.from).toEqual({ kind: 'exercise', name: 'Bent Over Barbell Row' })
  })

  it('e njëjta lëvizje vjen para pajisjes dhe datës', () => {
    const row = source(sts('Seated Cable Row'), 78, '01')
    const pulldown = source(exercise('Wide-Grip Lat Pulldown'), 70, '09')
    expect(run('Bent Over Barbell Row', [pulldown, row])?.from).toEqual({ kind: 'exercise', name: 'Seated Cable Row' })
    expect(run('Full Range-Of-Motion Lat Pulldown', [row, pulldown])?.from).toEqual({ kind: 'exercise', name: 'Wide-Grip Lat Pulldown' })
  })
})
