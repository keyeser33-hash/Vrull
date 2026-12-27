import { foodIconFromNames } from '@/catalog/food-icon-map'
import type { FoodIconKey } from '@/catalog/food-icons'
import { MAX_PORTION_KCAL } from '@/catalog/portion'
import { JIM_FOODS, type JimFoodKey, type PortionUnit } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import { isPowderUnit, isProteinFood, itemMaxCount, jimFoodItem, JIM_GROUPS, jimPlan, jimSwaps, matchingGrams, pdfFoodItem, pdfSwaps, PLAN_ITEM_MAX_G, type PlanItem, type PlanMeal, planTotals, roundToPortion, scalePlan, stepFor } from '@/nutrition/my-plan'
import { PDF_FOODS, type PdfFoodKey, pdfKey } from '@/nutrition/pdf-swaps'
import type { DayType, Macros } from '@/nutrition/targets'
import { scaleVrullPlan, VRULL_FOODS, VRULL_MEALS, type VrullFoodKey, vrullKey, vrullPlan, VRULL_PREFIX } from '@/nutrition/vrull-plan'
import { isRemovedFood } from './foods'
import { type PlanBase, readPlanBase, savedPlanBase, savePlanBase } from './plan-base'
import { clearWeekdayMeals, hasWeekdayMeals, saveWeekdayMeal, weekdayKey, weekdayOf } from './plan-week'
import { readSchedule } from './schedule-settings'
import { isQuickFood } from './quick-food'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Plani im (V34, V2-E2-05): vaktet e përdoruesit për ditën e stërvitjes dhe të pushimit. Pa
// ndryshime, plani i Jimit i shkallëzuar te objektivat e ditës (`scalePlan`). Ruhet vetëm vakti i
// ndryshuar te `meal_templates` (një rresht për vakt, artikujt si jsonb): vaktet pa rresht vazhdojnë të
// ndjekin objektivat (V202). Planet e vjetra me të gjitha vaktet e ruajtura mbeten siç janë. "Kthe planin bazë" i heq rreshtat; baza është Plani i Vrullit ose i Jimit (V106).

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
 * Artikujt `food:<id>` me emrin dhe vlerat e sotme të ushqimit (V259c): një ushqim ose gatim i ndryshuar vlen për çdo
 * regjistrim që vjen. Vlerat e ruajtura te plani përdoren vetëm kur ushqimi u hoq.
 */
async function currentFoods(store: LocalStore): Promise<(items: MyPlanItem[]) => MyPlanItem[]> {
  const foods = new Map((await store.all('foods')).map((row) => [row.id, row]))
  return (items) =>
    items.map((item) => {
      const row = item.food.startsWith('food:') ? foods.get(item.food.slice('food:'.length)) : undefined
      if (!row || isRemovedFood(row.source_id)) return item
      const per100 = { kcal: Number(row.kcal), proteinG: Number(row.protein_g), carbsG: Number(row.carbs_g), fatG: Number(row.fat_g) }
      return { ...item, name: String(row.name), sourceId: (row.source_id as string | null | undefined) ?? null, per100 }
    })
}

/**
 * Vaktet e planit për një lloj dite; `custom` kur përdoruesi ka ndryshuar ndonjë vakt. Vaktet pa rresht vijnë nga baza:
 * me objektivat personale (`targets`) baza e zgjedhur (V106) e shkallëzuar; pa to ("Plani i Jimit" te objektivat), vaktet
 * e Jimit siç janë. Një rresht me `items` bosh është vakt që përdoruesi e zbrazi vetë.
 */
export async function myPlan(store: LocalStore, dayType: DayType, meals: readonly MealKey[], targets: Macros | null): Promise<{ meals: MyPlanMeal[]; custom: boolean }> {
  const rows = await rowsFor(store, dayType)
  const current = await currentFoods(store)
  const byMeal = new Map(rows.map((row) => [row.meal as MealKey, current(itemsOf(row))]))
  const custom = rows.length > 0
  if (meals.every((meal) => byMeal.has(meal)) && custom) return { meals: meals.map((meal) => ({ meal, items: byMeal.get(meal)! })), custom }
  const base = await basePlan(store, meals, targets)
  return { meals: base.map((entry) => ({ meal: entry.meal, items: byMeal.get(entry.meal) ?? entry.items })), custom }
}

/**
 * Cilat vakte ka kjo datë (V237c): plani i llojit të ditës (`myPlan`) dhe sipër vaktet e ditës së javës, kur ajo ka
 * planin e vet. `date` është data e ditës së ushqimit; null = vetëm plani i llojit (pamjet "Stërvitje" dhe "Pushim" te
 * Plani im). Çdo lexues i planit të një date kalon këtu (`nutritionDay`).
 */
