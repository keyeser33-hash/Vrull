import type { MealKey } from '@/nutrition/meals'
import type { MyPlanItem } from './my-plan'
import { readSchedule, type StoredMealPlan } from './schedule-settings'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Plani sipas ditës së javës (V237c): një ditë e javës mund të ketë vaktet e veta, mbi planin e ditës së stërvitjes ose
// të pushimit. Ruhet te `user_settings.meal_plan`, një çelës për ditë (`weekday_1` … `weekday_7`), që dy telefona të
// bashkohen ditë për ditë. Kufiri, si te `byDay` (V208): versioni i mëparshëm nuk i njeh këta çelësa dhe i heq kur
// shkruan `meal_plan` (p.sh. "E kapërceva"), që sinkronizimi i fshin edhe këtu; ditët e veçanta mbeten vetëm kur të dy
// telefonat janë përditësuar.
// Vetëm vaktet e ndryshuara ruhen (si te V202); `{}` = dita ekziston pa ndryshime. Dita e javës
// është ajo e datës së ditës së ushqimit (V46), jo e kalendarit pas mesnate. Kush lexon "çfarë vaktesh ka kjo datë" shkon
// te `myPlanOn` (`my-plan.ts`).

export type WeekdayMeals = Partial<Record<MealKey, MyPlanItem[]>>
export type WeekdayKey = `weekday_${1 | 2 | 3 | 4 | 5 | 6 | 7}`

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const
export const weekdayKey = (weekday: number) => `weekday_${weekday}` as WeekdayKey
/** Dita ISO (1 = e hënë … 7 = e diel) e një date "2026-12-27". */
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).getDay() || 7

/** Ditët e javës me vaktet e veta, sipas radhës. */
export const planWeekdays = (plan: Partial<Record<WeekdayKey, WeekdayMeals>>): number[] => WEEKDAYS.filter((weekday) => plan[weekdayKey(weekday)])

/** A ka ndonjë ditë e javës vakte të ndryshuara. */
export const hasWeekdayMeals = (plan: StoredMealPlan) => planWeekdays(plan).some((weekday) => Object.keys(plan[weekdayKey(weekday)]!).length > 0)

async function patch(store: LocalStore, values: Partial<Record<WeekdayKey, WeekdayMeals | undefined>>) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'meal_plan', values)
}

/** Shton një ditë të veçantë, ende pa ndryshime; kur ekziston, mbetet siç është. */
export async function addWeekday(store: LocalStore, weekday: number) {
  const key = weekdayKey(weekday)
  if (!(await readSchedule(store)).plan[key]) await patch(store, { [key]: {} })
}

export async function removeWeekday(store: LocalStore, weekday: number) {
  await patch(store, { [weekdayKey(weekday)]: undefined })
}

/** Ruan vetëm atë vakt të asaj dite; kthen "Zhbëj". */
export async function saveWeekdayMeal(store: LocalStore, weekday: number, meal: MealKey, items: MyPlanItem[]): Promise<() => Promise<void>> {
  const key = weekdayKey(weekday)
  const before = (await readSchedule(store)).plan[key]
  await patch(store, { [key]: { ...before, [meal]: items } })
  return async () => {
    const now = { ...(await readSchedule(store)).plan[key] }
    if (before?.[meal]) now[meal] = before[meal]
    else delete now[meal]
    await patch(store, { [key]: before ? now : undefined })
  }
}

/** Një vakt kthehet te plani i zakonshëm; vaktet e tjera të asaj dite dhe vetë dita mbeten. */
export async function clearWeekdayMeal(store: LocalStore, weekday: number, meal: MealKey) {
  const key = weekdayKey(weekday)
  const day = (await readSchedule(store)).plan[key]
  if (!day?.[meal]) return
  const next = { ...day }
  delete next[meal]
  await patch(store, { [key]: next })
}

/** Vaktet e ndryshuara të ditëve të veçanta kthehen te baza (V106); ditët mbeten. */
export async function clearWeekdayMeals(store: LocalStore) {
  const { plan } = await readSchedule(store)
  await patch(store, Object.fromEntries(planWeekdays(plan).map((weekday) => [weekdayKey(weekday), {}])))
}
