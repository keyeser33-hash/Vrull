import { portionsLeft, dishValues } from '@/nutrition/dish'
import type { Macros } from '@/nutrition/targets'
import { DISH_PREFIX, isDishFood } from './dish-source'
import { isRemovedFood, removeFood } from './foods'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Gatimi (V240). Receta rri te `recipes` dhe `recipe_items`; për kërkimin dhe ditarin gatimi është një ushqim i
// përdoruesit me vlera për 100 g, ndaj shënohet, kopjohet dhe numërohet si çdo ushqim (makrot ruhen në çastin e
// shënimit). `dishId` është id-ja e atij ushqimi, që nuk ndryshon. Çdo ruajtje shkruan një recetë të re dhe e tregon
// ushqimin te ajo: dy telefona pa rrjet nuk i përziejnë përbërësit. Një recetë gatimi ka gjithmonë `total_weight_g`
// (e gatuar, ose shuma e përbërësve), ndryshe nga një "Vakt i imi".
// Ajo që kolonat nuk mbajnë rri te `user_settings.reminders.dishes`: kur u gatua së fundi ("Gatuaje sërish"), a u
// peshua dhe pesha e tenxheres. Porcionet e mbetura nuk ruhen: dalin nga ditari.

const KEY = 'dishes'

export interface DishInput {
  /** Gatimi që ndryshohet; pa të krijohet i ri. */
  id?: string
  name: string
  items: readonly { foodId: string; grams: number }[]
  /** Pesha e gjellës së gatuar, pa tenxheren; null kur nuk u peshua. */
  cookedG: number | null
  potG: number | null
  servings: number | null
}

export interface DishItem {
  foodId: string
  name: string
  sourceId: string | null
  grams: number
  per100: Macros
}

export interface Dish {
  id: string
  name: string
  items: DishItem[]
  cookedG: number | null
  potG: number | null
  servings: number | null
  /** Porcionet që mbeten nga gatimi i fundit; null kur gatimi s'ka porcione. */
  left: number | null
}

interface Meta {
  food: string
  since: string
  weighed: boolean
  pot: number | null
}

const round1 = (value: number) => Math.round(value * 10) / 10
const per100 = (row: LocalRow): Macros => ({ kcal: Number(row.kcal), proteinG: Number(row.protein_g), carbsG: Number(row.carbs_g), fatG: Number(row.fat_g) })

async function readMeta(store: LocalStore): Promise<Meta[]> {
  const value = ((await settingsRow(store))?.reminders as Record<string, unknown> | null | undefined)?.[KEY]
  return Array.isArray(value) ? (value as Meta[]).filter((entry) => !!entry && typeof entry.food === 'string') : []
}

async function writeMeta(store: LocalStore, meta: Meta) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => {
    const list = Array.isArray(current[KEY]) ? (current[KEY] as unknown as Meta[]) : []
    return { [KEY]: [...list.filter((entry) => entry.food !== meta.food), { ...meta }] }
  })
}

const recipeIdOf = (sourceId: unknown) => (isDishFood(sourceId) ? String(sourceId).slice(DISH_PREFIX.length).split('#')[0] : null)

/** Gramët e ngrënë të gatimit që nga gatimi i fundit. */
const eatenSince = (entries: readonly LocalRow[], foodId: string, since: string) =>
  entries.reduce((sum, entry) => (entry.food_id === foodId && Date.parse(String(entry.logged_at)) >= Date.parse(since) ? sum + Number(entry.grams ?? 0) : sum), 0)

/** Sa mbetet; "since" bie te krijimi i ushqimit kur gatimi s'ka ende shënim. */
function leftOf(food: LocalRow, servings: number | null, meta: Meta | undefined, entries: readonly LocalRow[]): number | null {
  const portion = Number(food.serving_g ?? 0)
  return servings && portion > 0 ? portionsLeft(servings, portion, eatenSince(entries, food.id, meta?.since ?? String(food.created_at))) : null
}

export async function readDish(store: LocalStore, id: string): Promise<Dish | null> {
  const food = await store.get('foods', id)
  const recipeId = recipeIdOf(food?.source_id)
  if (!food || !recipeId || isRemovedFood(food.source_id)) return null
  const recipe = await store.get('recipes', recipeId)
  if (!recipe) return null
  const [rows, entries, metas] = await Promise.all([store.where('recipe_items', 'recipe_id', recipeId), store.all('diary_entries'), readMeta(store)])
  const meta = metas.find((entry) => entry.food === id)
  const items: DishItem[] = []
  for (const row of [...rows].sort((a, b) => Number(a.position) - Number(b.position))) {
    const ingredient = await store.get('foods', String(row.food_id))
    if (ingredient) items.push({ foodId: ingredient.id, name: String(ingredient.name), sourceId: (ingredient.source_id as string | null | undefined) ?? null, grams: Number(row.grams), per100: per100(ingredient) })
  }
  const servings = recipe.servings === null || recipe.servings === undefined ? null : Number(recipe.servings)
  return {
    id,
    name: String(food.name),
    items,
    // Pa shënim (p.sh. u mbivendos nga një telefon tjetër): pesha e barabartë me shumën do të thotë se s'u peshua.
    cookedG: (meta ? meta.weighed : Math.abs(Number(recipe.total_weight_g) - items.reduce((sum, item) => sum + item.grams, 0)) > 0.05) ? Number(recipe.total_weight_g) : null,
    potG: meta?.pot ?? null,
    servings,
    left: leftOf(food, servings, meta, entries),
  }
}

