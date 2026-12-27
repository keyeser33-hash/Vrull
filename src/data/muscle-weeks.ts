import { localDate, shiftDate } from '@/lib/calendar'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { KEEPS_WEEK_DAYS, pausedDays } from '@/program/pause'
import { type MuscleWeek, muscleWeeks, type WeekMark, weekMarks } from '@/progress/muscle-weeks'
import { mondayOf } from '@/progress/weekly-goals'
import { lightWeekSessions } from './light-week'
import { readPauses } from './pause'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { trainingHistory } from './training'

// Setet për muskul ndër javë (V244): leximet nga tabelat në kujtesë; llogaria te `progress/muscle-weeks.ts`.

/** Muskujt kryesorë dhe ndihmës të çdo ushtrimi. */
export function muscleMaps(exercises: readonly LocalRow[]) {
  const map = (column: 'primary_muscles' | 'secondary_muscles') => Object.fromEntries(exercises.map((row) => [row.id, (row[column] as string[] | undefined) ?? []]))
  return { primary: map('primary_muscles'), secondary: map('secondary_muscles') }
}

/**
 * Javët e kalendarit që nuk gjykohen: ato me aq ditë pauzë sa të mos e këputin vargun (V233 c), dhe ato me një stërvitje
 * të lehtë (V234). Kur bien bashkë, shkruhet pauza.
 */
export async function calendarMarks(store: LocalStore, today: string): Promise<ReadonlyMap<string, WeekMark>> {
  const [pauses, light] = await Promise.all([readPauses(store), lightWeekSessions(store)])
  const marks: [string, WeekMark][] = []
  if (light.size > 0) {
    for (const row of await store.all('workout_sessions')) if (light.has(row.id)) marks.push([mondayOf(String(row.date).slice(0, 10)), 'light'])
  }
  for (const pause of pauses) {
    const last = pause.to === null || pause.to > today ? today : pause.to
    for (let monday = mondayOf(pause.from); monday <= last; monday = shiftDate(monday, 7)) {
      if (pausedDays(pauses, monday, shiftDate(monday, 6)) >= KEEPS_WEEK_DAYS) marks.push([monday, 'pause'])
    }
  }
  return weekMarks(marks)
}

/** 12 javët e një grupi; null për një grup që nuk ekziston. */
export async function muscleWeeksView(store: LocalStore, groupId: string, now: Date): Promise<MuscleWeek[] | null> {
  const group = MUSCLE_GROUPS.find((entry) => entry.id === groupId)
  if (!group) return null
  const today = localDate(now)
  const [history, exercises, marks] = await Promise.all([trainingHistory(store), store.all('exercises'), calendarMarks(store, today)])
  return muscleWeeks({ sets: history.sets, ...muscleMaps(exercises), group, today, marks })
}
