import { JIM_FOODS, type JimFoodKey, type PortionUnit } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import { isProteinFood, jimFoodItem, jimPlan, jimSwaps, matchingGrams, pdfFoodItem, pdfSwaps, type PlanItem, type PlanMeal, planTotals, roundToPortion, scalePlan, stepFor } from '@/nutrition/my-plan'
import { PDF_FOODS, type PdfFoodKey, pdfKey } from '@/nutrition/pdf-swaps'
import type { DayType, Macros } from '@/nutrition/targets'
import { scaleVrullPlan, VRULL_FOODS, type VrullFoodKey, vrullKey, vrullPlan, VRULL_PREFIX } from '@/nutrition/vrull-plan'
import { isRemovedFood } from './foods'
import { type PlanBase, readPlanBase, savedPlanBase, savePlanBase } from './plan-base'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Plani im (V34, V2-E2-05): vaktet e përdoruesit për ditën e stërvitjes dhe të pushimit. Pa
// ndryshime, plani i Jimit i shkallëzuar te objektivat e ditës (`scalePlan`); ndryshimi i parë e
// ruan gjithë ditën te `meal_templates` (një rresht për vakt, artikujt si jsonb), që vaktet e tjera
// të mos lëvizin më vetë. "Kthe planin bazë" i heq rreshtat; baza është Plani i Vrullit ose i Jimit (V106).

export const MY_PLAN = 'my_plan'

/** Artikulli i ruajtur: ushqimi i Jimit (çelësi) ose i përdoruesit (`food:<id>`), me vlerat për 100 g. */
export interface MyPlanItem extends PlanItem {
  name: string
  /** `jim:<çelësi>` ose kodi i produktit; null për ushqimet pa burim. */
  sourceId: string | null
}

export interface MyPlanMeal {
  meal: MealKey
  items: MyPlanItem[]
}

const isJimKey = (food: string): food is JimFoodKey => Object.hasOwn(JIM_FOODS, food)

/** Emri dhe burimi i një artikulli të shabllonit: i Jimit, i zëvendësimeve të PDF-së ose i Planit të Vrullit. */
function withName(item: PlanItem): MyPlanItem {
  const pdf = pdfKey(item.food)
  if (pdf) return { ...item, name: PDF_FOODS[pdf].name, sourceId: item.food }
  const vrull = vrullKey(item.food)
  if (vrull) return { ...item, name: VRULL_FOODS[vrull].name, sourceId: item.food }
  return { ...item, name: isJimKey(item.food) ? JIM_FOODS[item.food].name : item.food, sourceId: isJimKey(item.food) ? `jim:${item.food}` : null }
}

function named(meals: PlanMeal[]): MyPlanMeal[] {
  return meals.map((meal) => ({ meal: meal.meal, items: meal.items.map(withName) }))
}

const rowsFor = async (store: LocalStore, dayType: DayType) =>
  (await store.all('meal_templates')).filter((row) => row.name === MY_PLAN && row.day_type === dayType)

function itemsOf(row: LocalRow): MyPlanItem[] {
  return Array.isArray(row.items) ? (row.items as MyPlanItem[]).filter((item) => typeof item?.food === 'string' && typeof item?.grams === 'number') : []
}

/**
 * Vaktet e planit për një lloj dite; `custom` kur përdoruesi e ka ndryshuar. Pa ndryshime: me objektivat personale
 * (`targets`) baza e zgjedhur (V106) e shkallëzuar; pa to ("Plani i Jimit" te objektivat), vaktet e Jimit siç janë.
 */
export async function myPlan(store: LocalStore, dayType: DayType, meals: readonly MealKey[], targets: Macros | null): Promise<{ meals: MyPlanMeal[]; custom: boolean }> {
  const rows = await rowsFor(store, dayType)
  if (rows.length > 0) {
    const byMeal = new Map(rows.map((row) => [row.meal as MealKey, itemsOf(row)]))
    return { meals: meals.map((meal) => ({ meal, items: byMeal.get(meal) ?? [] })), custom: true }
  }
  if (!targets) return { meals: named(jimPlan(meals)), custom: false }
  // Plani i Vrullit me tri grupet dhe kufijtë e porcioneve (`scaleVrullPlan`); i Jimit me dy faktorët e V34.
  const scaled = (await readPlanBase(store)) === 'vrull' ? scaleVrullPlan(vrullPlan(meals), targets) : scalePlan(jimPlan(meals), targets)
  return { meals: named(scaled.meals), custom: false }
}

