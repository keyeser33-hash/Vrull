import type { MealKey } from '@/nutrition/meals'
import { type MyPlanItem, myPlanOn, savePlanMeal, userFoodItem } from './my-plan'
import { dayTypeFor, type MealSlot, type NutritionDay, nearestMeal, nutritionDay, planFoodId, saveTargets } from './nutrition'
import { readProfile } from './profile'
import type { LocalStore } from './store'
import { isSupplementSource, markOfPlanPowderRow, markOfPowderRow, supplementIdOf, supplementList } from './supplements'
import type { LocalRow } from './tables'

// Zhvendosja e një vakti të regjistruar dhe "ruaje si të zakonshmin" (V73). Regjistrimet nuk
// kopjohen: ndryshon vetëm data dhe vakti i tyre, kështu makrot e ruajtura mbeten siç u shënuan.

/**
 * Vakti i një dite tjetër ku shkon "Dje": i njëjti vakt kur ajo ditë e ka në plan, ndryshe vakti i
 * planit më afër në kohë (p.sh. "Pas stërvitjes" te një ditë pushimi).
 */
export async function sameMealOn(store: LocalStore, date: string, meal: Pick<MealSlot, 'meal' | 'minutes'>): Promise<MealKey> {
  const day = await nutritionDay(store, date, store.now())
  if (day.meals.some((entry) => entry.meal === meal.meal)) return meal.meal
  return day.meals.length === 0 ? meal.meal : nearestMeal(day.meals, meal.minutes)
}

/** I çon regjistrimet te një vakt ose ditë tjetër; `undo` i kthen ku ishin. */
export async function moveDiaryEntries(store: LocalStore, ids: readonly string[], to: { date: string; meal: MealKey }): Promise<{ moved: number; undo: () => Promise<void> }> {
  const rows: LocalRow[] = []
  for (const id of ids) {
    const row = await store.get('diary_entries', id)
    if (row) rows.push(row)
  }
  if (rows.length === 0) return { moved: 0, undo: async () => {} }
  // Dita ku shkojnë mban objektivat e veta, si në çdo regjistrim tjetër.
  const profile = await readProfile(store)
  const { dayType } = await dayTypeFor(store, to.date, profile.trainingDays)
  await saveTargets(store, to.date, dayType, false)
  const undoMarks = await movePowderMarks(store, rows, to)
  for (const row of rows) await store.put('diary_entries', { id: row.id, date: to.date, meal: to.meal })
  return {
    moved: rows.length,
    undo: async () => {
      await undoMarks()
      for (const row of rows) await store.put('diary_entries', { id: row.id, date: row.date, meal: row.meal })
    },
  }
}

/**
 * Shenjat "E mora" shkojnë me pluhurin (V252): te data e re, dhe te vakti i ri kur suplementi merret atëherë,
 * përndryshe te koha e vet. Kur vendi e ka tashmë shenjën, e vjetra vetëm hiqet. Thirret para se rreshtat të lëvizin.
 * Id-ja e një shenje del nga suplementi, data dhe koha, ndaj rreshti nuk ndryshohet në vend: hiqet dhe shtohet.
 */
async function movePowderMarks(store: LocalStore, rows: readonly LocalRow[], to: { date: string; meal: MealKey }) {
  const removed: string[] = []
  const added: string[] = []
  const supplements = await supplementList(store)
  const moving = new Set(rows.map((row) => row.id))
  for (const row of rows) {
    const food = row.food_id ? await store.get('foods', String(row.food_id)) : undefined
    const sourceId = (food?.source_id as string | null | undefined) ?? null
    const marks = isSupplementSource(sourceId) ? await markOfPowderRow(store, row, supplementIdOf(sourceId!)) : await markOfPlanPowderRow(store, row, moving)
    for (const mark of marks) {
      const id = String(mark.supplement_id)
      const timing = supplements.find((item) => item.id === id)?.timing.includes(to.meal) ? to.meal : String(mark.timing)
      if (removed.includes(mark.id) || (mark.date === to.date && mark.timing === timing)) continue
      const there = (await store.where('supplement_logs', 'date', to.date)).some((log) => log.supplement_id === id && log.timing === timing)
      await store.setDeleted([{ table: 'supplement_logs', id: mark.id }], true)
      removed.push(mark.id)
      if (!there) added.push((await store.put('supplement_logs', { date: to.date, supplement_id: id, timing, taken_at: mark.taken_at, amount: mark.amount ?? null })).id)
    }
  }
  return async () => {
    await store.setDeleted(added.map((id) => ({ table: 'supplement_logs' as const, id })), true)
    await store.setDeleted(removed.map((id) => ({ table: 'supplement_logs' as const, id })), false)
  }
}

