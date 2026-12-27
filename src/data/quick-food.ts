import { createCustomFood, isRemovedFood } from './foods'
import { logFood, logServing } from './nutrition'
import type { LocalStore } from './store'
import { isSupplementSource } from './supplements'
import type { LocalRow } from './tables'
import { macrosFor } from '@/nutrition/jim'
import { shiftDate } from '@/lib/calendar'
import type { MealKey } from '@/nutrition/meals'
import type { Macros } from '@/nutrition/targets'

// Ushqimi më i shpejtë (V2-E2-16; SPEC §9 "Ushqimi më i shpejtë"; bordet V22-Vakti-Shpejt, V22-Makrot):
// "Si dje" kopjon vaktin e djeshëm me të njëjtin emër, të fundit dhe të preferuarat regjistrohen me
// porcionin e tyre me një prekje, makrot e shpejta ruajnë një porcion pa gramë. Gjithçka pa internet.

/** Një porcion gati për një prekje: me gramë, ose një porcion pa gramë (makrot e shpejta). */
export interface Portion {
  foodId: string
  name: string
  sourceId: string | null
  grams: number | null
  servings: number | null
  kcal: number
  proteinG: number
}

const previousDate = (date: string) => shiftDate(date, -1)
const per100 = (food: LocalRow): Macros => ({ kcal: Number(food.kcal), proteinG: Number(food.protein_g), carbsG: Number(food.carbs_g), fatG: Number(food.fat_g) })
const byLogged = (a: LocalRow, b: LocalRow) => String(a.logged_at).localeCompare(String(b.logged_at))
/** Ushqimi i një suplementi (pluhuri që numërohet te ushqimi) regjistrohet nga suplementet, jo nga këtu. */
const isFoodRow = (food: LocalRow | undefined): food is LocalRow => !!food && !isSupplementSource(food.source_id as string | null)

/** Porcioni i një regjistrimi të mëparshëm, me vlerat e sotme të ushqimit: rreshti tregon atë që shton "+" (V259c). */
function portionOf(entry: LocalRow, food: LocalRow): Portion {
  const byGrams = entry.grams !== null && entry.grams !== undefined
  const servings = byGrams ? null : Number(entry.servings ?? 1)
  const value = per100(food)
  const macros = byGrams ? macrosFor(value, Number(entry.grams)) : { kcal: value.kcal * servings!, proteinG: value.proteinG * servings! }
  return {
    foodId: food.id,
    name: String(food.name),
    sourceId: (food.source_id as string | null | undefined) ?? null,
    grams: byGrams ? Number(entry.grams) : null,
    servings,
    kcal: Math.round(macros.kcal * 10) / 10,
    proteinG: Math.round(macros.proteinG * 10) / 10,
  }
}

/** Porcionet e një vakti në një nga ditët e dhëna, sipas radhës së regjistrimit; pa suplementet. */
const itemsOf = (entries: readonly LocalRow[], foods: ReadonlyMap<string, LocalRow>, meal: MealKey): Portion[] =>
  entries
    .filter((entry) => entry.meal === meal && entry.food_id)
    .sort(byLogged)
    .flatMap((entry) => {
      const food = foods.get(String(entry.food_id))
      return isFoodRow(food) ? [portionOf(entry, food)] : []
    })
const kcalOf = (items: readonly Portion[]) => items.reduce((sum, item) => sum + item.kcal, 0)

/** Vakti i djeshëm me të njëjtin emër: artikujt dhe kaloritë; null kur dje ky vakt ishte bosh. */
export async function yesterdayMeal(store: LocalStore, date: string, meal: MealKey): Promise<{ items: Portion[]; kcal: number } | null> {
  const [entries, foods] = await Promise.all([store.where('diary_entries', 'date', previousDate(date)), store.all('foods')])
  const items = itemsOf(entries, new Map(foods.map((food) => [food.id, food])), meal)
  return items.length === 0 ? null : { items, kcal: kcalOf(items) }
}

/** Sa ditë prapa kërkohet "Si më parë". */
const LAST_MEAL_DAYS = 28

/**
 * Hera e fundit që u shënua ky vakt para kësaj dite (V179): dje kur ka, përndryshe dita më e afërt e 4 javëve të
 * fundit. Një fundjavë pa mëngjes nuk e fsheh mëngjesin e së premtes.
 */
export async function lastMeal(store: LocalStore, date: string, meal: MealKey): Promise<{ date: string; items: Portion[]; kcal: number } | null> {
  const [entries, foods] = await Promise.all([store.all('diary_entries'), store.all('foods')])
  const byId = new Map(foods.map((food) => [food.id, food]))
  const from = shiftDate(date, -LAST_MEAL_DAYS)
  const days = [...new Set(entries.filter((entry) => entry.meal === meal && String(entry.date) < date && String(entry.date) >= from).map((entry) => String(entry.date)))].sort().reverse()
  for (const day of days) {
    const items = itemsOf(entries.filter((entry) => entry.date === day), byId, meal)
    if (items.length > 0) return { date: day, items, kcal: kcalOf(items) }
  }
  return null
}

