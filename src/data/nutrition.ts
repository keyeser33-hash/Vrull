import { JIM_FOODS, type JimFoodKey, macrosFor, type Portion, sumMacros } from '@/nutrition/jim'
import { localDate, shiftDate } from '@/lib/calendar'
import { type DayFibre, dayFibre, fibrePer100 } from '@/nutrition/fibre'
import type { MealKey } from '@/nutrition/meals'
import { FOOD_DAY_LEAD_MINUTES, foodDate, foodDayChange, minutesInFoodDay, sessionFoodDate } from '@/nutrition/food-day'
import { servingCount } from '@/nutrition/dish'
import { PDF_FOODS, PDF_PREFIX, pdfKey } from '@/nutrition/pdf-swaps'
import { VRULL_FOODS, vrullKey } from '@/nutrition/vrull-plan'
import { mealSchedule } from '@/nutrition/schedule'
import { type DoseUnit, doseForMeal, type Evidence, supplementHoursOf } from '@/nutrition/supplements'
import { isPaused } from '@/program/pause'
import { bodyweightForTargets, type DayType, JIM_RANGE_KG, JIM_WEIGHT_KG, type Macros } from '@/nutrition/targets'
import { readDailyChoice } from './daily-state'
import { isDishFood } from './dish-source'
import { planServingText } from './foods'
import { naturalId } from './natural-id'
import { readPauses } from './pause'
import { readGaps } from './programme-gap'
import { inGap } from '@/program/missed-day'
import { readProfile } from './profile'
import { isFree, liveSessions } from './session-days'
import { doneTodayMinutes, plannedWorkoutMinutes } from './training'
import { mealPlanOn, readSchedule, skippedOn, trainingTimeOn } from './schedule-settings'
import { myPlanOn, type MyPlanItem } from './my-plan'
import { weekdayOf } from './plan-week'
import { isSupplementSource, markOfPowderRow, supplementIdOf, mealPowder, type Supplement, supplementList } from './supplements'
import { readTargetsProfile, targetsFor, type TargetsSource } from './targets-profile'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { pickedDate } from './today-pick'

// Dita e ushqimit (SPEC §9, TH-14 dhe TH-16): objektivat sipas peshës dhe llojit të ditës, vaktet
// me orë, shablloni i Jimit për çdo vakt dhe regjistrimet e ditarit. Makrot e një regjistrimi
// ruhen në momentin e regjistrimit, që historia të mos ndryshojë kur ndryshon një ushqim.

export interface DiaryEntry extends Macros {
  id: string
  /** Emri i ushqimit si ruhet; null kur ushqimi nuk gjendet më. Ekrani e thotë me `foodName`. */
  name: string | null
  /** `jim:<çelësi>` për ushqimet e shabllonit, kodi i produktit për Open Food Facts dhe USDA. */
  sourceId: string | null
  grams: number | null
  /** Porcioni i ushqimit, që sasia të thuhet me copë ("2 vezë"), jo vetëm me gramë. */
  servingG: number | null
  servingLabel: string | null
  /** Porcionet e shënuara te regjistrimi (V259f); null kur s'u numëruan. */
  servings: number | null
}

export interface TemplateLine extends Macros {
  /** Çelësi i ushqimit të Jimit ose `food:<id>` për një ushqim të përdoruesit (Plani im). */
  food: string
  /** Emri si ruhet; ekrani e përkthen me `foodName` sipas `sourceId`. */
  name: string
  sourceId: string | null
  portion: Portion
  /** Artikulli i Planit tim, për ndryshimin te faqja Plani im. */
  item: MyPlanItem
  grams: number
}

/** done: i regjistruar; next: i radhës; todo: më vonë; missed: ora e tij kaloi pa regjistrim; skipped: "E kapërceva" (V71). */
export type MealStatus = 'done' | 'next' | 'todo' | 'missed' | 'skipped'

export interface MealSupplement {
  id: string
  /** Emri si ruhet; ekrani e përkthen me `supplementName` kur është ai i planit. */
  name: string
  doseText: string
  doseAmount: number
  doseUnit: DoseUnit
  evidence: Evidence
  taken: boolean
  /** Pluhur proteine që numërohet te ushqimi (V39): "E mora" shton regjistrim te vakti. */
  powder: boolean
}

export interface MealSlot {
  meal: MealKey
  time: string
  /** Minutat nga mesnata e ditës së ushqimit (pas mesnate mbi 1440), si te `mealSchedule`. */
  minutes: number
  status: MealStatus
  entries: DiaryEntry[]
  totals: Macros
  template: TemplateLine[]
  templateTotals: Macros
  /** Suplementet aktive të këtij vakti (SPEC §10). */
  supplements: MealSupplement[]
}

