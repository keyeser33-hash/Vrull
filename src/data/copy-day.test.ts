import { describe, expect, it } from 'vitest'
import { copyDay, copyMeals, copySources } from './copy-day'
import { createDatabase } from './db'
import { createCustomFood } from './foods'
import { logFood, nutritionDay } from './nutrition'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'

// Kopjimi i një dite (V237b).
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)
const TODAY = '2026-12-09'
const MONDAY = '2026-12-07'

async function setup() {
  const store = createLocalStore(createDatabase(`copy-day-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(TODAY, '14:00') })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => at('2026-12-01', '08:00'))
  const rice = await createCustomFood(store, { name: 'Oriz', kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, servingG: 100 })
  const powder = await createCustomFood(store, { name: 'Pluhur', kcal: 400, proteinG: 80, carbsG: 8, fatG: 6, servingG: 30 })
  await store.put('foods', { id: powder, source_id: 'supplement:abc' })
  await logFood(store, { date: MONDAY, meal: 'breakfast_1', foodId: rice, grams: 50 })
  await logFood(store, { date: MONDAY, meal: 'lunch', foodId: rice, grams: 200 })
  await logFood(store, { date: MONDAY, meal: 'lunch', foodId: powder, grams: 30 })
  await store.put('water_logs', { date: MONDAY, ml: 250, logged_at: at(MONDAY, '10:00').toISOString() })
  await logFood(store, { date: TODAY, meal: 'lunch', foodId: rice, grams: 80 })
  return { store, rice }
}

const rows = async (store: Awaited<ReturnType<typeof setup>>['store'], date: string) =>
  (await store.where('diary_entries', 'date', date)).map((row) => `${row.meal} ${row.grams} ${row.kcal}`).sort()

describe('kopjimi i një dite (V237b)', () => {
  it('ofron ditët e shkuara me ushqime dhe vaktet e tyre, pa suplementet', async () => {
    const { store } = await setup()
    expect(await copySources(store, TODAY)).toEqual([{ date: MONDAY, meals: 2, kcal: 325 }])
    const { meals } = await copyMeals(store, MONDAY)
    expect(meals.map((meal) => [meal.meal, meal.kcal, meal.entries.length])).toEqual([
      ['breakfast_1', 65, 1],
      ['lunch', 260, 1],
    ])
  })

  it('shton te vaktet e sotme pa zëvendësuar; "Zhbëj" heq vetëm ato të kopjuarat', async () => {
    const { store } = await setup()
    const water = await store.all('water_logs')
    const result = await copyDay(store, MONDAY, TODAY, ['lunch', 'breakfast_1'])
    expect(result).toMatchObject({ meals: 2, kcal: 325 })
    expect(await rows(store, TODAY)).toEqual(['breakfast_1 50 65', 'lunch 200 260', 'lunch 80 104'])
    expect(await store.all('water_logs')).toEqual(water)
    expect(await rows(store, MONDAY)).toHaveLength(3)
    await result.undo()
    expect(await rows(store, TODAY)).toEqual(['lunch 80 104'])
  })

  it('shënon vaktet që sot kanë tashmë ushqime, pa suplementet', async () => {
    const { store } = await setup()
    expect((await copyMeals(store, MONDAY, TODAY)).meals.map((meal) => [meal.meal, meal.loggedToday])).toEqual([
      ['breakfast_1', false],
      ['lunch', true],
    ])
    const powder = (await store.all('foods')).find((food) => food.source_id === 'supplement:abc')!
    await logFood(store, { date: TODAY, meal: 'breakfast_1', foodId: powder.id, grams: 30 })
    expect((await copyMeals(store, MONDAY, TODAY)).meals[0].loggedToday).toBe(false)
  })

  it('kopjon vetëm vaktet e zgjedhura', async () => {
    const { store } = await setup()
    expect((await copyDay(store, MONDAY, TODAY, ['breakfast_1'])).meals).toBe(1)
    expect(await rows(store, TODAY)).toEqual(['breakfast_1 50 65', 'lunch 80 104'])
    expect((await nutritionDay(store, TODAY, store.now())).totals.kcal).toBe(169)
  })
})