export const myPlanTotals = (meals: readonly MyPlanMeal[]): Macros => planTotals(meals)

/**
 * Ruan artikujt e një vakti. Ndryshimi i parë ruan edhe vaktet e tjera të ditës siç janë tani, që
 * plani të mos ndryshojë vetë kur ndryshojnë objektivat.
 */
export async function saveMyPlanMeal(store: LocalStore, dayType: DayType, current: readonly MyPlanMeal[], meal: MealKey, items: MyPlanItem[]) {
  const rows = await rowsFor(store, dayType)
  const byMeal = new Map(rows.map((row) => [row.meal as MealKey, row]))
  // Vaktet që mungojnë shkruhen bashkë: një nga një, plani do të dilte për një çast (ose, po të mbyllej app-i, përgjithmonë) me
  // vakte "Pa ushqime".
  const missing = current.filter((entry) => !byMeal.has(entry.meal))
  if (missing.length > 0) {
    await store.insertMany(
      'meal_templates',
      missing.map((entry) => ({ name: MY_PLAN, meal: entry.meal, day_type: dayType, items: entry.meal === meal ? items : entry.items, position: 0 })),
    )
  }
  const own = byMeal.get(meal)
  if (own) await store.put('meal_templates', { id: own.id, name: MY_PLAN, meal, day_type: dayType, items, position: 0 })
}

export async function resetMyPlan(store: LocalStore, dayType: DayType) {
  for (const row of await rowsFor(store, dayType)) await store.remove('meal_templates', row.id)
}

/** Një ushqim i përdoruesit si artikull i planit, në gramë (hapi 10 g). */
export function userFoodItem(food: { id: string; name: string; sourceId: string | null; per100: Macros }, grams: number): MyPlanItem {
  const step = stepFor('gram' as PortionUnit, 1)
  const rounded = roundToPortion(grams, step)
  return { food: `food:${food.id}`, unit: 'gram', per100: food.per100, name: food.name, sourceId: food.sourceId, ...step, ...rounded }
}

/**
 * Ushqimet e përdoruesit (jo të shabllonit), të filtruara me kërkimin. Si ndërrim i një artikulli
 * (V34): porcioni që mban proteinën ose kaloritë, 6 më të afërtat sipas pjesës së proteinës; për
 * "Shto ushqim" (pa artikull): 100 g, sipas emrit.
 */
export async function userFoodOptions(store: LocalStore, item: MyPlanItem | null, query = ''): Promise<MyPlanItem[]> {
  const fold = (text: string) => text.toLocaleLowerCase('sq').normalize('NFD').replace(/\p{M}/gu, '')
  const needle = fold(query.trim())
  const rows = (await store.all('foods')).filter((row) => row.source !== 'template' && !isRemovedFood(row.source_id) && Number(row.kcal) > 0 && (!needle || fold(String(row.name)).includes(needle)))
  const ratio = (per100: Macros) => (per100.kcal > 0 ? (per100.proteinG * 4) / per100.kcal : 0)
  const options = rows.map((row) => {
    const per100 = { kcal: Number(row.kcal), proteinG: Number(row.protein_g ?? 0), carbsG: Number(row.carbs_g ?? 0), fatG: Number(row.fat_g ?? 0) }
    const food = { id: row.id, name: String(row.name), sourceId: (row.source_id as string | null) ?? null, per100 }
    return { option: userFoodItem(food, item ? matchingGrams(item, per100) : 100), distance: item ? Math.abs(ratio(per100) - ratio(item.per100)) : 0 }
  })
  if (!item) return options.map((entry) => entry.option).sort((a, b) => a.name.localeCompare(b.name, 'sq')).slice(0, 12)
  return options
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 6)
    .map((entry) => entry.option)
}

/**
 * Zëvendësimet e PDF-së për një artikull (V34, të parat); pa artikull ("Shto ushqim"), ushqimet e
 * listave që përputhen me kërkimin, vetëm kur ka kërkim (janë 53).
 */
export function pdfFoodOptions(item: MyPlanItem | null, matches: (option: MyPlanItem) => boolean, searching: boolean): MyPlanItem[] {
  if (item) return pdfSwaps(item).map(withName).filter(matches)
  if (!searching) return []
  return (Object.keys(PDF_FOODS) as PdfFoodKey[]).map((key) => withName(pdfFoodItem(key))).filter(matches)
}

