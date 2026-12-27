import type { ExternalFood } from '@/nutrition/off'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { catalogSavedName, type CatalogLanguage } from '@/catalog/names'
import { commonPortion } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { currentI18n } from '@/i18n'
import { numberOrNull } from '@/lib/number'
import { dishRecipeId, isDishFood, isRemovedFood, REMOVED_MARK } from './dish-source'
import { isQuickFood } from './quick-food'
import { isSupplementSource } from './supplements'
import { planServing } from '@/nutrition/plan-serving'
import { dishFibre, fibrePer100 } from '@/nutrition/fibre'
import { dishValues } from '@/nutrition/dish'
import { VRULL_FOODS, vrullKey } from '@/nutrition/vrull-plan'

// Ushqimet e përdoruesit (SPEC §9, TH-15): të krijuara me dorë, nga Open Food Facts ose USDA, dhe
// ato të shabllonit të Jimit. Makrot janë për 100 g. Çdo produkt i jashtëm ruhet lokalisht, që
// pa internet të gjenden ushqimet e përdorura më parë.

export interface Food {
  id: string
  source: 'off' | 'usda' | 'custom' | 'template' | 'catalog'
  /** `jim:<çelësi>` për shabllonin, kodi i produktit për Open Food Facts dhe USDA, ID e Listës së Vrullit ("ciqual-22000") për `catalog`; null për të tuat. */
  sourceId: string | null
  name: string
  brand: string | null
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
  /** Fibra për 100 g (V246); null kur s'dihet. */
  fiberG: number | null
  servingG: number | null
  servingLabel: string | null
}


/** Etiketa e porcionit të një ushqimi të planit ("1 vezë"), në gjuhën e tanishme; null për ushqimet e tjera. */
export function planServingText(sourceId: string | null | undefined): { grams: number; label: string } | null {
  const serving = planServing(sourceId)
  return serving ? { grams: serving.grams, label: currentI18n().t(`food.serving.${serving.name}`, { count: 1 }) } : null
}

function toFood(row: LocalRow): Food {
  // Ushqimet e planit të ruajtura pa porcion (para V204) e marrin kur lexohen: pa asnjë shkrim dhe pa sinkronizim.
  const plan = row.source === 'template' ? planServingText(row.source_id as string | null) : null
  return {
    id: row.id,
    source: row.source as Food['source'],
    sourceId: (row.source_id as string | null | undefined) ?? null,
    name: String(row.name),
    brand: (row.brand as string | null | undefined) ?? null,
    kcal: Number(row.kcal),
    proteinG: Number(row.protein_g),
    carbsG: Number(row.carbs_g),
    fatG: Number(row.fat_g),
    fiberG: fibrePer100(row),
    servingG: plan?.grams ?? numberOrNull(row.serving_g),
    servingLabel: plan?.label ?? (row.serving_label as string | null | undefined) ?? null,
  }
}

/** Tekst pa shenja dhe pa dallim shkronjash: "Bukë" → "buke", "Çaj" → "caj". */
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Emri për krahasim: pa theksa, pa shkronja të mëdha dhe pa kllapat ("Djathë i bardhë (feta)" = "djathe i bardhe"). */
export const foldedName = (name: string) => plain(name.replace(/\([^)]*\)/g, ' ')).replace(/\s+/g, ' ').trim()

// "Hiqe" (V204) nuk e fshin rreshtin: ditari, vaktet e mia dhe plani e lexojnë emrin prej tij. Shenja te `source_id`
// e nxjerr nga kërkimi, të fundit, të preferuarat dhe propozimet; prefikset ("quick:", "ai:") mbeten. Shenja ka id-në e
// rreshtit, që dy rreshta të hequr me të njëjtin burim të mos përplasen te `foods_source_unique`.
export { isRemovedFood }

/** Heq ushqimin e përdoruesit nga listat; kthen "Zhbëj". */
export async function removeFood(store: LocalStore, id: string): Promise<() => Promise<void>> {
  const row = await store.get('foods', id)
  if (!row) return async () => undefined
  const before = { source_id: (row.source_id as string | null | undefined) ?? null, favorite_g: (row.favorite_g as number | null | undefined) ?? null }
  await store.put('foods', { id, source_id: `${before.source_id ?? id}${REMOVED_MARK}:${id}`, favorite_g: null })
  return async () => {
    await store.put('foods', { id, ...before })
  }
}