/**
 * Regjistrimet e një vakti si artikuj të Planit tim, në gramë. Mbeten jashtë suplementet (V39),
 * makrot e shpejta pa gramë dhe ushqimet që nuk gjenden më.
 */
export async function mealAsPlanItems(store: LocalStore, date: string, meal: Pick<MealSlot, 'meal'> & Partial<Pick<MealSlot, 'entries'>>): Promise<MyPlanItem[]> {
  // Ato që tregon fleta: "Pas stërvitjes" në ditë pushimi del te vakti më i afërt.
  const shown = meal.entries && new Set(meal.entries.map((entry) => entry.id))
  const rows = (await store.where('diary_entries', 'date', date))
    .filter((row) => (shown ? shown.has(row.id) : row.meal === meal.meal))
    .sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
  const items: MyPlanItem[] = []
  for (const row of rows) {
    const grams = Number(row.grams ?? 0)
    const food = row.food_id ? await store.get('foods', String(row.food_id)) : undefined
    const sourceId = (food?.source_id as string | null | undefined) ?? null
    if (!food || grams <= 0 || isSupplementSource(sourceId)) continue
    const per100 = { kcal: Number(food.kcal ?? 0), proteinG: Number(food.protein_g ?? 0), carbsG: Number(food.carbs_g ?? 0), fatG: Number(food.fat_g ?? 0) }
    const item = userFoodItem({ id: food.id, name: String(food.name), sourceId, per100 }, grams)
    // I njëjti ushqim i shënuar dy herë bëhet një artikull.
    const same = items.find((entry) => entry.food === item.food)
    if (same) Object.assign(same, userFoodItem({ id: food.id, name: String(food.name), sourceId, per100 }, same.grams + grams))
    else items.push(item)
  }
  return items
}

/**
 * E bën vaktin e sotëm planin e atij vakti për këtë lloj dite. `count` 0 = asgjë për të ruajtur;
 * `undo` e kthen rreshtin e vaktit si ishte (artikujt e mëparshëm, ose pa rresht).
 */
export async function saveMealAsUsual(store: LocalStore, day: Pick<NutritionDay, 'date' | 'dayType' | 'meals' | 'targets' | 'targetsSource'>, meal: Pick<MealSlot, 'meal'>): Promise<{ count: number; undo: () => Promise<void> }> {
  const items = await mealAsPlanItems(store, day.date, meal)
  if (items.length === 0) return { count: 0, undo: async () => {} }
  const current = await myPlanOn(store, day.date, day.dayType, day.meals.map((entry) => entry.meal), day.targetsSource === 'personal' ? day.targets : null)
  const before = current.meals.find((entry) => entry.meal === meal.meal)?.items ?? []
  // Një artikull i ngrënë siç ishte në plan mban njësinë e vet ("1 kanoçe"), jo gramët.
  const kept = new Map<string, MyPlanItem>()
  for (const item of before) kept.set(`food:${await planFoodId(store, item.food)}`, item)
  const next = items.map((item) => {
    const same = kept.get(item.food)
    // Gramët e ditarit rrumbullakohen me hapin 10 g: deri 5 g larg është e njëjta sasi.
    return same && Math.abs(same.grams - item.grams) <= 5 ? same : item
  })
  const undo = await savePlanMeal(store, day.date, day.dayType, meal.meal, next)
  return { count: items.length, undo }
}
