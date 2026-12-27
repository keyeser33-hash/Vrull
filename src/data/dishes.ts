import { dishValues, portionsLeft } from '@/nutrition/dish'
import { dishFibre, fibrePer100 } from '@/nutrition/fibre'
import { foodDate } from '@/nutrition/food-day'
import type { Macros } from '@/nutrition/targets'
import { DISH_PREFIX, dishRecipeId as recipeIdOf } from './dish-source'
import { isRemovedFood, removeFood, writeFood } from './foods'
import { readProfile } from './profile'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Gatimi (V240). Receta rri te `recipes` dhe `recipe_items`; për kërkimin dhe ditarin gatimi është një ushqim i
// përdoruesit me vlera për 100 g, ndaj shënohet, kopjohet dhe numërohet si çdo ushqim (makrot ruhen në çastin e
// shënimit). `dishId` është id-ja e atij ushqimi, që nuk ndryshon. Çdo ruajtje shkruan një recetë të re dhe e tregon
// ushqimin te ajo: dy telefona pa rrjet nuk i përziejnë përbërësit. Një recetë gatimi ka gjithmonë `total_weight_g`
// (e gatuar, ose shuma e përbërësve), ndryshe nga një "Vakt i imi".
// Ajo që kolonat nuk mbajnë rri te `user_settings.reminders['dish:<id e ushqimit>']`, një çelës për gatim, që dy
// telefona të mos mbishkruajnë njëri-tjetrin: kur u gatua së fundi, a u peshua, pesha e tenxheres dhe si ndryshoi
// pesha e përgjithshme. Porcionet e mbetura nuk ruhen: dalin nga ditari, si pjesë e tenxheres që u hëngër.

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
  /** Receta e tanishme; ndryshon me çdo ruajtje. */
  recipeId: string
  name: string
  items: DishItem[]
  cookedG: number | null
  potG: number | null
  servings: number | null
  /** Porcionet që mbeten nga gatimi i fundit; null kur gatimi s'ka porcione. */
  left: number | null
  /**
   * Receta mungon: vlerat që i mbetën ushqimit. `waiting`: s'ka ardhur ende nga telefoni tjetër; pa të, e fshiu një
   * telefon me version të vjetër (V259g).
   */
  lost?: { per100: Macros; portionG: number | null; waiting: boolean }
}

interface Meta {
  /** Nga kur numërohen porcionet e ngrëna. */
  since: string
  weighed: boolean
  pot: number | null
  /**
   * [nga kur, pesha e përgjithshme, receta e saj]: një regjistrim pjesëtohet me peshën që vlente kur u shënua. Receta
   * mungon te gatimet e ruajtura para V264e.
   */
  totals: [string, number, string?][]
  /** "Gatuaje sërish" u shtyp: një ditë para tij i përket tenxheres së vjetër. */
  again?: boolean
}

const round1 = (value: number) => Math.round(value * 10) / 10
const per100 = (row: LocalRow): Macros => ({ kcal: Number(row.kcal), proteinG: Number(row.protein_g), carbsG: Number(row.carbs_g), fatG: Number(row.fat_g) })
const metaKey = (foodId: string) => `${DISH_PREFIX}${foodId}`

async function readMeta(store: LocalStore): Promise<(foodId: string) => Meta | undefined> {
  const reminders = ((await settingsRow(store))?.reminders ?? {}) as Record<string, unknown>
  return (foodId) => {
    const meta = reminders[metaKey(foodId)] as Meta | undefined
    return meta && typeof meta.since === 'string' && Array.isArray(meta.totals) ? meta : undefined
  }
}

async function writeMeta(store: LocalStore, foodId: string, meta: Meta) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [metaKey(foodId)]: { ...meta } })
}

interface Eaten {
  entries: readonly LocalRow[]
  wakeTime: string
}

const readEaten = async (store: LocalStore): Promise<Eaten> => {
  const [entries, profile] = await Promise.all([store.all('diary_entries'), readProfile(store)])
  return { entries, wakeTime: profile.wakeTime }
}