export async function myPlanOn(store: LocalStore, date: string | null, dayType: DayType, meals: readonly MealKey[], targets: Macros | null): Promise<{ meals: MyPlanMeal[]; custom: boolean; weekday: number | null }> {
  const plan = await myPlan(store, dayType, meals, targets)
  const weekday = date === null ? null : weekdayOf(date)
  const own = weekday === null ? undefined : (await readSchedule(store)).plan[weekdayKey(weekday)]
  if (!own) return { ...plan, weekday: null }
  const current = await currentFoods(store)
  return { meals: plan.meals.map((entry) => ({ meal: entry.meal, items: own[entry.meal] ? current(own[entry.meal]!) : entry.items })), custom: plan.custom || Object.keys(own).length > 0, weekday }
}

/** Ruan një vakt te plani që vlen për këtë datë: te dita e javës kur ka planin e vet, përndryshe te lloji i ditës. */
export async function savePlanMeal(store: LocalStore, date: string, dayType: DayType, meal: MealKey, items: MyPlanItem[]): Promise<() => Promise<void>> {
  const weekday = weekdayOf(date)
  if ((await readSchedule(store)).plan[weekdayKey(weekday)]) return saveWeekdayMeal(store, weekday, meal, items)
  return saveMyPlanMeal(store, dayType, meal, items)
}

async function basePlan(store: LocalStore, meals: readonly MealKey[], targets: Macros | null): Promise<MyPlanMeal[]> {
  if (!targets) return named(jimPlan(meals))
  // Plani i Vrullit me tri grupet dhe kufijtë e porcioneve (`scaleVrullPlan`); i Jimit me dy faktorët e V34.
  if ((await readPlanBase(store)) !== 'vrull') return named(scalePlan(jimPlan(meals), targets).meals)
  // Kërkimi i faktorëve provon mijëra çifte, dhe Sot e Ushqimi e lexojnë planin me çdo ndryshim: i njëjti plan për të
  // njëjtat vakte dhe objektiva llogaritet një herë.
  const key = JSON.stringify([meals, targets.kcal, targets.proteinG, targets.carbsG, targets.fatG])
  let scaled = scaledPlans.get(key)
  if (!scaled) {
    if (scaledPlans.size >= SCALED_KEPT) scaledPlans.clear()
    scaledPlans.set(key, (scaled = scaleVrullPlan(vrullPlan(meals), targets).meals))
  }
  return named(scaled)
}

const SCALED_KEPT = 40
const scaledPlans = new Map<string, PlanMeal[]>()

export const myPlanTotals = (meals: readonly MyPlanMeal[]): Macros => planTotals(meals)

/**
 * Ruan artikujt e një vakti, vetëm atë (V202). Kthen "Zhbëj": rreshti merr artikujt e mëparshëm, ose hiqet kur vakti
 * nuk kishte rresht.
 */
