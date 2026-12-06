import { localDate } from '@/lib/calendar'
import { safeStorage } from '@/lib/safe-storage'
import { type ShoppingLine, type ShopItem, shoppingList } from '@/nutrition/shopping'
import type { DayType } from '@/nutrition/targets'
import { currentFoodDate, dayTypeFor, nutritionDay } from './nutrition'
import { readSchedule } from './schedule-settings'
import type { LocalStore } from './store'

// Lista e blerjeve (V107): Plani im për 7 ditët që vijnë nga dita e ushqimit e sotme, e grupuar sipas dyqanit.
// Çdo lloj dite lexohet si e lexon ekrani i Planit tim (`nutritionDay`: baza e zgjedhur me objektivat personale,
// ndryshimet e përdoruesit). Shenjat "E mora" ruhen vetëm në telefon, për javën (e hëna), dhe pastrohen kur kalon java.

export const SHOPPING_DAYS = 7

export interface ShoppingData {
  lines: ShoppingLine[]
  /** Sa nga 7 ditët janë stërvitje dhe sa pushim. */
  training: number
  rest: number
  /** E hëna e javës së ditës së ushqimit (çelësi i shenjave "E mora"). */
  week: string
}

const addDays = (date: string, days: number) => {
  const [year, month, day] = date.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + days))
}

/** E hëna e javës që përmban datën. */
export function mondayOf(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return addDays(date, -((new Date(year, month - 1, day).getDay() + 6) % 7))
}

export async function shoppingData(store: LocalStore): Promise<ShoppingData> {
  const now = store.now()
  const [start, schedule] = await Promise.all([currentFoodDate(store, now), readSchedule(store)])
  const dates = Array.from({ length: SHOPPING_DAYS }, (_, index) => addDays(start, index))
  const week: DayType[] = []
  const firstOf = new Map<DayType, string>()
  for (const date of dates) {
    const { dayType } = await dayTypeFor(store, date, schedule.trainingDays)
    week.push(dayType)
    if (!firstOf.has(dayType)) firstOf.set(dayType, date)
  }
  const plans: Record<DayType, ShopItem[]> = { training: [], rest: [] }
  for (const [dayType, date] of firstOf) {
    const day = await nutritionDay(store, date, now)
    plans[dayType] = day.meals.flatMap((meal) => meal.template.map(({ item }) => ({ food: item.food, name: item.name, sourceId: item.sourceId, grams: item.grams, unit: item.unit, unitGrams: item.unitGrams })))
  }
  return {
    lines: shoppingList(plans, week),
    training: week.filter((type) => type === 'training').length,
    rest: week.filter((type) => type === 'rest').length,
    week: mondayOf(start),
  }
}

const CHECKED_KEY = 'vrull.shopping.checked'

/** Shenjat "E mora" të javës; një javë tjetër nga ajo e ruajtura i pastron. */
export function loadChecked(week: string, storage: Pick<Storage, 'getItem' | 'removeItem'> = safeStorage): Set<string> {
  try {
    const stored = JSON.parse(storage.getItem(CHECKED_KEY) ?? 'null') as { week?: unknown; foods?: unknown } | null
    if (stored?.week === week && Array.isArray(stored.foods)) return new Set(stored.foods.filter((food): food is string => typeof food === 'string'))
  } catch {
    // Vlera e dëmtuar trajtohet si pa shenja.
  }
  storage.removeItem(CHECKED_KEY)
  return new Set()
}

export function saveChecked(week: string, foods: ReadonlySet<string>, storage: Pick<Storage, 'setItem'> = safeStorage) {
  storage.setItem(CHECKED_KEY, JSON.stringify({ week, foods: [...foods] }))
}
