import { localDate, shiftDate } from '@/lib/calendar'
import type { MealKey } from '@/nutrition/meals'
import { sameMealOn } from './meal-move'
import { dayTypeFor, type NutritionDay, nutritionDay, saveTargets } from './nutrition'
import { readProfile } from './profile'
import type { LocalStore } from './store'
import { isSupplementSource, mealPowder } from './supplements'

// Kopjimi i një dite (V237b): ushqimet e një dite të shkuar shtohen te sot, vakt për vakt. Kopjohen vlerat e
// regjistruara (gramë ose porcione dhe makrot e tyre), jo ushqimi siç është sot. Uji (tabelë tjetër) dhe suplementet
// nuk kopjohen; vaktet e sotme nuk zëvendësohen; "Zhbëj" heq vetëm rreshtat e kopjuar.

/** Sa ditë prapa ofrohen për kopjim. */
export const COPY_DAYS = 28

export interface CopySource {
  date: string
  meals: number
  kcal: number
}

export interface CopyMeal {
  meal: MealKey
  minutes: number
  /** Id-të e regjistrimeve që kopjohen (pa suplementet). */
  entries: string[]
  /** Emrat si ruhen, me burimin, për t'i përkthyer në ekran. */
  foods: { name: string | null; sourceId: string | null }[]
  kcal: number
  /** Vakti i ditës ku kopjohet ka tashmë ushqime (pa suplementet): në fletë nis i pazgjedhur. */
  loggedToday: boolean
}

/** Ditët e shkuara (para `today`) me ushqime të kopjueshme, nga më e reja. */
export async function copySources(store: LocalStore, today: string): Promise<CopySource[]> {
  const [entries, foods] = await Promise.all([store.all('diary_entries'), store.all('foods')])
  const supplements = new Set(foods.filter((food) => isSupplementSource(food.source_id as string | null)).map((food) => food.id))
  const from = shiftDate(today, -COPY_DAYS)
  const days = new Map<string, { meals: Set<string>; kcal: number }>()
  for (const row of entries) {
    const date = String(row.date)
    if (date >= today || date < from || supplements.has(String(row.food_id))) continue
    const day = days.get(date) ?? { meals: new Set<string>(), kcal: 0 }
    day.meals.add(String(row.meal))
    day.kcal += Number(row.kcal ?? 0)
    days.set(date, day)
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([date, day]) => ({ date, meals: day.meals.size, kcal: Math.round(day.kcal) }))
}

/** Vaktet e një dite me ushqime, siç i tregon Ushqimi (një regjistrim pa vakt atë ditë rri te më i afërti). */
export async function copyMeals(store: LocalStore, date: string, to?: string): Promise<{ day: NutritionDay; meals: CopyMeal[] }> {
  const day = await nutritionDay(store, date, store.now())
  const target = to === undefined ? null : await nutritionDay(store, to, store.now())
  const logged = new Set(target?.meals.filter((slot) => slot.entries.some((entry) => !isSupplementSource(entry.sourceId))).map((slot) => slot.meal))
  const found = day.meals.flatMap((slot) => {
    const entries = slot.entries.filter((entry) => !isSupplementSource(entry.sourceId))
    if (entries.length === 0) return []
    return [
      {
        meal: slot.meal,
        minutes: slot.minutes,
        entries: entries.map((entry) => entry.id),
        foods: entries.map((entry) => ({ name: entry.name, sourceId: entry.sourceId })),
        kcal: Math.round(entries.reduce((sum, entry) => sum + entry.kcal, 0)),
      },
    ]
  })
  const meals = await Promise.all(found.map(async (meal) => ({ ...meal, loggedToday: to !== undefined && logged.has(await sameMealOn(store, to, meal)) })))
  return { day, meals }
}

export async function copyDay(store: LocalStore, from: string, to: string, chosen: readonly MealKey[]): Promise<{ meals: number; kcal: number; undo: () => Promise<void> }> {
  const { meals } = await copyMeals(store, from)
  const foods = new Map((await store.all('foods')).map((food) => [food.id, food]))
  const loggedAt = store.now().getTime()
  const rows: Record<string, unknown>[] = []
  let copied = 0
  for (const source of meals) {
    if (!chosen.includes(source.meal)) continue
    const meal = await sameMealOn(store, to, source)
    // Si "Si në plan" (V39): kur proteina e vaktit është shënuar "E mora", pluhuri i planit nuk numërohet dy herë.
    const powderTaken = (await mealPowder(store, to, meal)).supplement
    const before = rows.length
    for (const id of source.entries) {
      const row = await store.get('diary_entries', id)
      if (!row || (powderTaken && foods.get(String(row.food_id))?.source_id === 'jim:protein')) continue
      rows.push({
        date: to,
        meal,
        food_id: row.food_id,
        grams: row.grams ?? null,
        servings: row.servings ?? null,
        kcal: row.kcal,
        protein_g: row.protein_g,
        carbs_g: row.carbs_g,
        fat_g: row.fat_g,
        logged_at: new Date(loggedAt + rows.length).toISOString(),
      })
    }
    if (rows.length > before) copied += 1
  }
  if (rows.length === 0) return { meals: 0, kcal: 0, undo: async () => {} }
  const { trainingDays } = await readProfile(store)
  await saveTargets(store, to, (await dayTypeFor(store, to, trainingDays)).dayType, false)
  const written = await store.insertMany('diary_entries', rows)
  return {
    meals: copied,
    kcal: Math.round(rows.reduce((sum, row) => sum + Number(row.kcal ?? 0), 0)),
    undo: () => store.setDeleted(written.map((row) => ({ table: 'diary_entries' as const, id: row.id })), true),
  }
}

/**
 * Data që fleta e kopjimit duhet të thotë (V260b): pas mesnate vaktet shkojnë te dita e ushqimit, që s'është "sot" e
 * kalendarit (V46). Null kur "sot" është e vërtetë.
 */
export const copyTargetDate = (store: LocalStore, today: string): string | null => (today === localDate(store.now()) ? null : today)