/** Gatimet me porcione: sa mbeten, për rreshtat e kërkimit. */
export async function dishSummaries(store: LocalStore): Promise<Map<string, { left: number; servings: number }>> {
  const [foods, recipes, entries, metas] = await Promise.all([store.all('foods'), store.all('recipes'), store.all('diary_entries'), readMeta(store)])
  const byId = new Map(recipes.map((row) => [row.id, row]))
  const result = new Map<string, { left: number; servings: number }>()
  for (const food of foods) {
    const recipe = byId.get(recipeIdOf(food.source_id) ?? '')
    if (!recipe || isRemovedFood(food.source_id) || recipe.servings === null || recipe.servings === undefined) continue
    const servings = Number(recipe.servings)
    const left = leftOf(food, servings, metas.find((entry) => entry.food === food.id), entries)
    if (left !== null) result.set(food.id, { left, servings })
  }
  return result
}

/** Ruan gatimin; kthen id-në e ushqimit të tij. `portionText` është etiketa "1 porcion" në gjuhën e tanishme. */
export async function saveDish(store: LocalStore, input: DishInput, portionText: string): Promise<string> {
  const foodsById = new Map((await store.all('foods')).map((row) => [row.id, row]))
  const items = input.items.filter((item) => foodsById.has(item.foodId)).map((item) => ({ ...item, grams: round1(item.grams), per100: per100(foodsById.get(item.foodId)!) }))
  const servings = input.servings === null ? null : Math.round(input.servings * 100) / 100
  const values = dishValues(items, input.cookedG, servings)!
  const name = input.name.trim().slice(0, 200)
  const before = input.id ? await store.get('foods', input.id) : undefined
  const oldRecipe = recipeIdOf(before?.source_id)
  const { id: recipeId } = await store.put('recipes', { name, total_weight_g: round1(values.totalG), servings })
  await store.insertMany('recipe_items', items.map((item, position) => ({ recipe_id: recipeId, food_id: item.foodId, grams: item.grams, position })))
  const servingG = values.portionG === null ? null : round1(values.portionG)
  // I preferuari me një porcion ndjek porcionin e ri.
  const favorite = before && before.favorite_g !== null && before.favorite_g !== undefined && Number(before.favorite_g) === Number(before.serving_g) && servingG !== null ? { favorite_g: servingG } : {}
  const food = await store.put('foods', {
    id: before?.id,
    source: 'custom',
    source_id: `${DISH_PREFIX}${recipeId}`,
    name,
    brand: null,
    kcal: round1(values.per100.kcal),
    protein_g: round1(values.per100.proteinG),
    carbs_g: round1(values.per100.carbsG),
    fat_g: round1(values.per100.fatG),
    serving_g: servingG,
    serving_label: servingG === null ? null : portionText,
    ...favorite,
  })
  if (oldRecipe) await removeRecipe(store, oldRecipe)
  const meta = (await readMeta(store)).find((entry) => entry.food === food.id)
  await writeMeta(store, { food: food.id, since: meta?.since ?? String(before?.created_at ?? food.created_at), weighed: input.cookedG !== null, pot: input.cookedG === null ? null : input.potG })
  return food.id
}

/** Fshin recetën me përbërësit; kthen rikthimin. */
async function removeRecipe(store: LocalStore, recipeId: string): Promise<() => Promise<void>> {
  const items = await store.where('recipe_items', 'recipe_id', recipeId)
  const rows = [...items.map((row) => ({ table: 'recipe_items' as const, id: row.id })), { table: 'recipes' as const, id: recipeId }]
  await store.setDeleted(rows, true)
  return () => store.setDeleted(rows, false)
}

/** "Gatuaje sërish": porcionet numërohen nga tani. */
export async function cookAgain(store: LocalStore, id: string): Promise<void> {
  const meta = (await readMeta(store)).find((entry) => entry.food === id)
  const dish = await readDish(store, id)
  if (!dish) return
  await writeMeta(store, { food: id, weighed: dish.cookedG !== null, pot: meta?.pot ?? null, since: store.now().toISOString() })
}

/** Heq gatimin nga kërkimi; ditari mban emrin dhe makrot. Kthen "Zhbëj". */
export async function removeDish(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const recipeId = recipeIdOf((await store.get('foods', id))?.source_id)
  const back = await removeFood(store, id)
  const restore = recipeId ? await removeRecipe(store, recipeId) : async () => {}
  return async () => {
    await restore()
    await back()
  }
}