/** Një orë suplementesh që nuk është vakt i ditës (V198): pa ushqim dhe jashtë numërimit të vakteve. */
export interface SupplementHour {
  meal: MealKey
  time: string
  minutes: number
  supplements: MealSupplement[]
}

/** Një orë me suplemente: vakt i planit, ose orë më vete (`offPlan`). */
export type SupplementSlot = SupplementHour & { offPlan: boolean }

export interface NutritionDay {
  date: string
  /** Data është dita e ushqimit e tanishme (V46), jo domosdoshmërisht data kalendarike. */
  isToday: boolean
  dayType: DayType
  dayTypeManual: boolean
  weightKg: number | null
  /** Jashtë 72,6–90,7 kg plani i Jimit mbetet, por objektivat ndryshojnë (vetëm me objektivat e Jimit). */
  outsideJimRange: boolean
  targets: Macros | null
  /** Nga kalkulatori (V32) ose nga totalet e Jimit (Q15). */
  targetsSource: TargetsSource
  /** Përdoruesi zgjodhi "Plani i Jimit" te Objektivat (V62): pa ftesën për kalkulatorin. */
  jimChosen: boolean
  /** Plani im i ndryshuar nga përdoruesi për këtë lloj dite (V34); përndryshe ai i Jimit. */
  planCustom: boolean
  /** Dita ISO e javës kur kjo datë ndjek planin e asaj dite (V237c); null = plani i llojit të ditës. */
  weekdayPlan: number | null
  totals: Macros
  meals: MealSlot[]
  next: MealSlot | null
  supplementHours: SupplementHour[]
}

/** Të gjitha orët me suplemente të ditës, sipas orës; çdo ekran i merr prej këtej. */
export function supplementSlots(day: Pick<NutritionDay, 'meals' | 'supplementHours'>): SupplementSlot[] {
  return [
    ...day.meals.filter((slot) => slot.supplements.length > 0).map(({ meal, time, minutes, supplements }) => ({ meal, time, minutes, supplements, offPlan: false })),
    ...day.supplementHours.map((slot) => ({ ...slot, offPlan: true })),
  ].sort((a, b) => a.minutes - b.minutes)
}

const toNumber = (value: unknown) => Number(value ?? 0)
const entryMacros = (row: LocalRow): Macros => ({
  kcal: toNumber(row.kcal),
  proteinG: toNumber(row.protein_g),
  carbsG: toNumber(row.carbs_g),
  fatG: toNumber(row.fat_g),
})

const savedMacros = (row: LocalRow): Macros => ({
  kcal: toNumber(row.kcal),
  proteinG: toNumber(row.protein_g),
  carbsG: toNumber(row.carbs_g),
  fatG: toNumber(row.fat_g),
})


/** Dita ISO e javës (1 = e hënë ... 7 = e diel) e një date "2026-12-07". */
const isoWeekday = (date: string) => new Date(`${date}T12:00:00`).getDay() || 7

/** Lloji i një dite: i zgjedhuri me dorë, përndryshe ditët e stërvitjes jashtë pauzës (V233). `ignorePause`: Plani im. */
export async function dayTypeFor(store: LocalStore, date: string, trainingDays: number[], ignorePause = false): Promise<{ dayType: DayType; manual: boolean; saved?: LocalRow }> {
  const [target] = await store.where('nutrition_targets', 'date', date)
  if (target?.is_manual && !(target.day_type === 'rest' && (await freeAfterPostponing(store, date)))) return { dayType: target.day_type as DayType, manual: true, saved: target }
  const saved = target
  // Një ditë e kaluar merr llojin sipas ditëve të stërvitjes së asaj kohe (V252).
  const then = (await readTargetsProfile(store)).past?.find((entry) => date < entry.until)
  const auto = await autoDayType(store, date, then?.trainingDays ?? trainingDays, ignorePause)
  return { dayType: auto, manual: false, saved: saved?.day_type === auto ? saved : undefined }
}

/**
 * "Shtyje për nesër" (V50) e shkruan ditën pushim, por një stërvitje e lirë e bën ditë stërvitjeje (V231c). Pushimi që e
 * zgjodhi vetë përdoruesi, para shtyrjes ose më pas te Ushqimi (`chooseDayType`), rri te vendimi si `prevToday` dhe mbetet.
 */
export async function freeAfterPostponing(store: LocalStore, date: string): Promise<boolean> {
  const choice = await readDailyChoice(store, date)
  if (choice?.choice !== 'tomorrow' || choice.prevToday === 'rest') return false
  return (await sessionsOfDay(store, date)).some((row) => isFree(row) && row.status !== 'skipped')
}