/** Sa larg mund të jenë kaloritë që dy rreshta me të njëjtin emër të quhen i njëjti ushqim. */
const SAME_KCAL = 0.15
export const sameFoodValues = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * SAME_KCAL

/**
 * Kërkimi lokal: çdo fjalë e kërkesës duhet të jetë në emër ose në markë; fillimi i emrit del i pari.
 * `shown` jep emrin që sheh përdoruesi (ushqimet e shabllonit në anglisht), që të gjendet edhe ai. Ushqimet e planit dhe
 * kopjet e Listës me të njëjtin emër dhe vlera dalin një herë (V204), me atë që ka porcion; të tuat dalin të gjitha.
 */
export async function searchFoods(store: LocalStore, query: string, shown: (food: Food) => string = (food) => food.name): Promise<Food[]> {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const foods = (await store.all('foods')).map(toFood).filter((food) => !isRemovedFood(food.sourceId))
  const names = (food: Food) => (shown(food) === food.name ? food.name : `${shown(food)} ${food.name}`)
  const haystack = (food: Food) => plain(`${names(food)} ${food.brand ?? ''}`)
  const starts = (food: Food) => (plain(shown(food)).startsWith(words[0]) || plain(food.name).startsWith(words[0]) ? 0 : 1)
  const found = foods.filter((food) => words.every((word) => haystack(food).includes(word)))
  // Kush mbetet kur dy janë i njëjti: me porcion, pastaj ushqimi i planit, me Planin e Vrullit para Jimit.
  const worth = (food: Food) => (food.servingG !== null ? 4 : 0) + (food.source === 'template' ? 2 : 0) + (vrullKey(food.sourceId) ? 1 : 0)
  const kept: Food[] = []
  for (const food of [...found].sort((a, b) => worth(b) - worth(a))) {
    const mergeable = food.source === 'template' || food.source === 'catalog'
    const twin = mergeable && kept.some((other) => (other.source === 'template' || other.source === 'catalog') && foldedName(shown(other)) === foldedName(shown(food)) && sameFoodValues(other.kcal, food.kcal))
    if (!twin) kept.push(food)
  }
  return kept.sort((a, b) => starts(a) - starts(b) || shown(a).localeCompare(shown(b), 'sq')).slice(0, 30)
}

/** ID-të e Listës që ushqimet e tua i mbulojnë tashmë: kopjet dhe ushqimet e Planit të Vrullit. */
export function coveredCatalogIds(foods: readonly Food[]): Set<string> {
  return new Set(
    foods.flatMap((food) => {
      if (food.source === 'catalog') return [food.sourceId ?? '']
      const key = vrullKey(food.sourceId)
      return key ? [VRULL_FOODS[key].catalogId] : []
    }),
  )
}

/** Ushqimi i përdoruesit me këtë emër (pa dallim shkronjash dhe theksash) që mund të ndryshohet (V204). */
export async function ownFoodNamed(store: LocalStore, name: string, exceptId?: string): Promise<Food | null> {
  const wanted = foldedName(name)
  const rows = await store.all('foods')
  const found = rows.map(toFood).find((food) => food.id !== exceptId && isEditableFood(food) && !isQuickFood(food.sourceId) && foldedName(food.name) === wanted)
  return found ?? null
}

/** Ushqimet që përdoruesi i ndryshon dhe i heq (V204): të krijuarat prej tij, jo pluhuri i një suplementi. */
export const isEditableFood = (food: Pick<Food, 'source' | 'sourceId'>) => food.source === 'custom' && !isDishFood(food.sourceId) && !isSupplementSource(food.sourceId) && !isRemovedFood(food.sourceId)

/** Të gjitha ushqimet e tua, pa të hequrat: kutia i njeh edhe ato që s'janë ndër të fundit (V206). */
export const keptFoods = async (store: LocalStore): Promise<Food[]> => (await store.all('foods')).map(toFood).filter((food) => !isRemovedFood(food.sourceId))