/** Porcionet e gatshme te vakti: "Si më parë" dhe "Vaktet e mia". */
export async function logPortions(store: LocalStore, date: string, meal: MealKey, items: readonly Portion[]) {
  for (const portion of items) await logPortion(store, { date, meal, portion })
}

/** "Si dje": i njëjti vakt i djeshëm sot, me porcionet e tij. Kthen sa artikuj u regjistruan. */
export async function copyYesterdayMeal(store: LocalStore, date: string, meal: MealKey): Promise<number> {
  const yesterday = await yesterdayMeal(store, date, meal)
  if (!yesterday) return 0
  await logPortions(store, date, meal, yesterday.items)
  return yesterday.items.length
}

/** Të fundit: ushqimet e regjistruara së fundi, secili me porcionin e fundit (pa suplementet). */
export async function recentPortions(store: LocalStore, limit = 5): Promise<Portion[]> {
  const [entries, foods] = await Promise.all([store.all('diary_entries'), store.all('foods')])
  const byId = new Map(foods.map((food) => [food.id, food]))
  const seen = new Set<string>()
  const result: Portion[] = []
  for (const entry of [...entries].sort(byLogged).reverse()) {
    const food = byId.get(String(entry.food_id))
    if (!isFoodRow(food) || seen.has(food.id) || isRemovedFood(food.source_id)) continue
    seen.add(food.id)
    result.push(portionOf(entry, food))
    if (result.length === limit) break
  }
  return result
}

/** Të preferuarat: ushqimet me `favorite_g`; makrot e shpejta (`source_id` "quick") janë një porcion. */
export async function favoriteFoods(store: LocalStore): Promise<Portion[]> {
  return (await store.all('foods'))
    .filter((food) => food.favorite_g !== null && food.favorite_g !== undefined && Number(food.favorite_g) > 0 && !isRemovedFood(food.source_id))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((food) => {
      const quick = isQuickFood(food.source_id)
      const grams = quick ? null : Number(food.favorite_g)
      const macros = quick ? per100(food) : macrosFor(per100(food), grams!)
      return { foodId: food.id, name: String(food.name), sourceId: (food.source_id as string | null | undefined) ?? null, grams, servings: quick ? 1 : null, kcal: Math.round(macros.kcal), proteinG: Math.round(macros.proteinG * 10) / 10 }
    })
}

/** Shton ose heq një ushqim nga të preferuarat; porcioni është ai që regjistrohet me një prekje. */
export async function setFavorite(store: LocalStore, foodId: string, grams: number | null) {
  await store.put('foods', { id: foodId, favorite_g: grams })
}

/** Një prekje: porcioni i të fundit ose i të preferuarit te vakti. */
export async function logPortion(store: LocalStore, input: { date: string; meal: MealKey; portion: Portion }) {
  const { portion } = input
  if (portion.grams !== null) {
    await logFood(store, { date: input.date, meal: input.meal, foodId: portion.foodId, grams: portion.grams })
    return
  }
  const food = await store.get('foods', portion.foodId)
  if (!food) return
  await logServing(store, { date: input.date, meal: input.meal, foodId: portion.foodId, servings: portion.servings ?? 1, macros: per100(food) })
}

/**
 * Ushqimi i makrove të shpejta: një porcion, vlerat e tij ruhen si "për 100 g" me `serving_g` 100. `source_id`
 * "quick:<id>", i veçantë për çdo rresht (serveri: foods_source_unique).
 */
const QUICK = 'quick:'
export const isQuickFood = (sourceId: unknown) => typeof sourceId === 'string' && sourceId.startsWith(QUICK)

export interface QuickMacros {
  kcal: number | null
  proteinG: number
  carbsG: number
  fatG: number
}

/** Kaloritë e shkruara ruhen; pa to, 4·P + 4·K + 9·Y (SPEC §9). `fromMacros` për rreshtin që krahason. */
export function quickMacrosKcal(input: QuickMacros): { kcal: number; fromMacros: number } {
  const fromMacros = Math.round(4 * input.proteinG + 4 * input.carbsG + 9 * input.fatG)
  return { kcal: input.kcal ?? fromMacros, fromMacros }
}

/** Makrot e shpejta te vakti (bordi V22-Makrot): një porcion me emrin e dhënë, i preferuar kur kërkohet. */
export async function logQuickMacros(store: LocalStore, input: QuickMacros & { date: string; meal: MealKey; name: string; favorite: boolean }) {
  const { kcal } = quickMacrosKcal(input)
  const macros = { kcal, proteinG: input.proteinG, carbsG: input.carbsG, fatG: input.fatG }
  const foodId = await createCustomFood(store, { name: input.name, ...macros, servingG: 100 })
  await store.put('foods', { id: foodId, source_id: `${QUICK}${foodId}`, favorite_g: input.favorite ? 100 : null })
  await logServing(store, { date: input.date, meal: input.meal, foodId, servings: 1, macros })
  return foodId
}
