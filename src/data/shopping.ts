import { localDate, shiftDate } from '@/lib/calendar'
import { safeStorage } from '@/lib/safe-storage'
import { type ShoppingLine, type ShopItem, shoppingList } from '@/nutrition/shopping'
import type { DayType } from '@/nutrition/targets'
import { dayTypeFor, nutritionDay } from './nutrition'
import { readSchedule } from './schedule-settings'
import type { LocalStore } from './store'

// Lista e blerjeve (V107): Plani im për 7 ditët që vijnë nga data e sotme e kalendarit, e grupuar sipas dyqanit.
// Çdo lloj dite lexohet si e lexon ekrani i Planit tim (`nutritionDay`: baza e zgjedhur me objektivat personale,
// ndryshimet e përdoruesit). Sasitë vijnë nga dita e parë e secilit lloj, shumëzuar me ditët e atij lloji (vaktet e
// kapërcyera dhe oraret sipas datës nuk hyjnë). Shenjat "E mora" ruhen vetëm në telefon, me datën kur u shënuan, dhe
// mbeten 7 ditë: blerja e së dielës nuk zhduket të hënën.

export const SHOPPING_DAYS = 7

export interface ShoppingData {
  lines: ShoppingLine[]
  /** Sa nga 7 ditët janë stërvitje dhe sa pushim. */
  training: number
  rest: number
  /** Data e sotme e kalendarit, dita e parë e listës (ora e shenjave "E mora"). */
  start: string
}

export async function shoppingData(store: LocalStore): Promise<ShoppingData> {
  const now = store.now()
  // Nga data e kalendarit: pas mesnate dita e ushqimit është ende dje, por blerjet janë për ditët që vijnë.
  const start = localDate(now)
  const schedule = await readSchedule(store)
  const dates = Array.from({ length: SHOPPING_DAYS }, (_, index) => shiftDate(start, index))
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
    start,
  }
}

const CHECKED_KEY = 'vrull.shopping.checked'

/** Sa ditë mbetet një shenjë "E mora": një javë nga dita kur u shënua. */
export const CHECKED_DAYS = 7

type Stored = Record<string, string>

const readStored = (storage: Pick<Storage, 'getItem'>): Stored => {
  try {
    const stored = JSON.parse(storage.getItem(CHECKED_KEY) ?? 'null') as { foods?: unknown } | null
    const foods = stored?.foods
    if (!foods || typeof foods !== 'object' || Array.isArray(foods)) return {}
    return Object.fromEntries(Object.entries(foods).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry[1])))
  } catch {
    // Vlera e dëmtuar (ose forma e vjetër me javën) trajtohet si pa shenja.
    return {}
  }
}

const fresh = (stored: Stored, today: string) => Object.fromEntries(Object.entries(stored).filter(([, date]) => date <= today && date > shiftDate(today, -CHECKED_DAYS)))

/** Shenjat "E mora" që s'kanë kaluar 7 ditë; të vjetrat hiqen nga telefoni. */
export function loadChecked(today: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = safeStorage): Set<string> {
  const stored = readStored(storage)
  const kept = fresh(stored, today)
  if (Object.keys(kept).length === 0) storage.removeItem(CHECKED_KEY)
  else if (Object.keys(kept).length !== Object.keys(stored).length) storage.setItem(CHECKED_KEY, JSON.stringify({ foods: kept }))
  return new Set(Object.keys(kept))
}

/** Ruan shenjat: një ushqim i shënuar më parë mban datën e vet, një i ri merr datën e sotme. */
export function saveChecked(today: string, foods: ReadonlySet<string>, storage: Pick<Storage, 'getItem' | 'setItem'> = safeStorage) {
  const before = fresh(readStored(storage), today)
  storage.setItem(CHECKED_KEY, JSON.stringify({ foods: Object.fromEntries([...foods].map((food) => [food, before[food] ?? today])) }))
}