export async function saveMyPlanMeal(store: LocalStore, dayType: DayType, meal: MealKey, items: MyPlanItem[]): Promise<() => Promise<void>> {
  const own = (await rowsFor(store, dayType)).filter((row) => row.meal === meal).at(-1)
  const row = await store.put('meal_templates', { id: own?.id, name: MY_PLAN, meal, day_type: dayType, items, position: 0 })
  return async () => {
    if (own) await store.put('meal_templates', { id: own.id, items: own.items })
    else await store.remove('meal_templates', row.id)
  }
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
 * Sasia te "Ndërro": gramët që mbajnë proteinën ose kaloritë e `item`. Kur dalin mbi kufirin e artikullit (350 g ose
 * 600 kcal, ose sa ka vetë `item`), jo kilogramë por `usual`, porcioni i zakonshëm.
 */
export function swapGrams(item: MyPlanItem, per100: Macros, usual: number): number {
  const grams = matchingGrams(item, per100)
  const fits = grams <= Math.max(PLAN_ITEM_MAX_G, item.grams) && (grams * per100.kcal) / 100 <= Math.max(MAX_PORTION_KCAL, (item.grams * item.per100.kcal) / 100)
  return fits ? grams : usual
}

type FoodJob = 'protein' | 'carbs' | 'veg' | 'fat' | 'fruit' | 'other'

const VEG_ICONS: ReadonlySet<FoodIconKey> = new Set(['domate', 'karote', 'sallate', 'brokoli', 'kastravec', 'kerpudhe', 'qepe', 'spec'])
const FRUIT_ICONS: ReadonlySet<FoodIconKey> = new Set(['ananas', 'agrum', 'limon', 'molle', 'banane', 'rrush', 'luleshtrydhe', 'pjeshke', 'dardhe', 'shalqi'])
/** Perimet: deri kaq kcal për 100 g (edhe të pjekurat me pak vaj). */
const VEG_MAX_KCAL = 100
/** Nën këtë një ushqim që s'njihet si perime nuk është as karbohidrat (frutë e freskët, pije, qumësht). */
const LIGHT_MAX_KCAL = 45

/**
 * Puna e një ushqimi në vakt sipas vlerave për 100 g dhe emrit. Vezët (35% proteinë) janë proteinë, byreku jo. Perime
 * është vetëm ajo që njihet nga emri: kaloritë e pakta i kanë edhe pijet, qumështi dhe frutat.
 */
function jobByMacros(per100: Macros, name: string): FoodJob {
  if (isProteinFood({ per100 }) || (per100.proteinG >= 10 && (per100.proteinG * 4) / per100.kcal >= 0.3)) return 'protein'
  if (per100.kcal > 0 && (per100.fatG * 9) / per100.kcal >= 0.5) return 'fat'
  const icon = foodIconFromNames([name])
  // Patatja e ëmbël ka ikonën e karotës, por punën e karbohidratit.
  if (icon && VEG_ICONS.has(icon) && !/potato|patate/i.test(name) && per100.kcal <= VEG_MAX_KCAL) return 'veg'
  if (per100.kcal > LIGHT_MAX_KCAL) return 'carbs'
  return icon && FRUIT_ICONS.has(icon) ? 'fruit' : 'other'
}

/** Puna e një artikulli të planit: e ushqimit të Vrullit ose të Jimit, përndryshe sipas vlerave. */
function jobOf(item: MyPlanItem): FoodJob {
  const vrull = vrullKey(item.food) ?? vrullKey(item.sourceId)
  if (vrull) {
    const { role } = VRULL_FOODS[vrull]
    return role === 'fixed' ? 'veg' : role === 'sweet' ? 'carbs' : role
  }
  if (isJimKey(item.food) && JIM_GROUPS[item.food] !== 'produce') return JIM_GROUPS[item.food] as FoodJob
  return jobByMacros(item.per100, item.name)
}

/**
 * Ushqimet e përdoruesit (jo të shabllonit), të filtruara me kërkimin. Si ndërrim i një artikulli
 * (V34): porcioni që mban proteinën ose kaloritë, 6 më të afërtat sipas pjesës së proteinës; për
 * "Shto ushqim" (pa artikull): 100 g, sipas emrit.
 */
export async function userFoodOptions(store: LocalStore, item: MyPlanItem | null, query = ''): Promise<MyPlanItem[]> {
  const fold = (text: string) => text.toLocaleLowerCase('sq').normalize('NFD').replace(/\p{M}/gu, '')
  const needle = fold(query.trim())
  // Makrot e shpejta s'kanë gramë (V252). Pa kërkim propozohen vetëm ushqimet me të njëjtën punë si artikulli.
  const job = item && !needle ? jobOf(item) : null
  const rows = (await store.all('foods')).filter(
    (row) =>
      row.source !== 'template' &&
      !isRemovedFood(row.source_id) &&
      !isQuickFood(row.source_id) &&
      Number(row.kcal) > 0 &&
      (!needle || fold(String(row.name)).includes(needle)) &&
      (!job || jobByMacros({ kcal: Number(row.kcal), proteinG: Number(row.protein_g ?? 0), carbsG: Number(row.carbs_g ?? 0), fatG: Number(row.fat_g ?? 0) }, String(row.name)) === job),
  )
  const ratio = (per100: Macros) => (per100.kcal > 0 ? (per100.proteinG * 4) / per100.kcal : 0)
  const options = rows.map((row) => {
    const per100 = { kcal: Number(row.kcal), proteinG: Number(row.protein_g ?? 0), carbsG: Number(row.carbs_g ?? 0), fatG: Number(row.fat_g ?? 0) }
    const food = { id: row.id, name: String(row.name), sourceId: (row.source_id as string | null) ?? null, per100 }
    const usual = Number(row.serving_g) || Math.min(100, Math.floor((MAX_PORTION_KCAL * 100) / per100.kcal))
    return { option: userFoodItem(food, item ? swapGrams(item, per100, usual) : 100), distance: item ? Math.abs(ratio(per100) - ratio(item.per100)) : 0 }
  })
  if (!item) return options.map((entry) => entry.option).sort((a, b) => a.name.localeCompare(b.name, 'sq')).slice(0, 12)
  return options
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 6)
    .map((entry) => entry.option)
}

/**
 * Një ndërrim me sasi që hahet (V252): kur gramët që mbajnë proteinën ose kaloritë e `item` dalin mbi kufirin, ose
 * pluhuri mbi dy lugë, merret porcioni i zakonshëm (një njësi, ose 100 g).
 */
