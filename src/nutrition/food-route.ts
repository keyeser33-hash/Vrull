// Dita te lidhjet e Ushqimit (V167a): `?data=VVVV-MM-DD`, e shkruar vetëm kur dita nuk është dita e ushqimit e sotme (V46).

import { shiftDate } from '@/lib/calendar'
import type { MealKey } from './meals'

interface DayRef {
  date: string
  isToday: boolean
}

/** Data nga `?data=`: forma VVVV-MM-DD dhe jo përtej sot + 1; përndryshe sot. */
export function askedFoodDate(asked: string | null, today: string): string {
  if (!asked || !/^\d{4}-\d{2}-\d{2}$/.test(asked)) return today
  const last = shiftDate(today, 1)
  return asked > last ? last : asked
}

/** "Shto ushqim" i një vakti, me ditën dhe parametrat e tjerë (`q`, `barkod`). */
export function addFoodPath(meal: MealKey, day: DayRef, params: Record<string, string> = {}): string {
  const search = new URLSearchParams({ ...(day.isToday ? {} : { data: day.date }), ...params }).toString()
  return `/ushqimi/shto/${meal}${search ? `?${search}` : ''}`
}

/** Ushqimi te e njëjta ditë. */
export const foodDayPath = (day: DayRef) => (day.isToday ? '/ushqimi' : `/ushqimi?data=${day.date}`)

/** Vakti ku shkon një ushqim kur vakti nuk u zgjodh: i radhësi, ndryshe i fundit i ditës (e kaluar ose e mbaruar); null pa vakte. */
export const mealNow = ({ next, meals }: { next: { meal: MealKey } | null; meals: readonly { meal: MealKey }[] }): MealKey | null => next?.meal ?? meals.at(-1)?.meal ?? null

/** "Shto ushqim" pa zgjedhur vakt (shkurtorja e ikonës, V193); një ditë pa vakte hap Ushqimin. */
export function addFoodNowPath(day: DayRef & Parameters<typeof mealNow>[0]): string {
  const meal = mealNow(day)
  return meal ? addFoodPath(meal, day) : foodDayPath(day)
}
