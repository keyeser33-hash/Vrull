import { type MuscleStep, sessionMuscles } from '@/body/session-muscles'
import { type SharedRecord, shareRecord } from '@/progress/record-share'
import type { LocalStore } from './store'
import { trainingHistory } from './training'

// Të dhënat e mbylljes që tregon punën (V232): muskujt e seancës dhe rekordi për kartën.

const muscleKeysOf = (value: unknown) => (value as string[] | undefined) ?? []

export async function sessionMuscleSteps(store: LocalStore, sessionId: string): Promise<MuscleStep[]> {
  const [sets, exercises] = await Promise.all([store.where('set_logs', 'session_id', sessionId), store.all('exercises')])
  return sessionMuscles(
    sets.map((row) => ({ exerciseId: String(row.exercise_id), loggedAt: String(row.logged_at ?? ''), isWarmup: Boolean(row.is_warmup) })),
    Object.fromEntries(exercises.map((row) => [row.id, muscleKeysOf(row.primary_muscles)])),
  )
}

export interface RecordCardData {
  exerciseName: string
  primary: string[]
  secondary: string[]
  record: SharedRecord | null
  /** Emri i përdoruesit (profili); karta e tregon vetëm kur e ndez. */
  userName: string | null
}

/** Null kur ushtrimi nuk është. `setId`: rekordi i atij seti; pa të, më i miri i ushtrimit. */
export async function recordCardData(store: LocalStore, exerciseId: string, setId?: string | null): Promise<RecordCardData | null> {
  const [exercise, history, settings] = await Promise.all([store.get('exercises', exerciseId), trainingHistory(store), store.all('user_settings')])
  if (!exercise) return null
  const name = String(settings[0]?.display_name ?? '').trim()
  return {
    exerciseName: String(exercise.name),
    primary: muscleKeysOf(exercise.primary_muscles),
    secondary: muscleKeysOf(exercise.secondary_muscles),
    record: shareRecord(history.sets, exerciseId, setId),
    userName: name || null,
  }
}