function eatable(item: MyPlanItem, swap: PlanItem): PlanItem {
  const fits = swapGrams(item, swap.per100, Number.NaN) && (!isPowderUnit(swap.unit) || swap.count <= itemMaxCount(swap))
  return fits ? swap : { ...swap, ...roundToPortion(swap.unit === 'gram' ? 100 : swap.unitGrams, swap) }
}

/**
 * Zëvendësimet e PDF-së për një artikull (V34, të parat); pa artikull ("Shto ushqim"), ushqimet e
 * listave që përputhen me kërkimin, vetëm kur ka kërkim (janë 53).
 */
export function pdfFoodOptions(item: MyPlanItem | null, matches: (option: MyPlanItem) => boolean, searching: boolean): MyPlanItem[] {
  if (item) return pdfSwaps(item).map((swap) => eatable(item, swap)).map(withName).filter(matches)
  if (!searching) return []
  return (Object.keys(PDF_FOODS) as PdfFoodKey[]).map((key) => withName(pdfFoodItem(key))).filter(matches)
}

/** Ndërrimet nga plani i Jimit për një artikull, ose (pa artikull) çdo ushqim i Jimit me një njësi. */
export function jimFoodOptions(item: MyPlanItem | null): MyPlanItem[] {
  if (item) return jimSwaps(item).map((swap) => eatable(item, swap)).map(withName)
  return (Object.keys(JIM_FOODS) as JimFoodKey[]).map((food) => withName(jimFoodItem(food)))
}

/** Ndryshimet e Planit tim kudo qofshin (ditë stërvitjeje, pushimi ose ditë e javës). */
export async function hasCustomPlan(store: LocalStore): Promise<boolean> {
  return (await store.all('meal_templates')).some((row) => row.name === MY_PLAN) || hasWeekdayMeals((await readSchedule(store)).plan)
}

/** Kalon bazën e Planit tim (V106): heq ndryshimet e të dy llojeve të ditës dhe ruan bazën. */
export async function switchPlanBase(store: LocalStore, base: PlanBase) {
  await resetMyPlan(store, 'training')
  await resetMyPlan(store, 'rest')
  await clearWeekdayMeals(store)
  await savePlanBase(store, base)
}

const vrullPer100 = (key: VrullFoodKey): Macros => {
  const { kcal, proteinG, carbsG, fatG } = VRULL_FOODS[key]
  return { kcal, proteinG, carbsG, fatG }
}

/** Porcioni i zakonshëm i një ushqimi të Vrullit: ai i planit, përndryshe 100 g ose një njësi. */
function vrullUsual(key: VrullFoodKey): number {
  const def = VRULL_FOODS[key]
  const planned = Object.values(VRULL_MEALS).flat().find((entry) => entry.food === key)
  return planned ? planned.count * def.unitGrams : def.unit === 'gram' ? 100 : def.unitGrams
}

/** Një ushqim i Vrullit si artikull plani; me `from`, porcioni mban proteinën ose kaloritë e tij, brenda kufirit. */
function vrullFoodItem(key: VrullFoodKey, from: MyPlanItem | null): MyPlanItem {
  const def = VRULL_FOODS[key]
  const step = stepFor(def.unit, def.unitGrams)
  const per100 = vrullPer100(key)
  const rounded = roundToPortion(from ? swapGrams(from, per100, vrullUsual(key)) : def.unit === 'gram' ? 100 : def.unitGrams, step)
  return withName({ food: `${VRULL_PREFIX}${key}`, unit: def.unit, per100, ...step, ...rounded })
}

/** A e bën ushqimi i Vrullit punën e artikullit; molla dhe mjalti (`sweet`) ndërrohen mes tyre dhe me bananen. */
function sameJob(from: MyPlanItem, key: VrullFoodKey): boolean {
  const own = vrullKey(from.food)
  const role = VRULL_FOODS[key].role
  if (own && VRULL_FOODS[own].role === 'sweet') return role === 'sweet' || key === 'banana'
  const job = jobOf(from)
  if (job === 'fruit') return key === 'apple' || key === 'banana'
  return job === 'veg' ? role === 'fixed' : role === job
}

/**
 * Ndërrimet nga Plani i Vrullit për një artikull: vetëm ushqimet me të njëjtën punë në vakt (V252), me porcionin që mban
 * proteinën ose kaloritë; pa artikull ("Shto ushqim"), të gjitha me një njësi.
 */
export function vrullFoodOptions(item: MyPlanItem | null): MyPlanItem[] {
  const keys = Object.keys(VRULL_FOODS) as VrullFoodKey[]
  if (!item) return keys.map((key) => vrullFoodItem(key, null))
  const own = vrullKey(item.food)
  return keys.filter((key) => key !== own && sameJob(item, key)).map((key) => vrullFoodItem(key, item))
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