/** Seancat e një dite ushqimi (V46, V207): ato të datës dhe ato të nisura pas mesnate, para ndërrimit të ditës. */
export async function sessionsOfDay(store: LocalStore, date: string) {
  const [{ wakeTime }, same, after] = await Promise.all([readProfile(store), store.where('workout_sessions', 'date', date), store.where('workout_sessions', 'date', shiftDate(date, 1))])
  return (await liveSessions(store, [...same, ...after])).filter((row) => sessionFoodDate(row, wakeTime) === date)
}

async function autoDayType(store: LocalStore, date: string, trainingDays: number[], ignorePause: boolean): Promise<DayType> {
  // Stërvitja e zgjedhur për sot (V242) e bën ditën ditë stërvitjeje.
  const planned = trainingDays.includes(isoWeekday(date)) || (await pickedDate(store)) === date
  // Ditët e pauzës janë pushim (V233), edhe me një zgjedhje; një stërvitje e bërë e mbyll pauzën vetë (`readPauses`).
  // Edhe ditët mes dy programeve janë pushim (V253d).
  if (planned && (ignorePause || (!isPaused(await readPauses(store), date) && !inGap(await readGaps(store), date)))) return 'training'
  const sessions = await sessionsOfDay(store, date)
  return sessions.some((row) => row.status === 'completed' || row.status === 'in_progress') ? 'training' : 'rest'
}

async function weightFor(store: LocalStore, date: string) {
  const rows = (await store.all('body_measurements')).filter((row) => row.weight_kg !== null && row.weight_kg !== undefined)
  const weight = bodyweightForTargets(
    rows.map((row) => ({ date: String(row.date), weightKg: Number(row.weight_kg) })),
    date,
  )
  if (weight !== null) return weight
  // Hapat e parë pas mesnate (V46, V108): pesha e parë ka datën e kalendarit (nesër për ditën e ushqimit), por u
  // shkrua brenda kësaj dite të ushqimit; kjo ditë merr peshën e parë, që objektivat dhe Plani im të dalin që në fillim.
  const first = rows.reduce<(typeof rows)[number] | null>((earliest, row) => (!earliest || String(row.date) < String(earliest.date) ? row : earliest), null)
  if (!first || String(first.date) !== shiftDate(date, 1) || typeof first.created_at !== 'string') return null
  const { wakeTime } = await readProfile(store)
  return foodDate(new Date(first.created_at), wakeTime) === date ? Number(first.weight_kg) : null
}

/** Vakti i planit më afër një çasti (minuta nga mesnata e ditës së ushqimit). */
export function nearestMeal(planned: readonly { meal: MealKey; minutes: number }[], at: number): MealKey {
  return planned.reduce((best, entry) => (Math.abs(entry.minutes - at) < Math.abs(best.minutes - at) ? entry : best)).meal
}

/**
 * `weekday: false`: pa planin e ditës së javës, vetëm ai i llojit të ditës (Plani im › Stërvitje dhe Pushim).
 * `ignorePause`: sikur të mos kishte pauzë (V233).
 */
