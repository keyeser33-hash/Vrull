import { shiftDate } from '@/lib/calendar'
import { type Habit, type HabitInput, type HabitLog, MAX_HABITS, validateHabit } from '@/progress/habits'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Zakonet e përdoruesit (V122): `habits` (deri në 6 aktivë; hiqen me `archived_at`) dhe `habit_logs` (një rresht për zakon
// dhe ditë ushqimi, id natyrore nga `habit_id` + `date`). Shenja hiqet me `done: false`, jo me fshirje.

export { MAX_HABITS }

/** Pozicioni më i madh që pranon serveri. */
const MAX_POSITION = 99

export const toHabit = (row: LocalRow): Habit => ({
  id: row.id,
  name: String(row.name),
  days: Array.isArray(row.days) ? row.days.map(Number) : [],
  position: Number(row.position ?? 0),
  archivedAt: row.archived_at ? String(row.archived_at) : null,
})

const toLog = (row: LocalRow): HabitLog => ({ habitId: String(row.habit_id), date: String(row.date), done: row.done !== false })

/** Zakonet aktive sipas radhës. */
export async function activeHabits(store: LocalStore): Promise<Habit[]> {
  return (await store.all('habits'))
    .map(toHabit)
    .filter((habit) => !habit.archivedAt)
    .sort((a, b) => a.position - b.position)
}

/** Shton një zakon; null kur vlera nuk vlen ose ka 6 aktivë. */
export async function addHabit(store: LocalStore, input: HabitInput): Promise<string | null> {
  const checked = validateHabit(input)
  if (!checked) return null
  const active = await activeHabits(store)
  if (active.length >= MAX_HABITS) return null
  let position = active.reduce((top, habit) => Math.max(top, habit.position), -1) + 1
  if (position > MAX_POSITION) {
    // Serveri refuzon pozicionin mbi 99 (`habits_position_check`): rinumëro aktivët 0…n−1 me radhën e tanishme.
    for (const [index, habit] of active.entries()) if (habit.position !== index) await store.put('habits', { id: habit.id, position: index })
    position = active.length
  }
  const row = await store.put('habits', { name: checked.name, days: checked.days, position, archived_at: null })
  return row.id
}

/** Ndryshon emrin dhe ditët; false kur vlera nuk vlen ose zakoni nuk ekziston. */
export async function updateHabit(store: LocalStore, id: string, input: HabitInput): Promise<boolean> {
  const checked = validateHabit(input)
  if (!checked || !(await store.get('habits', id))) return false
  await store.put('habits', { id, name: checked.name, days: checked.days })
  return true
}

/** Heq zakonin: nuk del më, historiku mbetet. */
export async function archiveHabit(store: LocalStore, id: string): Promise<void> {
  if (await store.get('habits', id)) await store.put('habits', { id, archived_at: store.now().toISOString() })
}

/** Shënon ose heq shenjën e ditës (`done: false`), me id-në natyrore. */
export async function setHabitDone(store: LocalStore, habitId: string, date: string, done: boolean): Promise<void> {
  await store.put('habit_logs', { habit_id: habitId, date, done })
}

/** Shenjat nga `from` deri `to` (përfshirë). */
export async function habitLogsBetween(store: LocalStore, from: string, to: string): Promise<HabitLog[]> {
  return (await store.all('habit_logs')).map(toLog).filter((log) => log.date >= from && log.date <= to)
}

/** Shenjat e një vargu deri sot: një vit mbrapa mjafton për vargun. */
export async function habitLogsUpTo(store: LocalStore, today: string): Promise<HabitLog[]> {
  return habitLogsBetween(store, shiftDate(today, -400), today)
}
