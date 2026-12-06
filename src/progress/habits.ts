import { shiftDate } from '@/lib/calendar'

// Zakonet (V122, SPEC §0.3m): logjika pa UI. Zakoni ka ditët ISO (1 = e hënë … 7 = e diel) dhe një shenjë `done` për
// çdo ditë ushqimi (V46). Vargu numëron ditët e planifikuara që u kryen pa ndërprerje; ditët jashtë planit nuk e prishin.

export const MAX_HABITS = 6
export const MAX_NAME = 40
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7] as const
/** Sa ditë kthehemi mbrapa kur numërojmë vargun (një vit mjafton për një zakon me ditë çdo ditë). */
const STREAK_LOOKBACK = 400

export interface Habit {
  id: string
  name: string
  days: number[]
  position: number
  archivedAt: string | null
}

export interface HabitLog {
  habitId: string
  date: string
  done: boolean
}

export interface HabitInput {
  name: string
  days: readonly number[]
}

export type HabitDayState = 'done' | 'missed' | 'off' | 'pending' | 'upcoming'

export interface HabitWeekDay {
  date: string
  state: HabitDayState
  today: boolean
}

/** Dita ISO e javës (1 = e hënë … 7 = e diel) e një date YYYY-MM-DD. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T12:00:00`).getDay()
  return day === 0 ? 7 : day
}

/** Emri i pastruar dhe ditët e renditura pa të dyfishta, ose null kur nuk vlen (1–40 shenja, të paktën një ditë 1–7). */
export function validateHabit(input: HabitInput): { name: string; days: number[] } | null {
  const name = input.name.trim()
  if (name.length < 1 || name.length > MAX_NAME) return null
  if (input.days.length === 0 || !input.days.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)) return null
  return { name, days: [...new Set(input.days)].sort((a, b) => a - b) }
}

/** Zakonet aktive që planifikohen në atë datë, sipas radhës. */
export function habitsForDay(habits: readonly Habit[], date: string): Habit[] {
  const weekday = isoWeekday(date)
  return habits.filter((habit) => !habit.archivedAt && habit.days.includes(weekday)).sort((a, b) => a.position - b.position)
}

const doneDates = (habit: Habit, logs: readonly HabitLog[]) => new Set(logs.filter((log) => log.habitId === habit.id && log.done).map((log) => log.date))

/**
 * Vargu i ditëve rresht: ditët e planifikuara që u kryen pa ndërprerje deri dje, plus sot kur është kryer.
 * Sot pa u kryer nuk e prish vargun (dita nuk ka mbaruar).
 */
export function habitStreak(habit: Habit, logs: readonly HabitLog[], today: string): number {
  const done = doneDates(habit, logs)
  let streak = done.has(today) && habit.days.includes(isoWeekday(today)) ? 1 : 0
  for (let back = 1; back <= STREAK_LOOKBACK; back++) {
    const date = shiftDate(today, -back)
    if (!habit.days.includes(isoWeekday(date))) continue
    if (!done.has(date)) break
    streak++
  }
  return streak
}

/** Java me 7 ditë nga e hëna: e kryer, e humbur, jashtë planit, ende pa u kryer (sot) ose në vijim. */
export function habitWeek(habit: Habit, logs: readonly HabitLog[], monday: string, today: string): HabitWeekDay[] {
  const done = doneDates(habit, logs)
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(monday, index)
    const isToday = date === today
    let state: HabitDayState
    if (!habit.days.includes(isoWeekday(date))) state = 'off'
    else if (done.has(date)) state = 'done'
    else if (date > today) state = 'upcoming'
    else state = isToday ? 'pending' : 'missed'
    return { date, state, today: isToday }
  })
}