export async function nutritionDay(store: LocalStore, date: string, now: Date, options: { weekday?: boolean; ignorePause?: boolean } = {}): Promise<NutritionDay> {
  const [profile, targetsProfile, schedule] = await Promise.all([readProfile(store), readTargetsProfile(store), readSchedule(store)])
  const [{ dayType, manual, saved }, measuredKg, entries, foods, supplements, supplementLogs] = await Promise.all([
    dayTypeFor(store, date, profile.trainingDays, options.ignorePause),
    weightFor(store, date),
    store.where('diary_entries', 'date', date),
    store.all('foods'),
    supplementList(store),
    store.where('supplement_logs', 'date', date),
  ])
  const foodsById = new Map(foods.map((food) => [food.id, food]))
  const scheduleInput = {
    wakeTime: profile.wakeTime,
    sleepTime: profile.sleepTime,
    trainingTime: dayType === 'training' ? trainingTimeOn(schedule, date) : null,
    // Sot, pas stërvitjes së bërë, vlen zgjatja e saj (V267d); ditët e tjera, ajo që vjen.
    workoutMinutes: dayType === 'training' ? ((date === localDate(now) ? await doneTodayMinutes(store) : null) ?? (await plannedWorkoutMinutes(store))) : null,
    plan: mealPlanOn(schedule.plan, date),
  }
  const planned = mealSchedule(scheduleInput)
  const byLoggedAt = (a: LocalRow, b: LocalRow) => String(a.logged_at).localeCompare(String(b.logged_at))
  // Pesha e objektivave të ruajtura, që shënimet e ditës të përputhen me to.
  const weightKg = saved?.bodyweight_kg !== null && saved?.bodyweight_kg !== undefined ? Number(saved.bodyweight_kg) : measuredKg
  // Me "Plani i Jimit" (V62) objektivat nuk varen nga pesha.
  const jimChosen = targetsProfile.choice === 'jim'
  const computed = weightKg === null && !jimChosen ? null : targetsFor(targetsProfile, { weightKg: weightKg ?? JIM_WEIGHT_KG, dayType, date, sessionsPerWeek: profile.trainingDays.length })
  const targetsSource = computed?.source ?? (targetsProfile.from !== null && date >= targetsProfile.from ? 'personal' : 'jim')
  const targets = saved ? savedMacros(saved) : (computed?.macros ?? null)
  // Artikujt e çdo vakti vijnë nga Plani im (V34): plani i Jimit i shkallëzuar ose ai i përdoruesit.
  // Me objektivat e Jimit plani mbetet si në PDF (vlen për 72,6–90,7 kg); me ato personale shkallëzohet.
  const plan = await myPlanOn(store, options.weekday === false ? null : date, dayType, planned.map((entry) => entry.meal), targetsSource === 'personal' ? targets : null)
  const planByMeal = new Map(plan.meals.map((entry) => [entry.meal, entry.items]))

  // Dita e ushqimit (V46): pas mesnate, deri 3 orë para zgjimit, është ende dita e djeshme.
  const current = foodDate(now, profile.wakeTime)
  const today = date === current
  const nowMinutes = minutesInFoodDay(now, date)
  const minutesByMeal = new Map(planned.map((entry) => [entry.meal, entry.minutes]))
  const skipped = skippedOn(schedule.plan, date)
  // Asnjë regjistrim nuk bie: ai që ka vakt të paplanifikuar atë ditë (zhvendosur nga një ditë stërvitjeje,
  // ose lloji i ditës ndryshuar) shkon te vakti i planit më afër në kohë, sipas orës kur u shënua.
  const wakeMinutes = profile.wakeTime.split(':').reduce((sum, part, index) => sum + Number(part) * (index === 0 ? 60 : 1), 0)
  const dayStart = Math.max(0, wakeMinutes - FOOD_DAY_LEAD_MINUTES)
  const plannedKeys = new Set<string>(planned.map((entry) => entry.meal))
  const hours = supplementHoursOf(supplements, scheduleInput)
  const slotOf = (row: LocalRow): string => {
    if (plannedKeys.has(String(row.meal)) || planned.length === 0) return String(row.meal)
    // Pluhuri i një ore suplementesh (V198) shkon te vakti më afër asaj ore: "E mora" i mbrëmjes mund të zbatohet të nesërmen.
    const hour = hours.find((entry) => entry.meal === row.meal)
    if (hour) return nearestMeal(planned, hour.minutes)
    const logged = new Date(String(row.logged_at))
    let at = logged.getHours() * 60 + logged.getMinutes()
    if (Number.isNaN(at)) at = 0
    if (at < dayStart) at += 1440
    return nearestMeal(planned, at)
  }
  const mealSupplement = (supplement: Supplement, meal: MealKey): MealSupplement => ({
    id: supplement.id,
    name: supplement.name,
    ...doseForMeal(supplement, meal),
    doseUnit: supplement.doseUnit,
    evidence: supplement.evidence,
    taken: supplementLogs.some((row) => row.supplement_id === supplement.id && row.timing === meal),
    powder: supplement.countsAsFood && supplement.macros !== null,
  })
  const meals: MealSlot[] = planned.map(({ meal, time, minutes }) => {
    const rows = entries.filter((row) => slotOf(row) === meal).sort(byLoggedAt)
    const list = rows.map((row) => {
      const food = foodsById.get(String(row.food_id))
      return {
        id: row.id,
        name: food ? String(food.name) : null,
        sourceId: (food?.source_id as string | null | undefined) ?? null,
        grams: row.grams === null || row.grams === undefined ? null : Number(row.grams),
        servingG: food?.serving_g ? Number(food.serving_g) : null,
        servingLabel: (food?.serving_label as string | null | undefined) ?? null,
        // Porcionet e shënuara atë ditë (V259f); te makrot e shpejta, sa porcione u ngrënë.
        servings: row.servings === null || row.servings === undefined ? null : Number(row.servings),
        ...entryMacros(row),
      }
    })
    const template: TemplateLine[] = (planByMeal.get(meal) ?? []).map((item) => ({
      food: item.food,
      name: item.name,
      sourceId: item.sourceId,
      portion: { count: item.count, unit: item.unit },
      grams: item.grams,
      item,
      ...macrosFor(item.per100, item.grams),
    }))
    return {
      meal,
      time,
      minutes,
      // Proteina e shënuar "E mora" nuk e bën vaktin të ngrënë (V39).
      // Një vakt i kapërcyer (V71) mbyllet pa ushqim; një regjistrim i mëvonshëm e bën sërish të ngrënë.
      status: list.some((entry) => !isSupplementSource(entry.sourceId)) ? 'done' : skipped.includes(meal) ? 'skipped' : 'todo',
      entries: list,
      totals: sumMacros(list),
      template,
      templateTotals: sumMacros(template),
      supplements: supplements.filter((supplement) => supplement.enabled && supplement.timing.includes(meal)).map((supplement) => mealSupplement(supplement, meal)),
    }
  })

  // I radhës: vakti i parë pa regjistrim që nuk ka kaluar më shumë se 1 orë. Për ditët e kaluara
  // asnjë; për ato të ardhshme i pari pa regjistrim.
  const past = date < current
  const minutesOf = (meal: MealSlot) => minutesByMeal.get(meal.meal) ?? 0
  const next = past ? undefined : meals.find((meal) => meal.status === 'todo' && (!today || minutesOf(meal) >= nowMinutes - 60))
  for (const meal of meals) {
    if (meal === next) meal.status = 'next'
    else if (meal.status === 'todo' && (past || (today && minutesOf(meal) < nowMinutes - 60))) meal.status = 'missed'
  }

  return {
    date,
    isToday: today,
    dayType,
    dayTypeManual: manual,
    weightKg,
    outsideJimRange: targetsSource === 'jim' && weightKg !== null && (weightKg < JIM_RANGE_KG.min || weightKg > JIM_RANGE_KG.max),
    targets,
    targetsSource,
    jimChosen,
    planCustom: plan.custom,
    weekdayPlan: plan.weekday,
    totals: sumMacros(meals.flatMap((meal) => meal.entries)),
    meals,
    next: next ?? null,
    supplementHours: hours.map(({ meal, time, minutes, supplements: items }) => ({
      meal,
      time,
      minutes,
      supplements: items.map((supplement) => mealSupplement(supplement, meal)),
    })),
  }
}

