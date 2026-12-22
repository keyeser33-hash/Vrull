import { normalize } from '@/catalog/search'
import { macrosFor } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import type { Macros } from '@/nutrition/targets'
import { isQuickFood, type Portion } from './quick-food'
import type { LocalStore } from './store'
import { isSupplementSource } from './supplements'
import type { LocalRow } from './tables'

// "Vaktet e mia" (V178, SPEC §0.3y): një vakt i regjistruar ruhet me emër ("Sanduiçi im") dhe regjistrohet sërish i tëri
// me një prekje. Rri te `recipes` dhe `recipe_items`; te ditari shkojnë ushqimet një nga një, si te "Si dje", që çdo
// rresht të ndryshohet dhe makrot të mos varen nga vakti i ruajtur.

/** Një ushqim i vaktit të ruajtur: porcioni dhe vlerat për 100 g, që sasia të ndryshojë pa lexuar bazën. */
export interface OwnMealItem extends Portion {
  per100: Macros
}

export interface OwnMeal {
  id: string
  name: string
  items: OwnMealItem[]
  kcal: number
  proteinG: number
}

const sameName = (a: string, b: string) => normalize(a).trim() === normalize(b).trim()

function portion(food: LocalRow, grams: number): OwnMealItem {
  // Makrot e shpejta janë një porcion me vlerat "për 100 g" (`logQuickMacros`): te recipe_items një porcion është 100 g.
  const quick = isQuickFood(food.source_id)
  const per100 = { kcal: Number(food.kcal), proteinG: Number(food.protein_g), carbsG: Number(food.carbs_g), fatG: Number(food.fat_g) }
  const macros = macrosFor(per100, grams)
  return {
    foodId: food.id,
    name: String(food.name),
    sourceId: (food.source_id as string | null | undefined) ?? null,
    grams: quick ? null : grams,
    servings: quick ? grams / 100 : null,
    kcal: Math.round(macros.kcal),
    proteinG: Math.round(macros.proteinG * 10) / 10,
    per100,
  }
}

/** Gramët e një porcioni; një porcion i makrove të shpejta numërohet 100 g. */
export const portionGrams = (item: Portion) => item.grams ?? (item.servings ?? 1) * 100

/** Ushqimet e një vakti të regjistruar si porcione, për t'u ruajtur me emër; pa suplementet, i njëjti ushqim një herë. */
export async function mealPortions(store: LocalStore, date: string, meal: MealKey): Promise<OwnMealItem[]> {
  const entries = (await store.where('diary_entries', 'date', date)).filter((row) => row.meal === meal && row.food_id).sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
  const grams = new Map<string, number>()
  for (const entry of entries) {
    const id = String(entry.food_id)
    const amount = entry.grams === null || entry.grams === undefined ? Number(entry.servings ?? 1) * 100 : Number(entry.grams)
    grams.set(id, (grams.get(id) ?? 0) + amount)
  }
  const items: OwnMealItem[] = []
  for (const [id, amount] of grams) {
    const food = await store.get('foods', id)
    if (food && amount > 0 && !isSupplementSource(food.source_id as string | null)) items.push(portion(food, amount))
  }
  return items
}

/** Vaktet e ruajtura sipas emrit; ushqimet e fshira hiqen dhe një vakt pa asnjë ushqim nuk del. */
export async function ownMeals(store: LocalStore): Promise<OwnMeal[]> {
  const [recipes, rows, foods] = await Promise.all([store.all('recipes'), store.all('recipe_items'), store.all('foods')])
  const byId = new Map(foods.map((food) => [food.id, food]))
  return recipes
    .map((recipe): OwnMeal => {
      const items = rows
        .filter((row) => row.recipe_id === recipe.id)
        .sort((a, b) => Number(a.position) - Number(b.position))
        .flatMap((row) => {
          const food = byId.get(String(row.food_id))
          return food ? [portion(food, Number(row.grams))] : []
        })
      return { id: recipe.id, name: String(recipe.name), items, kcal: items.reduce((sum, item) => sum + item.kcal, 0), proteinG: items.reduce((sum, item) => sum + item.proteinG, 0) }
    })
    .filter((meal) => meal.items.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
}

const itemsOf = async (store: LocalStore, id: string) => (await store.where('recipe_items', 'recipe_id', id)).sort((a, b) => Number(a.position) - Number(b.position))

async function putItems(store: LocalStore, id: string, items: readonly { foodId: string; grams: number }[]) {
  await store.insertMany('recipe_items', items.map((item, position) => ({ recipe_id: id, food_id: item.foodId, grams: Math.round(item.grams * 10) / 10, position })))
}

/**
 * Ruan vaktin me emrin e dhënë; i njëjti emër zëvendëson përmbajtjen e atij që ka. `undo` e heq, ose kthen atë që u
 * zëvendësua. null: pa emër ose pa ushqime.
 */
export async function saveOwnMeal(store: LocalStore, name: string, items: readonly Portion[]): Promise<{ id: string; undo: () => Promise<void> } | null> {
  const clean = name.trim().slice(0, 200)
  if (!clean || items.length === 0) return null
  const existing = (await store.all('recipes')).find((recipe) => sameName(String(recipe.name), clean))
  const before = existing ? await itemsOf(store, existing.id) : []
  const replace = async (id: string, rows: readonly { foodId: string; grams: number }[]) => {
    for (const row of await itemsOf(store, id)) await store.remove('recipe_items', row.id)
    await putItems(store, id, rows)
  }
  const { id } = await store.put('recipes', existing ? { id: existing.id, name: clean } : { name: clean })
  await replace(id, items.map((item) => ({ foodId: item.foodId, grams: portionGrams(item) })))
  return {
    id,
    undo: async () => {
      if (!existing) return void (await removeOwnMeal(store, id))
      await store.put('recipes', { id, name: existing.name })
      await replace(id, before.map((row) => ({ foodId: String(row.food_id), grams: Number(row.grams) })))
    },
  }
}

export async function renameOwnMeal(store: LocalStore, id: string, name: string) {
  const clean = name.trim().slice(0, 200)
  if (clean) await store.put('recipes', { id, name: clean })
}

/** Heq vaktin e ruajtur (ditari nuk preket); kthen "Zhbëj". */
export async function removeOwnMeal(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const recipe = await store.get('recipes', id)
  const rows = await itemsOf(store, id)
  for (const row of rows) await store.remove('recipe_items', row.id)
  await store.remove('recipes', id)
  return async () => {
    if (!recipe) return
    await store.put('recipes', { id, name: recipe.name }, { revive: true })
    await putItems(store, id, rows.map((row) => ({ foodId: String(row.food_id), grams: Number(row.grams) })))
  }
}
