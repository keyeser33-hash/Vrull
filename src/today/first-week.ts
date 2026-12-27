import { localDate } from '@/lib/calendar'
import type { MealKey } from '@/nutrition/meals'

// Karta "Mirë se erdhe" te Sot (V104; bordi "Sot, dita e parë"): tri hapat e javës së parë pas hapave të parë.
// Logjikë e pastër: të dhënat i sjell ekrani, ora vjen nga thirrësi (roja e orës).

/** Sa ditë del karta: dita e hapave të parë dhe 6 të tjera. */
export const FIRST_WEEK_DAYS = 7

export interface FirstWeekWorkout {
  /** Data e stërvitjes së radhës ("2026-12-07"). */
  date: string
  /** Ora e saj nga oraret e përdoruesit ("18:00"). */
  time: string
  dayName: string
  exercises: number
  minutes: number
}

export interface FirstWeekInput {
  /** `user_settings.onboarded_at`. */
  onboardedAt: string | null
  now: Date
  hasClosedWorkout: boolean
  hasFood: boolean
  /** Emri i programit aktiv; pa program karta nuk del. */
  programmeName: string | null
  workout: FirstWeekWorkout | null
  /** Vakti i radhës i sotëm pa regjistrim (dita e ushqimit, V46); null pas vaktit të fundit. */
  nextMeal: MealKey | null
}

/** `late`: stërvitja është sot dhe ora e saj ka kaluar; karta thotë "kur të mundesh", pa orë (V143). */
export type FirstWeekWhen = { kind: 'today'; late?: true } | { kind: 'tomorrow' } | { kind: 'weekday'; weekday: number }

export interface FirstWeek {
  /** Gjendja e tri hapave: programi gati, stërvitja e parë e mbyllur, ushqimi i parë i shënuar. */
  steps: { programme: true; workout: boolean; food: boolean }
  programmeName: string
  workout: (Omit<FirstWeekWorkout, 'date'> & { when: FirstWeekWhen }) | null
  /** Vakti i hapit 3; null = mëngjesi nesër. */
  meal: MealKey | null
  /**
   * Lidhja poshtë kartës: stërvitja e sotme, e nesërme, e radhës, ose programi kur s'ka më stërvitje për të parë;
   * `food` kur stërvitja u bë dhe mbetet vetëm vakti i radhës (V224e).
   */
  link: 'today' | 'tomorrow' | 'next' | 'programme' | 'food'
}

// Pa orë lokale: ndërrimi i orës nuk e shton as e heq një ditë (V249e).
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000

function whenOf(date: string, today: string, late: boolean): FirstWeekWhen {
  const gap = dayNumber(date) - dayNumber(today)
  if (gap <= 0) return late ? { kind: 'today', late: true } : { kind: 'today' }
  if (gap === 1) return { kind: 'tomorrow' }
  return { kind: 'weekday', weekday: new Date(`${date}T12:00:00`).getDay() || 7 }
}

/**
 * Brenda javës së parë: ditët 0–6 nga dita e hapave të parë (7 ditë gjithsej). Ekrani e pyet para se të
 * lexojë stërvitjet dhe ditarin, që pas javës së parë Sot të mos i lexojë fare.
 */
export function inFirstWeek(onboardedAt: string | null, now: Date): boolean {
  if (!onboardedAt) return false
  const started = new Date(onboardedAt)
  if (Number.isNaN(started.getTime())) return false
  const gap = dayNumber(localDate(now)) - dayNumber(localDate(started))
  return gap >= 0 && gap < FIRST_WEEK_DAYS
}

/** Karta e javës së parë, ose null kur nuk del (jashtë javës, hapat e kryer, pa program). */
export function firstWeek(input: FirstWeekInput): FirstWeek | null {
  if (!input.programmeName || !inFirstWeek(input.onboardedAt, input.now)) return null
  const today = localDate(input.now)
  if (input.hasClosedWorkout && input.hasFood) return null

  const [hours, minutes] = input.workout?.time.split(':').map(Number) ?? [0, 0]
  const late = hours * 60 + minutes <= input.now.getHours() * 60 + input.now.getMinutes()
  const workout = input.workout ? { ...input.workout, when: whenOf(input.workout.date, today, late) } : null
  const link = input.hasClosedWorkout && input.nextMeal ? 'food' : input.hasClosedWorkout || !workout ? 'programme' : workout.when.kind === 'today' ? 'today' : workout.when.kind === 'tomorrow' ? 'tomorrow' : 'next'
  return {
    steps: { programme: true, workout: input.hasClosedWorkout, food: input.hasFood },
    programmeName: input.programmeName,
    workout: workout ? { when: workout.when, time: workout.time, dayName: workout.dayName, exercises: workout.exercises, minutes: workout.minutes } : null,
    meal: input.nextMeal,
    link,
  }
}
