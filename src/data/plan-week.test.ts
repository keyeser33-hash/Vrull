import { describe, expect, it } from 'vitest'
import { currentI18n } from '@/i18n'
import { planReminders } from '@/reminders/plan'
import { createDatabase } from './db'
import { mergeServerRow, trackChanges } from './field-merge'
import { saveMealAsUsual } from './meal-move'
import { hasCustomPlan, myPlanTotals, savePlanMeal, switchPlanBase, userFoodItem } from './my-plan'
import { logTemplateMeal, nutritionDay, planDay, weekdayPlanDay } from './nutrition'
import { addWeekday, clearWeekdayMeal, removeWeekday, saveWeekdayMeal } from './plan-week'
import { completeOnboarding } from './profile'
import { reminderInput } from './reminders'
import { readSchedule, saveSchedule, setMealSkipped } from './schedule-settings'
import { shoppingData } from './shopping'
import { createLocalStore } from './store'

// Plani sipas ditës së javës (V237c).
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)
// E mërkurë 9 dhjetor (pushim); e diela është 13 dhjetor.
const WEDNESDAY = '2026-12-09'
const SATURDAY = '2026-12-12'
const SUNDAY = '2026-12-13'

async function setup(now = at(WEDNESDAY, '09:00')) {
  let clock = now
  const store = createLocalStore(createDatabase(`plan-week-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => at('2026-12-01', '08:00'))
  return { store, setNow: (next: Date) => (clock = next) }
}

const chicken = userFoodItem({ id: 'f-chicken', name: 'Gjoks pule', sourceId: null, per100: { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6 } }, 200)
const foods = async (store: Awaited<ReturnType<typeof setup>>['store'], date: string, meal = 'lunch') =>
  (await nutritionDay(store, date, store.now())).meals.find((slot) => slot.meal === meal)!.template.map((line) => line.food)

describe('plani sipas ditës së javës (V237c)', () => {
  it('një plan pa ditë të veçanta lexohet si më parë', async () => {
    const { store } = await setup()
    const day = await nutritionDay(store, SUNDAY, store.now())
    expect(day.weekdayPlan).toBeNull()
    expect(day.planCustom).toBe(false)
    expect(await foods(store, SUNDAY)).toEqual(await foods(store, WEDNESDAY))
  })

  it('e diela ka vaktet e veta; ditët e tjera dhe pamja e llojit nuk preken', async () => {
    const { store } = await setup()
    const usual = await foods(store, WEDNESDAY)
    await addWeekday(store, 7)
    expect(await foods(store, SUNDAY)).toEqual(usual)
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    expect(await foods(store, SUNDAY)).toEqual(['food:f-chicken'])
    expect(await foods(store, SUNDAY, 'dinner')).toEqual(await foods(store, WEDNESDAY, 'dinner'))
    expect(await foods(store, WEDNESDAY)).toEqual(usual)
    expect(await foods(store, SATURDAY)).toEqual(usual)
    const sunday = await nutritionDay(store, SUNDAY, store.now())
    expect(sunday).toMatchObject({ weekdayPlan: 7, planCustom: true })
    expect((await planDay(store, 'rest', at(SUNDAY, '09:00'))).meals.find((slot) => slot.meal === 'lunch')!.template.map((line) => line.food)).toEqual(usual)
    expect((await weekdayPlanDay(store, 7, store.now())).date).toBe(SUNDAY)
    expect(await hasCustomPlan(store)).toBe(true)
    await removeWeekday(store, 7)
    expect(await foods(store, SUNDAY)).toEqual(usual)
    expect(await hasCustomPlan(store)).toBe(false)
  })

  it('pas mesnate vlen dita e javës e ditës së ushqimit', async () => {
    const { store, setNow } = await setup()
    await saveWeekdayMeal(store, 6, 'lunch', [chicken])
    setNow(at(SUNDAY, '01:00'))
    const day = await weekdayPlanDay(store, 6, store.now())
    expect(day).toMatchObject({ date: SATURDAY, weekdayPlan: 6, isToday: true })
  })

  it('"Si në plan", "Ruaje te Plani im" dhe "si të zakonshmin" shkojnë te dita e javës', async () => {
    const { store } = await setup(at(SUNDAY, '09:00'))
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    await logTemplateMeal(store, SUNDAY, 'lunch')
    const day = await nutritionDay(store, SUNDAY, store.now())
    const lunch = day.meals.find((slot) => slot.meal === 'lunch')!
    expect(lunch.totals.kcal).toBeCloseTo(myPlanTotals([{ meal: 'lunch', items: [chicken] }]).kcal, 0)
    await savePlanMeal(store, SUNDAY, day.dayType, 'dinner', [chicken])
    await saveMealAsUsual(store, day, lunch)
    expect(await store.all('meal_templates')).toEqual([])
    expect(Object.keys((await readSchedule(store)).plan.weekday_7 ?? {}).sort()).toEqual(['dinner', 'lunch'])
  })

  it('oraret dhe "E kapërceva" nuk e humbin planin e ditës', async () => {
    const { store } = await setup()
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    const current = await readSchedule(store)
    await saveSchedule(store, { wakeTime: current.wakeTime, sleepTime: current.sleepTime, trainingTimes: current.trainingTimes, plan: { removed: ['snack_am'], times: {} } }, WEDNESDAY)
    await setMealSkipped(store, WEDNESDAY, 'lunch', true)
    expect(await foods(store, SUNDAY)).toEqual(['food:f-chicken'])
  })

  it('një vakt kthehet te plani i zakonshëm pa prekur të tjerët, dhe dita mbetet', async () => {
    const { store } = await setup()
    const usual = await foods(store, WEDNESDAY)
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    await saveWeekdayMeal(store, 7, 'dinner', [chicken])
    await clearWeekdayMeal(store, 7, 'lunch')
    expect(await foods(store, SUNDAY)).toEqual(usual)
    expect(await foods(store, SUNDAY, 'dinner')).toEqual(['food:f-chicken'])
    await clearWeekdayMeal(store, 7, 'dinner')
    expect((await readSchedule(store)).plan.weekday_7).toEqual({})
  })

  // Kufiri i njohur (si `byDay` te V208): versioni i mëparshëm nuk i njeh `weekday_*` dhe i heq kur shkruan `meal_plan`.
  it('një shkrim i versionit të mëparshëm i heq ditët e veçanta edhe nga telefoni i ri', () => {
    const synced = { id: 's', user_id: USER, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', deleted_at: null, _dirty: 0 as const, meal_plan: { skipped: {}, weekday_7: { lunch: [] } } }
    const old = trackChanges('user_settings', synced, { ...synced, updated_at: '2026-12-02T08:00:00Z', _dirty: 1, meal_plan: { skipped: { '2026-12-02': ['lunch'] } } })
    expect(old._changed).toContain('meal_plan.weekday_7')
    const merged = mergeServerRow(old, synced, '2026-12-02T09:00:00Z', 'user_settings')
    expect(merged.meal_plan).not.toHaveProperty('weekday_7')
  })

  it('lista e blerjeve dhe rikujtuesit e ndjekin', async () => {
    const { store } = await setup()
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    const data = await shoppingData(store)
    expect(data.training + data.rest).toBe(7)
    expect(data.lines.find((line) => line.food === 'food:f-chicken')?.amount).toEqual({ kind: 'mass', grams: 200 })
    const input = await reminderInput(store, store.now())
    expect(Object.keys(input.smart!.dated!)).toEqual([SUNDAY])
    expect(input.smart!.dated![SUNDAY].lunch!.items.map((item) => item.name)).toEqual(['Gjoks pule'])
    expect(input.smart!.plan.rest!.lunch!.items.map((item) => item.name)).not.toContain('Gjoks pule')
    const sunday = planReminders(input, currentI18n()).filter((entry) => entry.kind === 'meal' && entry.data?.date === SUNDAY && entry.data?.meal === 'lunch')
    expect(sunday[0].body).toContain('Gjoks pule')
  })

  it('kalimi i bazës i kthen edhe vaktet e ditës, dita mbetet', async () => {
    const { store } = await setup()
    await saveWeekdayMeal(store, 7, 'lunch', [chicken])
    await switchPlanBase(store, 'vrull')
    expect((await readSchedule(store)).plan.weekday_7).toEqual({})
  })
})
