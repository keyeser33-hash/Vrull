import data from './library.json'
import { loadFactor, muscleGroup, type StartExercise, startWeight } from './start-weight'
import type { Equipment } from './types'

// Pesha e nisjes nga çdo ushtrim te çdo ushtrim tjetër me të njëjtin muskul kryesor (V212). Tabela poshtë është
// vlerësimi ynë i pavarur i peshës për rreth 10 përsëritje të një burri 80 kg me nivel mesatar; nuk del nga kodi.
// Kufiri: asnjë çift të mos propozojë mbi 1,5 herë atë që i shkon atij personi.

type Row = Partial<Record<Equipment, number>>
const BACK: [Row, Row] = [
  { barbell: 60, ez_bar: 55, dumbbell: 28, cable: 55, machine: 55, kettlebell: 24 },
  { barbell: 35, ez_bar: 30, dumbbell: 14, cable: 30, machine: 40, kettlebell: 14 },
]
/** [e përbërë, e izoluar]; dumbbell dhe kettlebell për një dorë. */
const TEN: Record<string, [Row, Row]> = {
  chest: [{ barbell: 65, ez_bar: 55, dumbbell: 26, cable: 45, machine: 60, kettlebell: 22 }, { barbell: 30, ez_bar: 28, dumbbell: 14, cable: 17.5, machine: 45, kettlebell: 12 }],
  shoulders: [{ barbell: 40, ez_bar: 35, dumbbell: 18, cable: 30, machine: 40, kettlebell: 18 }, { barbell: 25, ez_bar: 22.5, dumbbell: 8, cable: 8, machine: 30, kettlebell: 8 }],
  triceps: [{ barbell: 55, ez_bar: 45, dumbbell: 22, cable: 40, machine: 55, kettlebell: 20 }, { barbell: 28, ez_bar: 28, dumbbell: 10, cable: 25, machine: 35, kettlebell: 12 }],
  biceps: [{ barbell: 35, ez_bar: 32, dumbbell: 14, cable: 30, machine: 32, kettlebell: 14 }, { barbell: 30, ez_bar: 30, dumbbell: 12, cable: 27.5, machine: 30, kettlebell: 12 }],
  forearms: [{ barbell: 25, ez_bar: 22.5, dumbbell: 10, cable: 22.5 }, { barbell: 25, ez_bar: 22.5, dumbbell: 10, cable: 22.5, machine: 25, kettlebell: 10 }],
  lats: BACK,
  'middle back': BACK,
  'lower back': [{ barbell: 100, ez_bar: 70, dumbbell: 35, cable: 70, machine: 80, kettlebell: 30 }, { barbell: 40, dumbbell: 14, cable: 25, machine: 45, kettlebell: 16 }],
  quadriceps: [{ barbell: 85, ez_bar: 60, dumbbell: 28, cable: 55, machine: 100, kettlebell: 24 }, { barbell: 40, dumbbell: 14, cable: 15, machine: 50, kettlebell: 14 }],
  hamstrings: [{ barbell: 75, ez_bar: 60, dumbbell: 28, cable: 45, machine: 65, kettlebell: 24 }, { barbell: 30, dumbbell: 10, cable: 15, machine: 35, kettlebell: 12 }],
  glutes: [{ barbell: 80, dumbbell: 28, cable: 45, machine: 80, kettlebell: 24 }, { barbell: 40, dumbbell: 12, cable: 15, machine: 40, kettlebell: 14 }],
  traps: [{ barbell: 40, ez_bar: 35, dumbbell: 16, cable: 35, machine: 40, kettlebell: 16 }, { barbell: 30, dumbbell: 12, cable: 25, machine: 35, kettlebell: 12 }],
  abductors: [{ cable: 15, machine: 55 }, { cable: 15, machine: 55 }],
  adductors: [{ cable: 15, machine: 55 }, { cable: 15, machine: 55 }],
  abdominals: [{ cable: 30, machine: 35 }, { cable: 30, machine: 35 }],
}

interface Entry {
  name: string
  equipment: Equipment
  primary: string[]
  secondary: string[]
}
const LIBRARY: StartExercise[] = (data.exercises as Entry[]).map((entry) => ({ ...entry, tracking: entry.equipment === 'bodyweight' || entry.equipment === 'band' ? 'bodyweight_reps' : 'weight_reps' }))

/** Një peshë në dy duar: vlera është për atë peshë, jo për një dorë. */
const TWO_HANDS: [RegExp, number][] = [
  [/goblet/i, 30],
  [/plie dumbbell/i, 32],
  [/pullover/i, 22],
  [/^(seated triceps press|standing dumbbell triceps extension|kettlebell overhead triceps)/i, 20],
  [/single dumbbell raise/i, 12],
]
const CHANGES: [RegExp, number][] = [
  [/incline.*press/i, 0.85],
  [/front.*squat|zercher|frankenstein/i, 0.75],
  [/good morning/i, 0.5],
  [/upright.*row/i, 0.8],
  [/lunge|split squat|step[- ]?up/i, 0.65],
  [/behind (the )?(neck|back|head)/i, 0.75],
  [/wrist curl|finger curl/i, 0.8],
  [/reverse.*curl/i, 0.65],
  [/concentration|preacher|spider/i, 0.85],
  [/deficit|speed/i, 0.8],
  [/kneeling squat/i, 0.6],
  [/rear delt raise|rear delt fly|reverse fly|reverse machine fly|rear lateral|external|internal/i, 0.85],
  [/kickback/i, 0.8],
]