/** Sa mbetet; pa shënim, numërohet nga krijimi i ushqimit me peshën e tanishme. */
function leftOf(food: LocalRow, recipe: LocalRow, meta: Meta | undefined, { entries, wakeTime }: Eaten): number | null {
  const servings = Number(recipe.servings ?? 0)
  const total = Number(recipe.total_weight_g ?? 0)
  if (!(servings > 0) || !(total > 0)) return null
  // Pesha e fundit e një recete tjetër (telefoni tjetër e ndryshoi gatimin, V264e) nuk vlen: vlen ajo e recetës.
  const last = meta?.totals.at(-1)
  const stale = last?.[2] !== undefined && last[2] !== recipe.id
  const since = Date.parse(meta?.since ?? String(food.created_at))
  const firstDay = meta?.again ? foodDate(new Date(since), wakeTime) : ''
  let share = 0
  for (const entry of entries) {
    const at = Date.parse(String(entry.logged_at))
    if (entry.food_id !== food.id || !(at >= since) || String(entry.date) < firstDay) continue
    const then = meta?.totals.findLast(([from]) => Date.parse(from) <= at) ?? meta?.totals[0]
    share += Number(entry.grams ?? 0) / (stale && then === last ? total : (then?.[1] ?? total))
  }
  return portionsLeft(servings, share)
}

export async function readDish(store: LocalStore, id: string): Promise<Dish | null> {
  const food = await store.get('foods', id)
  const recipeId = recipeIdOf(food?.source_id)
  if (!food || !recipeId || isRemovedFood(food.source_id)) return null
  const recipe = await store.get('recipes', recipeId)
  if (!recipe) {
    // E humbur vetëm kur fshirja ka ardhur. Ushqimet dërgohen para recetave: pa rreshtin, receta mund të jetë ende rrugës,
    // sado sinkronizime të ketë bërë ky telefon.
    const waiting = (await store.get('recipes', recipeId, { deleted: true })) === undefined
    const portionG = food.serving_g === null || food.serving_g === undefined ? null : Number(food.serving_g)
    return { id, recipeId, name: String(food.name), items: [], cookedG: null, potG: null, servings: null, left: null, lost: { per100: per100(food), portionG, waiting } }
  }
  const [rows, eaten, metaOf] = await Promise.all([store.where('recipe_items', 'recipe_id', recipeId), readEaten(store), readMeta(store)])
  const meta = metaOf(id)
  const items: DishItem[] = []
  for (const row of [...rows].sort((a, b) => Number(a.position) - Number(b.position))) {
    const ingredient = await store.get('foods', String(row.food_id))
    if (ingredient) items.push({ foodId: ingredient.id, name: String(ingredient.name), sourceId: (ingredient.source_id as string | null | undefined) ?? null, grams: Number(row.grams), per100: per100(ingredient) })
  }
  const servings = recipe.servings === null || recipe.servings === undefined ? null : Number(recipe.servings)
  return {
    id,
    recipeId,
    name: String(food.name),
    items,
    // Pa shënim (p.sh. u mbivendos nga një telefon tjetër): pesha e barabartë me shumën do të thotë se s'u peshua.
    cookedG: (meta ? meta.weighed : Math.abs(Number(recipe.total_weight_g) - items.reduce((sum, item) => sum + item.grams, 0)) > 0.05) ? Number(recipe.total_weight_g) : null,
    potG: meta?.pot ?? null,
    servings,
    left: leftOf(food, recipe, meta, eaten),
  }
}

/** Gatimet me porcione: sa mbeten, për rreshtat e kërkimit. */
export async function dishSummaries(store: LocalStore): Promise<Map<string, { left: number; servings: number }>> {
  const [foods, recipes, eaten, metaOf] = await Promise.all([store.all('foods'), store.all('recipes'), readEaten(store), readMeta(store)])
  const byId = new Map(recipes.map((row) => [row.id, row]))
  const result = new Map<string, { left: number; servings: number }>()
  for (const food of foods) {
    const recipe = byId.get(recipeIdOf(food.source_id) ?? '')
    if (!recipe || isRemovedFood(food.source_id)) continue
    const left = leftOf(food, recipe, metaOf(food.id), eaten)
    if (left !== null) result.set(food.id, { left, servings: Number(recipe.servings) })
  }
  return result
}

/** Një përbërës i draftit nuk është më në telefon (p.sh. drafti i mbijetoi të dhënave). */
export class MissingIngredientError extends Error {
  readonly foodIds: readonly string[]
  constructor(foodIds: readonly string[]) {
    super('Përbërës që nuk gjendet.')
    this.foodIds = foodIds
  }
}

