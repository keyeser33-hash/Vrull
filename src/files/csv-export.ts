import { fromKg, roundShown, type WeightUnit } from '@/lib/weight-unit'
import { type Cell, writeCsv } from './csv'

// Tre skedarët CSV (V236a), pa bazë. Stërvitjet me kolonat dhe radhën e eksportit të Strong-ut (forma që e thotë njësinë
// te kreu), një rresht për set; ushqimi dhe matjet me kolonat e veta. Datat me orën e telefonit, numrat me pikë.

const pad = (value: number) => String(value).padStart(2, '0')

/** "2026-12-27 18:05:00", me orën e telefonit. */
export function localStamp(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export interface CsvSet {
  exercise: string
  warmup: boolean
  technique: string | null
  weightKg: number | null
  reps: number | null
  seconds: number | null
  rpe: number | null
  rir: number | null
  segments: { weightKg: number | null; reps: number | null }[]
  note: string | null
}

export interface CsvWorkout {
  name: string
  startedAt: string
  endedAt: string | null
  notes: string | null
  /** Me radhën e seancës. */
  sets: CsvSet[]
}

export const unitLabel = (unit: WeightUnit) => (unit === 'lb' ? 'lbs' : 'kg')

const shown = (kg: number | null, unit: WeightUnit) => (kg === null ? null : roundShown(fromKg(kg, unit), unit))

export function workoutsCsv(workouts: CsvWorkout[], unit: WeightUnit): string {
  const header = ['Workout #', 'Date', 'Workout Name', 'Duration (sec)', 'Exercise Name', 'Set Order', `Weight (${unitLabel(unit)})`, 'Reps', 'RPE', 'Distance (meters)', 'Seconds', 'Notes', 'Workout Notes']
  const rows: Cell[][] = []
  workouts.forEach((workout, index) => {
    const duration = workout.endedAt ? Math.max(0, Math.round((Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / 1000)) : null
    const numbers = new Map<string, number>()
    for (const set of workout.sets) {
      // Strong: numri i setit të punës, W ngrohje, D drop set ose pjesa pas setit (edhe rest-pause), F deri në dështim.
      let order: Cell = set.warmup ? 'W' : set.technique === 'drop_set' ? 'D' : set.technique === 'to_failure' ? 'F' : null
      // Seti i parë i një drop set-i është set pune: D janë pjesët pas tij.
      if (order === 'D' && set.segments.length > 0) order = null
      if (order === null) {
        const number = (numbers.get(set.exercise) ?? 0) + 1
        numbers.set(set.exercise, number)
        order = number
      }
      const rpe = set.rpe ?? (set.rir === null ? null : Math.max(1, 10 - set.rir))
      const row = (kind: Cell, weightKg: number | null, reps: number | null, seconds: number | null, effort: number | null, note: string | null): Cell[] => [
        index + 1,
        localStamp(workout.startedAt),
        workout.name,
        duration,
        set.exercise,
        kind,
        shown(weightKg, unit),
        reps,
        effort,
        null,
        seconds,
        note,
        workout.notes,
      ]
      rows.push(row(order, set.weightKg, set.reps, set.seconds, rpe, set.note))
      for (const segment of set.segments) rows.push(row('D', segment.weightKg, segment.reps, null, null, null))
    }
  })
  return writeCsv(header, rows)
}

export interface CsvFood {
  date: string
  meal: string
  food: string
  grams: number | null
  servings: number | null
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
}

export function foodCsv(rows: CsvFood[]): string {
  return writeCsv(
    ['Date', 'Meal', 'Food', 'Grams', 'Servings', 'Calories (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)'],
    rows.map((row) => [row.date, row.meal, row.food, row.grams, row.servings, row.kcal, row.proteinG, row.carbsG, row.fatG]),
  )
}

/** Kolonat e matjeve te baza, me titullin e tyre; pesha në njësinë e zgjedhur. */
export const MEASURES: readonly [column: string, title: string][] = [
  ['body_fat_pct', 'Body fat (%)'],
  ['neck_cm', 'Neck (cm)'],
  ['shoulders_cm', 'Shoulders (cm)'],
  ['chest_cm', 'Chest (cm)'],
  ['waist_cm', 'Waist (cm)'],
  ['hips_cm', 'Hips (cm)'],
  ['arm_left_cm', 'Left arm (cm)'],
  ['arm_right_cm', 'Right arm (cm)'],
  ['forearm_left_cm', 'Left forearm (cm)'],
  ['forearm_right_cm', 'Right forearm (cm)'],
  ['thigh_left_cm', 'Left thigh (cm)'],
  ['thigh_right_cm', 'Right thigh (cm)'],
  ['calf_left_cm', 'Left calf (cm)'],
  ['calf_right_cm', 'Right calf (cm)'],
]

export interface CsvMeasurement {
  date: string
  weightKg: number | null
  values: Record<string, number | null>
  notes: string | null
}

export function measurementsCsv(rows: CsvMeasurement[], unit: WeightUnit): string {
  return writeCsv(
    ['Date', `Weight (${unitLabel(unit)})`, ...MEASURES.map(([, title]) => title), 'Notes'],
    rows.map((row) => [row.date, shown(row.weightKg, unit), ...MEASURES.map(([column]) => row.values[column]), row.notes]),
  )
}
