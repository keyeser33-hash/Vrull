import { noteRest } from '@/progress/workout-name'
import { foodCsv, localStamp, measurementsCsv, MEASURES, workoutsCsv, type CsvSet } from '@/files/csv-export'
import { mealName, programDayName } from '@/i18n/domain'
import type { I18n } from '@/i18n'
import { numberOrNull } from '@/lib/number'
import type { WeightUnit } from '@/lib/weight-unit'
import { templateOf } from './program-template'
import type { LocalStore } from './store'
import { freeDayName } from './training'

// Tre skedarët CSV (V236a) nga baza lokale: stërvitjet e mbyllura, ditari i ushqimit dhe matjet.

export interface NamedFile {
  name: string
  data: string
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : null)

export async function csvFiles(store: LocalStore, i18n: I18n, unit: WeightUnit): Promise<NamedFile[]> {
  const [sessions, sets, exercises, days, programs, diary, foods, recipes, measurements] = await Promise.all(
    (['workout_sessions', 'set_logs', 'exercises', 'program_days', 'programs', 'diary_entries', 'foods', 'recipes', 'body_measurements'] as const).map((table) => store.all(table)),
  )
  const byId = (rows: typeof sessions) => new Map(rows.map((row) => [row.id, row]))
  const names = byId(exercises)
  const dayById = byId(days)
  const programById = byId(programs)
  const setsOf = new Map<string, typeof sets>()
  for (const set of sets) {
    const key = String(set.session_id)
    const list = setsOf.get(key)
    if (list) list.push(set)
    else setsOf.set(key, [set])
  }

  const done = sessions
    .filter((row) => row.status === 'completed' && (setsOf.get(row.id)?.length ?? 0) > 0)
    .sort((a, b) => String(a.started_at ?? a.date).localeCompare(String(b.started_at ?? b.date)))
  const workouts = await Promise.all(
    done.map(async (session) => {
      const day = session.day_id ? dayById.get(String(session.day_id)) : undefined
      const stored = day ? String(day.name) : await freeDayName(store, session.id)
      const ordered = [...setsOf.get(session.id)!].sort((a, b) => Number(a.position) - Number(b.position) || Number(a.set_number) - Number(b.set_number) || String(a.logged_at).localeCompare(String(b.logged_at)))
      return {
        name: programDayName(i18n.t, stored, templateOf(programById.get(String(day?.program_id)))),
        startedAt: String(session.started_at ?? `${String(session.date).slice(0, 10)}T12:00:00`),
        endedAt: text(session.ended_at),
        // Te stërvitja e lirë rreshti i parë është emri (V263a), që del te "Workout Name".
        notes: session.program_id ? text(session.notes) : noteRest(session.notes),
        sets: ordered.map(
          (set): CsvSet => ({
            exercise: String(names.get(String(set.exercise_id))?.name ?? ''),
            warmup: Boolean(set.is_warmup),
            technique: text(set.technique),
            weightKg: numberOrNull(set.weight_kg),
            reps: numberOrNull(set.reps),
            seconds: numberOrNull(set.seconds),
            rpe: numberOrNull(set.rpe),
            rir: numberOrNull(set.rir),
            segments: (Array.isArray(set.segments) ? (set.segments as { weight_kg?: unknown; reps?: unknown }[]) : []).map((segment) => ({ weightKg: numberOrNull(segment.weight_kg), reps: numberOrNull(segment.reps) })),
            note: text(set.notes),
          }),
        ),
      }
    }),
  )

  const foodById = byId(foods)
  const recipeById = byId(recipes)
  const meals = [...new Set(diary.map((row) => String(row.meal)))] as Parameters<typeof mealName>[1][]
  const entries = [...diary]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.logged_at).localeCompare(String(b.logged_at)))
    .map((row) => ({
      date: String(row.date).slice(0, 10),
      meal: mealName(i18n.t, String(row.meal) as Parameters<typeof mealName>[1], meals),
      food: String((row.food_id ? foodById.get(String(row.food_id))?.name : recipeById.get(String(row.recipe_id))?.name) ?? ''),
      grams: numberOrNull(row.grams),
      servings: numberOrNull(row.servings),
      kcal: Number(row.kcal),
      proteinG: Number(row.protein_g),
      carbsG: Number(row.carbs_g),
      fatG: Number(row.fat_g),
    }))

  const body = [...measurements]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((row) => ({
      date: String(row.date).slice(0, 10),
      weightKg: numberOrNull(row.weight_kg),
      values: Object.fromEntries(MEASURES.map(([column]) => [column, numberOrNull(row[column])])),
      notes: text(row.notes),
    }))

  const day = localStamp(store.now().toISOString()).slice(0, 10)
  return [
    { name: `vrull-workouts-${day}.csv`, data: workoutsCsv(workouts, unit) },
    { name: `vrull-food-${day}.csv`, data: foodCsv(entries) },
    { name: `vrull-measurements-${day}.csv`, data: measurementsCsv(body, unit) },
  ]
}