/** Ruan gatimin; kthen id-në e ushqimit të tij. `portionText` është etiketa "1 porcion" në gjuhën e tanishme. */
export async function saveDish(store: LocalStore, input: DishInput, portionText: string): Promise<string> {
  const foodsById = new Map((await store.all('foods')).map((row) => [row.id, row]))
  const missing = input.items.filter((item) => !foodsById.has(item.foodId))
  if (missing.length > 0) throw new MissingIngredientError(missing.map((item) => item.foodId))
  const items = input.items.map((item) => ({ ...item, grams: round1(item.grams), per100: per100(foodsById.get(item.foodId)!) }))
  const servings = input.servings === null ? null : Math.round(input.servings * 100) / 100
  const values = dishValues(items, input.cookedG, servings)!
  const name = input.name.trim().slice(0, 200)
  const before = input.id ? await store.get('foods', input.id) : undefined
  const oldRecipe = recipeIdOf(before?.source_id)
  const oldTotal = oldRecipe ? (await store.get('recipes', oldRecipe))?.total_weight_g : undefined
  const { id: recipeId } = await store.put('recipes', { name, total_weight_g: round1(values.totalG), servings })
  await store.insertMany('recipe_items', items.map((item, position) => ({ recipe_id: recipeId, food_id: item.foodId, grams: item.grams, position })))
  const servingG = values.portionG === null ? null : round1(values.portionG)
  // I preferuari me një porcion ndjek porcionin e ri.
  const favorite = before && before.favorite_g !== null && before.favorite_g !== undefined && Number(before.favorite_g) === Number(before.serving_g) && servingG !== null ? { favorite_g: servingG } : {}
  const written = {
    source: 'custom',
    source_id: `${DISH_PREFIX}${recipeId}`,
    name,
    brand: null,
    kcal: round1(values.per100.kcal),
    protein_g: round1(values.per100.proteinG),
    carbs_g: round1(values.per100.carbsG),
    fat_g: round1(values.per100.fatG),
    // Gjithmonë i shkruar, që një gatim i ndryshuar të mos mbajë fibrën e vjetër.
    fiber_g: dishFibre(items.map((item) => ({ per100: fibrePer100(foodsById.get(item.foodId)), grams: item.grams })), values.totalG),
    serving_g: servingG,
    serving_label: servingG === null ? null : portionText,
    ...favorite,
  }
  const id = before ? await writeFood(store, before, written) : (await store.put('foods', { id: input.id, ...written })).id
  const createdAt = String(before?.created_at ?? (await store.get('foods', id))!.created_at)
  if (oldRecipe) await removeRecipe(store, oldRecipe)
  const meta = (await readMeta(store))(id)
  const since = meta?.since ?? createdAt
  const total = round1(values.totalG)
  let totals: Meta['totals'] = meta?.totals ?? [[since, Number(oldTotal ?? total), oldRecipe ?? recipeId]]
  // Pesha e fundit e një recete tjetër nga ajo që zëvendësohet (V264e) ndreqet me të vërtetën para se të shtohet e reja.
  const last = totals.at(-1)
  if (last?.[2] !== undefined && oldTotal !== undefined && oldTotal !== null && last[2] !== oldRecipe) totals = [...totals.slice(0, -1), [last[0], Number(oldTotal), oldRecipe!]]
  await writeMeta(store, id, {
    ...meta,
    since,
    weighed: input.cookedG !== null,
    pot: input.cookedG === null ? null : input.potG,
    totals: totals.at(-1)?.[1] === total ? totals : [...totals, [store.now().toISOString(), total, recipeId]],
  })
  return id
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
  const dish = await readDish(store, id)
  if (!dish) return
  const total = Number((await store.get('recipes', dish.recipeId))?.total_weight_g)
  const since = store.now().toISOString()
  await writeMeta(store, id, { since, weighed: dish.cookedG !== null, pot: dish.potG, totals: [[since, total, dish.recipeId]], again: true })
}

/**
 * Gatimi që humbi recetën (V259g) bëhet ushqim yti me po ato vlera e porcion: ndryshohet, hiqet dhe shënohet si çdo
 * ushqim, dhe ditët e shkuara mbeten te i njëjti ushqim.
 */
export async function keepAsFood(store: LocalStore, id: string): Promise<void> {
  await store.put('foods', { id, source_id: null })
}

/** Heq gatimin nga kërkimi; ditari mban emrin dhe makrot. Kthen "Zhbëj". */
export async function removeDish(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const recipeId = recipeIdOf((await store.get('foods', id))?.source_id)
  // Një recetë që mungon nuk preket: "Zhbëj" do ta ringjallte bosh.
  const recipe = recipeId ? await store.get('recipes', recipeId) : undefined
  const back = await removeFood(store, id)
  const restore = recipe ? await removeRecipe(store, recipe.id) : async () => {}
  return async () => {
    await restore()
    await back()
  }
}