/** Objektivat e ditës ruhen (me dorë ose me regjistrimin e parë), që grafiku të mos ndryshojë pas faktit. */
export async function saveTargets(store: LocalStore, date: string, dayType: DayType, manual: boolean) {
  const weightKg = await weightFor(store, date)
  const [existing] = await store.where('nutrition_targets', 'date', date)
  if (existing && !manual && (existing.is_manual || existing.day_type === dayType)) return
  if (weightKg === null) return
  const [profile, targetsProfile] = await Promise.all([readProfile(store), readTargetsProfile(store)])
  const targets = targetsFor(targetsProfile, { weightKg, dayType, date, sessionsPerWeek: profile.trainingDays.length }).macros
  await store.put('nutrition_targets', {
    id: existing?.id,
    date,
    day_type: dayType,
    kcal: targets.kcal,
    protein_g: targets.proteinG,
    carbs_g: targets.carbsG,
    fat_g: targets.fatG,
    bodyweight_kg: weightKg,
    is_manual: manual,
  })
}

/** Dita e stërvitjes ose e pushimit, me një prekje; vlen vetëm për atë datë. */
export async function setDayType(store: LocalStore, date: string, dayType: DayType) {
  await saveTargets(store, date, dayType, true)
}

/** Ushqimi i shabllonit si ushqim i përdoruesit, një herë për çdo artikull. */
/** Ushqimi i një artikulli të shabllonit: i Jimit (`jim:<çelësi>`) ose i zëvendësimeve të PDF-së (`pdf:<çelësi>`). */
/** Rreshti te foods për një ushqim të planit: `food:<id>` është vetë ushqimi; çelësat e Jimit dhe të PDF-së krijohen një herë. */
export async function planFoodId(store: LocalStore, food: string): Promise<string> {
  return food.startsWith('food:') ? food.slice('food:'.length) : templateFood(store, food)
}