/** Ushqimet sipas përdorimit të fundit në ditar, pa përsëritje. */
export async function recentFoods(store: LocalStore, limit = 20): Promise<Food[]> {
  const [entries, foods] = await Promise.all([store.all('diary_entries'), store.all('foods')])
  const byId = new Map(foods.map((row) => [row.id, row]))
  const seen = new Set<string>()
  const result: Food[] = []
  for (const entry of [...entries].sort((a, b) => String(b.logged_at).localeCompare(String(a.logged_at)))) {
    const id = String(entry.food_id)
    const row = byId.get(id)
    if (!row || seen.has(id) || isRemovedFood(row.source_id)) continue
    seen.add(id)
    result.push(toFood(row))
    if (result.length === limit) break
  }
  return result
}

const round1 = (value: number) => Math.round(value * 10) / 10

type FoodUpdate = Record<string, unknown> & { id: string }

async function dishBook(store: LocalStore) {
  const [rows, recipes, items] = await Promise.all([store.all('foods'), store.all('recipes'), store.all('recipe_items')])
  const recipeById = new Map(recipes.map((row) => [row.id, row]))
  const recipeOf = (dish: LocalRow) => (isRemovedFood(dish.source_id) ? undefined : recipeById.get(dishRecipeId(dish.source_id) ?? ''))
  const partsOf = (dish: LocalRow) => {
    const recipe = recipeOf(dish)
    return recipe ? items.filter((item) => item.recipe_id === recipe.id) : []
  }
  return { rows, foods: new Map(rows.map((row) => [row.id, row])), recipeOf, partsOf }
}

/** Gatimet që e kanë brenda `id`-në, edhe përmes një gatimi tjetër. */
function dishesHolding({ rows, partsOf }: Awaited<ReturnType<typeof dishBook>>, id: string): Set<string> {
  const found = new Set<string>()
  const queue = [id]
  for (const inside of queue) {
    for (const dish of rows) {
      if (found.has(dish.id) || !partsOf(dish).some((part) => part.food_id === inside)) continue
      found.add(dish.id)
      queue.push(dish.id)
    }
  }
  return found
}

/**
 * Vlerat e reja për 100 g të gatimeve te `affected` (V259d), vetëm ato që ndryshojnë. Secili llogaritet një herë dhe pas
 * gatimeve që ka brenda, ndaj dy gatime që mbajnë njëri-tjetrin nuk bëjnë lak pa fund. Pesha dhe porcionet janë të
 * recetës; një gatim me një përbërës që s'gjendet mbetet siç është.
 */
function dishValuesNow({ foods, recipeOf, partsOf }: Awaited<ReturnType<typeof dishBook>>, affected: ReadonlySet<string>): FoodUpdate[] {
  const done = new Set<string>()
  const updates: FoodUpdate[] = []
  const compute = (id: string) => {
    if (done.has(id)) return
    done.add(id)
    const dish = foods.get(id)!
    const parts = partsOf(dish)
    for (const part of parts) if (affected.has(String(part.food_id))) compute(String(part.food_id))
    if (parts.length === 0 || parts.some((part) => !foods.has(String(part.food_id)))) return
    const ingredients = parts.map((part) => ({ food: foods.get(String(part.food_id))!, grams: Number(part.grams) }))
    const values = dishValues(
      ingredients.map(({ food, grams }) => ({ grams, per100: { kcal: Number(food.kcal), proteinG: Number(food.protein_g), carbsG: Number(food.carbs_g), fatG: Number(food.fat_g) } })),
      Number(recipeOf(dish)!.total_weight_g),
      null,
    )
    if (!values) return
    const next = {
      kcal: round1(values.per100.kcal),
      protein_g: round1(values.per100.proteinG),
      carbs_g: round1(values.per100.carbsG),
      fat_g: round1(values.per100.fatG),
      fiber_g: dishFibre(ingredients.map(({ food, grams }) => ({ per100: fibrePer100(food), grams })), values.totalG),
    }
    if ((Object.keys(next) as (keyof typeof next)[]).every((key) => numberOrNull(dish[key]) === next[key])) return
    updates.push({ id, ...next })
    foods.set(id, { ...dish, ...next })
  }
  affected.forEach(compute)
  return updates
}