/** Ndërrimet nga plani i Jimit për një artikull, ose (pa artikull) çdo ushqim i Jimit me një njësi. */
export function jimFoodOptions(item: MyPlanItem | null): MyPlanItem[] {
  if (item) return jimSwaps(item).map(withName)
  return (Object.keys(JIM_FOODS) as JimFoodKey[]).map((food) => withName(jimFoodItem(food)))
}

/** Ndryshimet e Planit tim kudo qofshin (ditë stërvitjeje ose pushimi). */
export async function hasCustomPlan(store: LocalStore): Promise<boolean> {
  return (await store.all('meal_templates')).some((row) => row.name === MY_PLAN)
}

/** Kalon bazën e Planit tim (V106): heq ndryshimet e të dy llojeve të ditës dhe ruan bazën. */
export async function switchPlanBase(store: LocalStore, base: PlanBase) {
  await resetMyPlan(store, 'training')
  await resetMyPlan(store, 'rest')
  await savePlanBase(store, base)
}

/** Lloji i makros së një ushqimi të Vrullit për ndërrimin: proteinë, yndyrë (mbi gjysmën e kalorive) ose karbohidrat. */
function vrullKind(per100: Macros): 'protein' | 'fat' | 'carbs' {
  if (isProteinFood({ per100 })) return 'protein'
  return per100.kcal > 0 && (per100.fatG * 9) / per100.kcal >= 0.5 ? 'fat' : 'carbs'
}

const vrullPer100 = (key: VrullFoodKey): Macros => {
  const { kcal, proteinG, carbsG, fatG } = VRULL_FOODS[key]
  return { kcal, proteinG, carbsG, fatG }
}

/** Një ushqim i Vrullit si artikull plani; me `from`, porcioni mban proteinën ose kaloritë e tij. */
function vrullFoodItem(key: VrullFoodKey, from: MyPlanItem | null): MyPlanItem {
  const def = VRULL_FOODS[key]
  const step = stepFor(def.unit, def.unitGrams)
  const per100 = vrullPer100(key)
  const rounded = roundToPortion(from ? matchingGrams(from, per100) : def.unit === 'gram' ? 100 : def.unitGrams, step)
  return withName({ food: `${VRULL_PREFIX}${key}`, unit: def.unit, per100, ...step, ...rounded })
}

/**
 * Ndërrimet nga Plani i Vrullit për një artikull: ushqimet e tjera me të njëjtin grup dyqani (`aisle`) ose të njëjtin
 * lloj makroje, me porcionin që mban proteinën ose kaloritë; pa artikull ("Shto ushqim"), të gjitha me një njësi.
 */
export function vrullFoodOptions(item: MyPlanItem | null): MyPlanItem[] {
  const keys = Object.keys(VRULL_FOODS) as VrullFoodKey[]
  if (!item) return keys.map((key) => vrullFoodItem(key, null))
  const own = vrullKey(item.food)
  const kind = vrullKind(item.per100)
  return keys
    .filter((key) => key !== own && (VRULL_FOODS[key].aisle === (own ? VRULL_FOODS[own].aisle : null) || vrullKind(vrullPer100(key)) === kind))
    .map((key) => vrullFoodItem(key, item))
}

/**
 * Kalimi i parë nga "Plani i Jimit" te "Të miat" (V106): kur baza s'është zgjedhur ende dhe Plani im s'ka ndryshime,
 * baza bëhet Plani i Vrullit. Një bazë e ruajtur (edhe 'jim', p.sh. "Kthehu te plani i Jimit") nuk preket.
 */
export async function adoptVrullBase(store: LocalStore) {
  if ((await savedPlanBase(store)) === null && !(await hasCustomPlan(store))) await savePlanBase(store, 'vrull')
}

/**
 * Ngul bazën e tanishme kur s'është ruajtur ende (kalimi te "Plani i Jimit" te Objektivat): një llogari e vjetër me
 * objektivat personale që kthehet te "Të miat" e mban planin e Jimit, nuk kalon vetë te Plani i Vrullit (V106).
 */
export async function pinPlanBase(store: LocalStore) {
  if ((await savedPlanBase(store)) === null) await savePlanBase(store, await readPlanBase(store))
}