function compound(exercise: StartExercise): boolean {
  if (/skull|jm press/i.test(exercise.name)) return false
  if (/close-grip.*(bench|dumbbell press)|upright.*row/i.test(exercise.name)) return true
  if (/\b(curls?|fly|flye|flyes|flys|butterfly|raises?|extensions?|kickback|pushdown|cross-?over|pullover|crunch|laterals?|tate|face pull|rear delt|scaption)\b|iron cross|triceps.*press|straight[- ]arm|around the world|car drivers|cuban/i.test(exercise.name)) return false
  return /press|row|squat|deadlift|lunge|pulldown|step[- ]?up|good morning/i.test(exercise.name) || exercise.secondary.length > 0
}

function reasonable(exercise: StartExercise): number {
  const group = muscleGroup(exercise.primary)!
  if (exercise.equipment === 'dumbbell' || exercise.equipment === 'kettlebell') {
    const two = TWO_HANDS.find(([pattern]) => pattern.test(exercise.name))
    if (two) return two[1]
  }
  const kind = compound(exercise) ? 0 : 1
  let value = TEN[group][kind][exercise.equipment] ?? TEN[group][1 - kind][exercise.equipment]!
  // Face pull dhe tërheqjet për pjesën e pasme mbajnë shumë më tepër se ngritjet; JM press më tepër se skull crusher.
  if (/face pull|rear[- ]delt rows?/i.test(exercise.name)) value = exercise.equipment === 'cable' ? 25 : 35
  if (/jm press/i.test(exercise.name)) value = 35
  for (const [pattern, change] of CHANGES) if (pattern.test(exercise.name)) value *= change
  if (exercise.equipment !== 'dumbbell' && exercise.equipment !== 'kettlebell' && /one[- ]arm|single[- ]arm|one[- ]legged|single[- ]leg/i.test(exercise.name)) value *= 0.5
  return value
}

const PEOPLE = [
  { strength: 0.7, level: 'beginner' },
  { strength: 1, level: 'intermediate' },
  { strength: 1.35, level: 'advanced' },
] as const
const STEPS: Partial<Record<Equipment, number>> = { barbell: 2.5, ez_bar: 2.5, dumbbell: 2, cable: 2.5, machine: 2.5, kettlebell: 4 }

/** Çiftet burim → objektiv me propozim mbi kufirin, më të këqijat të parat. */
function tooHeavy(withBody: boolean, limit: number) {
  const usable = LIBRARY.filter((exercise) => loadFactor(exercise) !== null)
  const found: { ratio: number; text: string }[] = []
  for (const source of usable) {
    const targets = usable.filter((target) => target.name !== source.name && muscleGroup(target.primary) === muscleGroup(source.primary))
    for (const { strength, level } of PEOPLE) {
      const e1rmKg = reasonable(source) * strength * (1 + 10 / 30)
      const sources = [{ exerciseId: 'a', exercise: source, e1rmKg, at: '2026-12-01T10:00:00.000Z' }]
      const body = withBody ? { weightKg: 80, sex: 'male' as const, level } : null
      for (const target of targets) {
        const start = startWeight({ exercise: target, target: { min: 8, max: 10, rir: 1 }, stepKg: STEPS[target.equipment] ?? 2.5, sources, body })
        if (!start || start.from.kind !== 'exercise') continue
        const ratio = start.weightKg / (reasonable(target) * strength)
        // Shufra bosh dhe hapi më i vogël i një dumbbell-i nuk mund të zbriten më tej.
        if (ratio > limit && start.weightKg > (target.equipment === 'barbell' ? 20 : target.equipment === 'ez_bar' ? 10 : 4)) {
          found.push({ ratio, text: `${ratio.toFixed(2)} ${level} ${source.name} → ${target.name}: ${start.weightKg} kg` })
        }
      }
    }
  }
  return found.sort((a, b) => b.ratio - a.ratio).map((entry) => entry.text)
}

describe('çdo çift me të njëjtin muskul (V212)', () => {
  it('me të dhënat e trupit asnjë propozim nuk kalon 1,5 herë atë që i shkon personit', () => {
    expect(tooHeavy(true, 1.5)).toEqual([])
  })

  // Pa tavanin e trupit mbajnë vetëm faktorët.
  it('pa të dhënat e trupit po ashtu', () => {
    expect(tooHeavy(false, 1.5)).toEqual([])
  })
})