/**
 * Të gjitha gatimet nga përbërësit e tanishëm (V259d): në nisje (gatimet e ruajtura para rillogaritjes) dhe pas
 * sinkronizimit (përbërësi mund të ketë ardhur nga telefoni tjetër). Shkruan vetëm ato që ndryshojnë; një gatim që mban
 * veten përmes një tjetri s'ka vlerë të qëndrueshme dhe mbetet siç është. Kthen sa u shkruan.
 */
export async function recalculateDishes(store: LocalStore): Promise<number> {
  const book = await dishBook(store)
  const dishes = book.rows.filter((row) => book.recipeOf(row) && !dishesHolding(book, row.id).has(row.id))
  const updates = dishValuesNow(book, new Set(dishes.map((row) => row.id)))
  if (updates.length > 0) await store.updateMany('foods', updates)
  return updates.length
}

/** Shkrimi i një ushqimi që ekziston: ai dhe gatimet që e kanë brenda shkruhen në të njëjtin transaksion (V259d). */
export async function writeFood(store: LocalStore, existing: LocalRow, values: Record<string, unknown>): Promise<string> {
  const id = existing.id
  const book = await dishBook(store)
  book.foods.set(id, { ...existing, ...values, id })
  const holding = dishesHolding(book, id)
  holding.delete(id)
  await store.updateMany('foods', [{ ...values, id }, ...dishValuesNow(book, holding)])
  return id
}

export interface CustomFoodInput {
  name: string
  brand?: string | null
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
  /** Me dëshirë; te ndryshimi `undefined` e lë siç është. */
  fiberG?: number | null
  servingG?: number | null
  servingLabel?: string | null
}

export async function createCustomFood(store: LocalStore, input: CustomFoodInput): Promise<string> {
  const row = await store.put('foods', {
    source: 'custom',
    source_id: null,
    name: input.name.trim(),
    brand: input.brand?.trim() || null,
    kcal: input.kcal,
    protein_g: input.proteinG,
    carbs_g: input.carbsG,
    fat_g: input.fatG,
    fiber_g: input.fiberG ?? null,
    serving_g: input.servingG ?? null,
    serving_label: input.servingLabel ?? null,
  })
  return row.id
}

/** "Ndrysho" (V204): vlerat e reja vlejnë për regjistrimet që vijnë; ditari ka makrot e veta. */
export async function updateCustomFood(store: LocalStore, id: string, input: CustomFoodInput): Promise<void> {
  const row = await store.get('foods', id)
  if (!row) return
  const servingG = input.servingG ?? null
  await writeFood(store, row, {
    name: input.name.trim(),
    kcal: input.kcal,
    protein_g: input.proteinG,
    carbs_g: input.carbsG,
    fat_g: input.fatG,
    ...(input.fiberG === undefined ? {} : { fiber_g: input.fiberG }),
    serving_g: servingG,
    // Etiketa ("1 gotë") vlen vetëm për gramët e saj.
    serving_label: servingG !== null && servingG === numberOrNull(row.serving_g) ? ((row.serving_label as string | null | undefined) ?? null) : null,
  })
}

/** Produkti i jashtëm ruhet një herë sipas burimit dhe kodit; vlerat e reja e përditësojnë. */
export async function saveExternalFood(store: LocalStore, food: ExternalFood): Promise<string> {
  const [existing] = await store.where('foods', '[source+source_id]', [food.source, food.sourceId])
  const values = {
    source: food.source,
    source_id: food.sourceId,
    name: food.name,
    brand: food.brand,
    kcal: food.kcal,
    protein_g: food.proteinG,
    carbs_g: food.carbsG,
    fat_g: food.fatG,
    fiber_g: food.fiberG,
    serving_g: food.servingG,
    serving_label: food.servingLabel,
  }
  return existing ? writeFood(store, existing, values) : (await store.put('foods', values)).id
}