async function templateFood(store: LocalStore, food: string) {
  const pdf = pdfKey(food)
  const vrull = vrullKey(food)
  // Plani i Vrullit (V106): `vrull:<çelësi>` me vlerat e Listës së Vrullit.
  const sourceId = pdf ? `${PDF_PREFIX}${pdf}` : vrull ? food : `jim:${food}`
  const [existing] = await store.where('foods', '[source+source_id]', ['template', sourceId])
  if (existing) return existing.id
  const values = pdf ? PDF_FOODS[pdf] : vrull ? VRULL_FOODS[vrull] : JIM_FOODS[food as JimFoodKey]
  // Id nga çelësi natyror (përdoruesi, burimi, çelësi): dy telefona që regjistrojnë të njëjtin artikull pa u sinkronizuar
  // shkruajnë të njëjtin rresht, që `foods_source_unique` i serverit të mos refuzojë të dytin (MESIMET › id natyrore).
  const userId = store.userId()
  const serving = planServingText(sourceId)
  const row = await store.put('foods', {
    ...(userId ? { id: await naturalId(['foods', userId, 'template', sourceId]) } : {}),
    source: 'template',
    source_id: sourceId,
    name: values.name,
    kcal: values.kcal,
    protein_g: values.proteinG,
    carbs_g: values.carbsG,
    fat_g: values.fatG,
    // Njësia e planit (V204), që "2 vezë" të mbeten dy vezë edhe pas regjistrimit.
    serving_g: serving?.grams ?? null,
    serving_label: serving?.label ?? null,
  }, { revive: true })
  return row.id
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** Sa porcione të gatimit janë këta gramë sot (V259f): ruhen te regjistrimi, që porcionet e reja të mos e ndryshojnë ditën. */
function dishPortions(food: LocalRow | undefined, grams: number): { servings?: number } {
  const count = food && isDishFood(food.source_id) ? servingCount(grams, Number(food.serving_g)) : null
  return count === null ? {} : { servings: count }
}

/** Vakti i planit në ditar me një prekje (Q18); artikujt pastaj ndryshohen një nga një. */
export const logTemplateMeal = (store: LocalStore, date: string, meal: MealKey) => logPlanList(store, date, meal)

/** Si "Si në plan", por me listën e dhënë (V202: artikujt e ndryshuar vetëm për sot); pa të, artikujt e planit. */
export async function logPlanList(store: LocalStore, date: string, meal: MealKey, list?: readonly MyPlanItem[]) {
  const day = await nutritionDay(store, date, store.now())
  // Proteina e përdoruesit e shënuar "E mora" zë vendin e pluhurit të planit (V39).
  const { supplement: powderTaken } = await mealPowder(store, date, meal)
  const source = list ?? (day.meals.find((entry) => entry.meal === meal)?.template ?? []).map((line) => line.item)
  const items = source.filter((item) => !(powderTaken && item.food === 'protein'))
  await saveTargets(store, date, day.dayType, false)
  const loggedAt = store.now().getTime()
  const rows = []
  for (const [index, item] of items.entries()) {
    const macros = macrosFor(item.per100, item.grams)
    const foodId = await planFoodId(store, item.food)
    rows.push({
      date,
      meal,
      food_id: foodId,
      grams: item.grams,
      ...dishPortions(await store.get('foods', foodId), item.grams),
      kcal: round1(macros.kcal),
      protein_g: round1(macros.proteinG),
      carbs_g: round1(macros.carbsG),
      fat_g: round1(macros.fatG),
      // Radha e artikujve ruhet me një milisekondë mes tyre.
      logged_at: new Date(loggedAt + index).toISOString(),
    })
  }
  return (await store.insertMany('diary_entries', rows)).map((row) => row.id)
}

/** Një ushqim me gramë në një vakt; makrot llogariten nga vlerat për 100 g dhe ruhen në regjistrim. */
export async function logFood(store: LocalStore, input: { date: string; meal: MealKey; foodId: string; grams: number }) {
  const food = await store.get('foods', input.foodId)
  if (!food) throw new Error('Ushqimi nuk gjendet.')
  const profile = await readProfile(store)
  const { dayType } = await dayTypeFor(store, input.date, profile.trainingDays)
  await saveTargets(store, input.date, dayType, false)
  const macros = macrosFor(
    { kcal: Number(food.kcal), proteinG: Number(food.protein_g), carbsG: Number(food.carbs_g), fatG: Number(food.fat_g) },
    input.grams,
  )
  await store.put('diary_entries', {
    date: input.date,
    meal: input.meal,
    food_id: input.foodId,
    grams: input.grams,
    ...dishPortions(food, input.grams),
    kcal: round1(macros.kcal),
    protein_g: round1(macros.proteinG),
    carbs_g: round1(macros.carbsG),
    fat_g: round1(macros.fatG),
    logged_at: store.now().toISOString(),
  })
}

/** Një porcion pa gramë (makrot e shpejta, V2-E2-16): makrot e porcionit ruhen te regjistrimi. */
export async function logServing(store: LocalStore, input: { date: string; meal: MealKey; foodId: string; servings: number; macros: Macros }) {
  const profile = await readProfile(store)
  const { dayType } = await dayTypeFor(store, input.date, profile.trainingDays)
  await saveTargets(store, input.date, dayType, false)
  await store.put('diary_entries', {
    date: input.date,
    meal: input.meal,
    food_id: input.foodId,
    grams: null,
    servings: input.servings,
    kcal: round1(input.macros.kcal * input.servings),
    protein_g: round1(input.macros.proteinG * input.servings),
    carbs_g: round1(input.macros.carbsG * input.servings),
    fat_g: round1(input.macros.fatG * input.servings),
    logged_at: store.now().toISOString(),
  })
}

/** Fibra e shënimeve të një dite (V246): vlera merret nga ushqimi siç është tani. */
export async function fibreOfDay(store: LocalStore, date: string): Promise<DayFibre> {
  const [entries, foods] = await Promise.all([store.where('diary_entries', 'date', date), store.all('foods')])
  const byId = new Map(foods.map((food) => [food.id, food]))
  return dayFibre(
    [...entries]
      .sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
      .map((entry) => {
        const food = byId.get(String(entry.food_id))
        return {
          name: food ? String(food.name) : null,
          sourceId: (food?.source_id as string | null | undefined) ?? null,
          grams: entry.grams === null || entry.grams === undefined ? null : Number(entry.grams),
          per100: fibrePer100(food),
        }
      }),
  )
}

export async function removeDiaryEntry(store: LocalStore, id: string) {
  await store.remove('diary_entries', id)
}

/**
 * Sasia e re e një regjistrimi (V201). Makrot shumëzohen nga ato që u regjistruan, jo nga ushqimi siç është sot; vetëm
 * kur sasia e vjetër ishte 0 merren nga ushqimi. Data, vakti dhe `logged_at` mbeten. Kthen "Zhbëj", që vendos vlerat e
 * vjetra siç ishin, ose null kur nuk ndryshon asgjë.
 */
export async function updateDiaryAmount(store: LocalStore, id: string, amount: { grams: number } | { servings: number }): Promise<(() => Promise<void>) | null> {
  const row = await store.get('diary_entries', id)
  if (!row) return null
  const byServings = 'servings' in amount
  const value = byServings ? amount.servings : amount.grams
  const old = toNumber(byServings ? row.servings : row.grams)
  if (!(value > 0) || value === old) return null
  let next: Macros
  if (old > 0) {
    const logged = entryMacros(row)
    const factor = value / old
    next = { kcal: logged.kcal * factor, proteinG: logged.proteinG * factor, carbsG: logged.carbsG * factor, fatG: logged.fatG * factor }
  } else {
    const food = await store.get('foods', String(row.food_id))
    if (!food) return null
    const factor = byServings ? value : value / 100
    next = { kcal: toNumber(food.kcal) * factor, proteinG: toNumber(food.protein_g) * factor, carbsG: toNumber(food.carbs_g) * factor, fatG: toNumber(food.fat_g) * factor }
  }
  const column = byServings ? 'servings' : 'grams'
  // Porcioni i asaj dite mbetet (V259f): numri i ri del nga gramët e porcionit të shënuar, jo nga porcioni i sotëm.
  const counted = toNumber(row.servings)
  const portions = byServings
    ? {}
    : counted > 0 && old > 0
      ? { servings: servingCount(value, old / counted) }
      : // Pa porcionin e asaj dite, një ditë e kaluar s'e merr atë të sotmin.
        String(row.date) < (await currentFoodDate(store, store.now()))
        ? {}
        : dishPortions(await store.get('foods', String(row.food_id)), value)
  const before = { id, [column]: row[column] ?? null, ...('servings' in portions ? { servings: row.servings ?? null } : {}), kcal: row.kcal ?? null, protein_g: row.protein_g ?? null, carbs_g: row.carbs_g ?? null, fat_g: row.fat_g ?? null }
  await store.put('diary_entries', { id, [column]: value, ...portions, kcal: round1(next.kcal), protein_g: round1(next.proteinG), carbs_g: round1(next.carbsG), fat_g: round1(next.fatG) })
  return async () => {
    await store.put('diary_entries', before)
  }
}

/**
 * Heq një regjistrim nga fleta e vaktit, me "Zhbëj" që kthen po atë rresht (V201). Te pluhuri i një suplementi ("E mora")
 * hiqet edhe shenja e atij vakti, që çipi të mos mbetet "i marrë" pa ushqim; zhbërja i kthen të dy.
 */
export async function takeOffDiaryEntry(store: LocalStore, id: string): Promise<(() => Promise<void>) | null> {
  const row = await store.get('diary_entries', id)
  if (!row) return null
  const food = await store.get('foods', String(row.food_id))
  const sourceId = (food?.source_id as string | null | undefined) ?? null
  const sameMark = async () => (isSupplementSource(sourceId) ? markOfPowderRow(store, row, supplementIdOf(sourceId!)) : [])
  const marks = await sameMark()
  const rows = [{ table: 'diary_entries' as const, id }, ...marks.map((mark) => ({ table: 'supplement_logs' as const, id: mark.id }))]
  await store.setDeleted(rows, true)
  return async () => {
    // Kur shenja u vu përsëri ndërkohë ("E mora"), ajo ka shkruar rreshtin e vet: i vjetri nuk kthehet si i dyti.
    if (marks.length > 0 && (await sameMark()).length > 0) return
    await store.setDeleted(rows, false)
  }
}

/** Faqja Objektivat (V2-E2-03): profili, pesha e sotme e objektivave dhe seancat në javë. */
export async function targetsPageData(store: LocalStore, date: string) {
  const [profile, targets, weightKg] = await Promise.all([readProfile(store), readTargetsProfile(store), weightFor(store, date)])
  return { targets, weightKg, sessionsPerWeek: profile.trainingDays.length }
}

/** Lloji i ditës dhe pesha e objektivave të një date (uji, V36), si te dita e ushqimit. */
export async function dayBasics(store: LocalStore, date: string): Promise<{ dayType: DayType; weightKg: number | null }> {
  const profile = await readProfile(store)
  const [{ dayType, saved }, measuredKg] = await Promise.all([dayTypeFor(store, date, profile.trainingDays), weightFor(store, date)])
  const weightKg = saved?.bodyweight_kg !== null && saved?.bodyweight_kg !== undefined ? Number(saved.bodyweight_kg) : measuredKg
  return { dayType, weightKg }
}

/** Objektivat e një date (kontrolli javor, V33): të ruajturat, ose ato që do të dilnin atë ditë. */
export async function dayTargets(store: LocalStore, date: string, as?: DayType): Promise<Macros | null> {
  const [profile, targetsProfile] = await Promise.all([readProfile(store), readTargetsProfile(store)])
  const [{ dayType, saved }, measuredKg] = await Promise.all([dayTypeFor(store, date, profile.trainingDays), weightFor(store, date)])
  // Me `as`: objektivat që do të kishte dita si ai lloj (pyetja e ditës së humbur, V38).
  if (saved && (as === undefined || as === dayType)) return savedMacros(saved)
  return measuredKg === null ? null : targetsFor(targetsProfile, { weightKg: measuredKg, dayType: as ?? dayType, date, sessionsPerWeek: profile.trainingDays.length }).macros
}

/** Pesha e objektivave të një date: mesatarja 7-ditore ose pesha e fundit (V32). */
export const targetsWeight = weightFor

/** Dita e ushqimit e tanishme sipas orës së zgjimit (V46). */
export async function currentFoodDate(store: LocalStore, now: Date): Promise<string> {
  return foodDate(now, (await readProfile(store)).wakeTime)
}

/**
 * Pas mesnate, kur dita e ushqimit është ende dita e djeshme (V46): ora kur nis dita e re ("HH:MM"), që kreu i
 * Ushqimit të thotë "Dje" dhe pse (V108). Ndryshe `null`.
 */
export async function lateNightUntil(store: LocalStore, now: Date): Promise<string | null> {
  const { wakeTime } = await readProfile(store)
  return foodDate(now, wakeTime) === localDate(now) ? null : foodDayChange(wakeTime)
}

/**
 * Plani im për një lloj dite (V34): dita e ushqimit e parë nga sot me atë lloj sipas ditëve të
 * stërvitjes, që vaktet, orët dhe objektivat të jenë ato të një dite të vërtetë. Pauza (V233) nuk e ndryshon planin:
 * dita e stërvitjes mbetet ajo që do të ishte.
 */
export async function planDay(store: LocalStore, dayType: DayType, now: Date): Promise<NutritionDay> {
  const profile = await readProfile(store)
  const start = foodDate(now, profile.wakeTime)
  const [year, month, day] = start.split('-').map(Number)
  // Dita e parë e këtij lloji nga sot; një ditë e ndryshuar me dorë (pushim në vend të stërvitjes) kapërcehet.
  let found: NutritionDay | null = null
  for (let offset = 0; offset < 14; offset++) {
    const iso = localDate(new Date(year, month - 1, day + offset))
    if (profile.trainingDays.includes(isoWeekday(iso)) !== (dayType === 'training')) continue
    const candidate = await nutritionDay(store, iso, now, { weekday: false, ignorePause: true })
    if (candidate.dayType === dayType) return candidate
    found ??= candidate
  }
  return found ?? nutritionDay(store, start, now, { weekday: false })
}

/** Plani im për një ditë të javës (V237c): dita e ushqimit e parë nga sot që bie atë ditë. */
export async function weekdayPlanDay(store: LocalStore, weekday: number, now: Date): Promise<NutritionDay> {
  const start = await currentFoodDate(store, now)
  return nutritionDay(store, shiftDate(start, (weekday - weekdayOf(start) + 7) % 7), now, { ignorePause: true })
}
