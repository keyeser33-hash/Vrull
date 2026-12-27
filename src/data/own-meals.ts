import { normalize } from '@/catalog/search'
import { macrosFor } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import type { Macros } from '@/nutrition/targets'
import { nutritionDay } from './nutrition'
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

/** I njëjti emër pa dallim shkronjash e diakritikash. Emrat vetëm me emoji ose shenja krahasohen siç janë shkruar. */
export function sameMealName(a: string, b: string): boolean {
  const [first, second] = [normalize(a), normalize(b)]
  return first === '' && second === '' ? a.trim() === b.trim() : first === second
}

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

/**
 * Ushqimet e një vakti të regjistruar si porcione, për t'u ruajtur me emër; pa suplementet, i njëjti ushqim një herë.
 * Regjistrimet janë ato që tregon fleta e vaktit: edhe një "Pas stërvitjes" që në ditë pushimi del te vakti më i afërt.
 */
export async function mealPortions(store: LocalStore, date: string, meal: MealKey): Promise<OwnMealItem[]> {
  const shown = (await nutritionDay(store, date, store.now())).meals.find((slot) => slot.meal === meal)?.entries ?? []
  const grams = new Map<string, number>()
  for (const { id: entryId } of shown) {
    const entry = await store.get('diary_entries', entryId)
    if (!entry?.food_id) continue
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

/** Rreshtat e `recipes` që janë vakte: një gatim (V240) ka gjithmonë peshë totale, një vakt i imi kurrë. */
const mealRecipes = async (store: LocalStore) => (await store.all('recipes')).filter((recipe) => (recipe.total_weight_g ?? null) === null)

/**
 * Vaktet e ruajtura sipas emrit; ushqimet e fshira hiqen dhe një vakt pa asnjë ushqim nuk del. Një emër ka një vakt: kur dy
 * telefona e ruajtën pa rrjet, del ruajtja më e re e tëra, jo bashkimi i të dyjave.
 */
export async function ownMeals(store: LocalStore): Promise<OwnMeal[]> {
  const [recipes, rows, foods] = await Promise.all([mealRecipes(store), store.all('recipe_items'), store.all('foods')])
  const byId = new Map(foods.map((food) => [food.id, food]))
  const meals = recipes
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.id.localeCompare(b.id))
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
  return meals.filter((meal, index) => meals.findIndex((other) => sameMealName(other.name, meal.name)) === index).sort((a, b) => a.name.localeCompare(b.name))
}

/** Rreshtat e vakteve me këtë emër: ai që del te lista, dhe ruajtja e një telefoni tjetër që ai e mbuloi. */
const namesakes = async (store: LocalStore, name: string) => (await mealRecipes(store)).filter((recipe) => sameMealName(String(recipe.name), name))

/** Heq një rresht të `recipes` me ushqimet e tij; kthen rikthimin e të njëjtëve rreshta. */
async function removeRecipe(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const items = await store.where('recipe_items', 'recipe_id', id)
  const rows = [...items.map((row) => ({ table: 'recipe_items' as const, id: row.id })), { table: 'recipes' as const, id }]
  await store.setDeleted(rows, true)
  return () => store.setDeleted(rows, false)
}

/**
 * Ruan vaktin me emrin e dhënë; i njëjti emër zëvendëson atë që ka. Përmbajtja e një rreshti të `recipes` nuk ndryshon
 * kurrë: zëvendësimi është një rresht i ri, që dy telefona pa rrjet të mos i përziejnë ushqimet e tyre te i njëjti vakt.
 * `undo` e heq, ose kthen atë që u zëvendësua. null: pa emër ose pa ushqime.
 */
export async function saveOwnMeal(store: LocalStore, name: string, items: readonly Portion[]): Promise<{ id: string; undo: () => Promise<void> } | null> {
  const clean = name.trim().slice(0, 200)
  if (!clean || items.length === 0) return null
  const shown = (await ownMeals(store)).find((meal) => sameMealName(meal.name, clean))
  const replaced = await namesakes(store, clean)
  const { id } = await store.put('recipes', { name: clean })
  await store.insertMany('recipe_items', items.map((item, position) => ({ recipe_id: id, food_id: item.foodId, grams: Math.round(portionGrams(item) * 10) / 10, position })))
  let restore = async () => {}
  for (const recipe of replaced) {
    const back = await removeRecipe(store, recipe.id)
    if (recipe.id === shown?.id) restore = back
  }
  return {
    id,
    undo: async () => {
      await removeRecipe(store, id)
      await restore()
    },
  }
}

/** Emri i përket një vakti tjetër të ruajtur. */
export const isNameTaken = async (store: LocalStore, id: string, name: string) => (await ownMeals(store)).some((meal) => meal.id !== id && sameMealName(meal.name, name))

/** Ndërron emrin. false, pa asnjë ndryshim: pa emër, ose emri i përket një vakti tjetër (V178c: një emër, një vakt). */
export async function renameOwnMeal(store: LocalStore, id: string, name: string): Promise<boolean> {
  const clean = name.trim().slice(0, 200)
  const recipe = await store.get('recipes', id)
  if (!clean || !recipe || (await isNameTaken(store, id, clean))) return false
  const covered = (await namesakes(store, String(recipe.name))).filter((other) => other.id !== id)
  await store.put('recipes', { id, name: clean })
  for (const other of covered) await removeRecipe(store, other.id)
  return true
}

/** Heq vaktin e ruajtur (ditari nuk preket); kthen "Zhbëj". */
export async function removeOwnMeal(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const recipe = await store.get('recipes', id)
  if (!recipe) return async () => {}
  const covered = (await namesakes(store, String(recipe.name))).filter((other) => other.id !== id)
  const restore = await removeRecipe(store, id)
  for (const other of covered) await removeRecipe(store, other.id)
  return restore
}