/**
 * Një ushqim i Listës së Vrullit që shtohet (te shporta ose te sasia): ruhet te ushqimet e përdoruesit një herë, sipas ID-së së listës,
 * me porcionin e zakonshëm të burimit (V59). Emri ruhet në gjuhën e atij çasti.
 */
export async function saveCatalogFood(store: LocalStore, food: CatalogFood, language: CatalogLanguage): Promise<string> {
  const [existing] = await store.where('foods', '[source+source_id]', ['catalog', food.id])
  const values = catalogCopy(food, language)
  return existing ? writeFood(store, existing, values) : (await store.put('foods', values)).id
}

/** Fushat e kopjes së përdoruesit për një ushqim të Listës (emri, makrot, porcioni i zakonshëm). */
function catalogCopy(food: CatalogFood, language: CatalogLanguage) {
  const portion = commonPortion(food, language)
  return {
    source: 'catalog',
    source_id: food.id,
    name: catalogSavedName(language, food),
    brand: null,
    kcal: food.kcal,
    protein_g: food.proteinG,
    carbs_g: food.carbsG,
    fat_g: food.fatG,
    fiber_g: food.fiberG,
    // Pa etiketë gramët ruhen vetëm kur nuk janë 100 g (ushqimet e dendura, V174), që "+" të mos regjistrojë 100 g.
    serving_g: portion.label || portion.grams !== 100 ? portion.grams : null,
    serving_label: portion.label,
  }
}

/**
 * Pas një përditësimi të Listës (V134): kopjet e përdoruesit (`foods` me `source = 'catalog'`) të ushqimeve që Admini ndryshoi
 * marrin emrin, makrot dhe porcionin e ri. Janë rreshta të përdoruesit (sinkronizohen); vaktet e regjistruara mbajnë vlerat e tyre
 * dhe nuk preken. Kopja që nuk ndryshon nuk shkruhet. Kthen sa kopje u përditësuan.
 */
export async function refreshCatalogCopies(store: LocalStore, foods: CatalogFood[], language: CatalogLanguage): Promise<number> {
  let updated = 0
  for (const food of foods) {
    const [existing] = await store.where('foods', '[source+source_id]', ['catalog', food.id])
    if (!existing) continue
    const next = catalogCopy(food, language)
    const same = (Object.keys(next) as (keyof typeof next)[]).every((key) => (existing[key] ?? null) === next[key])
    if (same) continue
    await writeFood(store, existing, next)
    updated++
  }
  return updated
}

/**
 * Rregullat e reja të porcionit (V174) te kopjet e përdoruesit: ndryshon vetëm porcioni. Gjuha është ajo e emrit të kopjes,
 * që një telefon i ri, ende pa gjuhën e llogarisë, të mos i kthejë porcionet në gjuhën tjetër.
 */
export async function refreshCatalogPortions(store: LocalStore, foods: CatalogFood[], language: CatalogLanguage): Promise<number> {
  let updated = 0
  for (const food of foods) {
    const [existing] = await store.where('foods', '[source+source_id]', ['catalog', food.id])
    if (!existing) continue
    const [sq, en] = [catalogCopy(food, 'sq'), catalogCopy(food, 'en')]
    const own = sq.name === en.name ? catalogCopy(food, language) : existing.name === sq.name ? sq : existing.name === en.name ? en : catalogCopy(food, language)
    const { serving_g, serving_label } = own
    if (existing.serving_g === serving_g && (existing.serving_label ?? null) === serving_label) continue
    await store.put('foods', { id: existing.id, serving_g, serving_label })
    updated++
  }
  return updated
}

/** Ushqimet sipas id-së: burimi dhe porcioni i rreshtave të kërkimit që vijnë si porcione (të fundit, të preferuarat). */
export async function foodsById(store: LocalStore): Promise<Map<string, Food>> {
  return new Map((await store.all('foods')).map((row) => [row.id, toFood(row)]))
}

export async function foodById(store: LocalStore, id: string): Promise<Food | null> {
  const row = await store.get('foods', id)
  return row ? toFood(row) : null
}
