import type { CatalogFood } from '@/catalog/types'
import { localDate, shiftDate } from '@/lib/calendar'
import { safeStorage } from '@/lib/safe-storage'
import { type ShopDish, type ShoppingLine, type ShopItem, shoppingList } from '@/nutrition/shopping'
import type { DayType } from '@/nutrition/targets'
import { readDish } from './dishes'
import { dayTypeFor, nutritionDay } from './nutrition'
import { planWeekdays, weekdayOf } from './plan-week'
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

/**
 * Gatimet (V240) te artikujt e planit, edhe ato brenda tyre, me përbërësit e sotëm. Njihen nga ushqimi (`food:<id>`),
 * jo nga burimi i ruajtur te plani, sepse çdo ruajtje e gatimit ndërron recetën. Një gatim i hequr s'ka recetë.
 */
async function dishesIn(store: LocalStore, items: readonly ShopItem[], catalog: ReadonlyMap<string, ShopItem['listed']>): Promise<Map<string, ShopDish>> {
  const dishes = new Map<string, ShopDish>()
  const queue = items.map((item) => item.food)
  const seen = new Set<string>()
  for (const key of queue) {
    if (seen.has(key) || !key.startsWith('food:')) continue
    seen.add(key)
    const dish = await readDish(store, key.slice('food:'.length))
    // Një gatim pa recetë (V259g) blihet si një artikull.
    if (!dish || dish.lost) continue
    const parts = dish.items.map((part) => ({ food: `food:${part.foodId}`, name: part.name, sourceId: part.sourceId, grams: part.grams, unit: 'gram' as const, unitGrams: 1, listed: catalog.get(part.sourceId ?? '') }))
    dishes.set(key, { totalG: dish.cookedG ?? parts.reduce((sum, part) => sum + part.grams, 0), parts })
    queue.push(...parts.map((part) => part.food))
  }
  return dishes
}

/** `listed`: rreshtat e Listës së Vrullit në telefon, për raftin e ushqimeve të shtuara prej saj; bosh sa ajo ngarkohet. */
export async function shoppingData(store: LocalStore, listed: readonly CatalogFood[] = []): Promise<ShoppingData> {
  const now = store.now()
  // Nga data e kalendarit: pas mesnate dita e ushqimit është ende dje, por blerjet janë për ditët që vijnë.
  const start = localDate(now)
  const schedule = await readSchedule(store)
  const dates = Array.from({ length: SHOPPING_DAYS }, (_, index) => shiftDate(start, index))
  // Çdo ditë ka çelësin e planit të saj: lloji i ditës, ose data kur ajo ditë e javës ka planin e vet (V237c).
  const own = planWeekdays(schedule.plan)
  const week: string[] = []
  const types: DayType[] = []
  const firstOf = new Map<string, string>()
  for (const date of dates) {
    const { dayType } = await dayTypeFor(store, date, schedule.trainingDays)
    const key = own.includes(weekdayOf(date)) ? date : dayType
    types.push(dayType)
    week.push(key)
    if (!firstOf.has(key)) firstOf.set(key, date)
  }
  const catalog = new Map(listed.map((food) => [food.id, { group: food.group, nameEn: food.nameEn }]))
  const plans: Record<string, ShopItem[]> = {}
  for (const [key, date] of firstOf) {
    const day = await nutritionDay(store, date, now)
    plans[key] = day.meals.flatMap((meal) => meal.template.map(({ item }) => ({ food: item.food, name: item.name, sourceId: item.sourceId, grams: item.grams, unit: item.unit, unitGrams: item.unitGrams, listed: catalog.get(item.sourceId ?? '') })))
  }
  const dishes = await dishesIn(store, Object.values(plans).flat(), catalog)
  return {
    lines: shoppingList(plans, week, dishes),
    training: types.filter((type) => type === 'training').length,
    rest: types.filter((type) => type === 'rest').length,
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
