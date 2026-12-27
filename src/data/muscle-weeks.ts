import { localDate } from '@/lib/calendar'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { type MuscleWeek, muscleWeeks, weekMarks } from '@/progress/muscle-weeks'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { trainingHistory } from './training'

// Setet për muskul ndër javë (V244): leximet nga tabelat në kujtesë; llogaria te `progress/muscle-weeks.ts`.

/** Muskujt kryesorë dhe ndihmës të çdo ushtrimi. */
export function muscleMaps(exercises: readonly LocalRow[]) {
  const map = (column: 'primary_muscles' | 'secondary_muscles') => Object.fromEntries(exercises.map((row) => [row.id, (row[column] as string[] | undefined) ?? []]))
  return { primary: map('primary_muscles'), secondary: map('secondary_muscles') }
}

/** 12 javët e një grupi; null për një grup që nuk ekziston. */
export async function muscleWeeksView(store: LocalStore, groupId: string, now: Date): Promise<MuscleWeek[] | null> {
  const group = MUSCLE_GROUPS.find((entry) => entry.id === groupId)
  if (!group) return null
  const [history, exercises] = await Promise.all([trainingHistory(store), store.all('exercises')])
  return muscleWeeks({ sets: history.sets, ...muscleMaps(exercises), group, today: localDate(now), marks: weekMarks() })
}
