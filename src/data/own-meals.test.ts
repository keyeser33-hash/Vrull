import { createDatabase } from './db'
import { logFood, nutritionDay } from './nutrition'
import { mealPortions, ownMeals, removeOwnMeal, renameOwnMeal, saveOwnMeal } from './own-meals'
import { completeOnboarding } from './profile'
import { logPortion, logQuickMacros } from './quick-food'
import { createLocalStore } from './store'

// "Vaktet e mia" (V178): një vakt i regjistruar ruhet me emër dhe regjistrohet sërish i tëri, me sasitë e veta.
const USER = '11111111-1111-4111-8111-111111111111'
const TODAY = '2026-12-09'
const NOON = new Date('2026-12-09T12:40:00')

async function setup() {
  // Çdo shkrim një sekondë më vonë, që radha e regjistrimeve të jetë ajo e shkrimit.
  let ticks = 0
  const store = createLocalStore(createDatabase(`own-meals-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date(NOON.getTime() + 1000 * ticks++) })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  const food = async (name: string, kcal: number, source_id: string | null = null) =>
    (await store.put('foods', { source: 'custom', source_id, name, brand: null, kcal, protein_g: 10, carbs_g: 5, fat_g: 2, serving_g: null, serving_label: null })).id
  const bread = await food('Bukë', 250)
  const cheese = await food('Djathë', 300)
  return { store, bread, cheese, food }
}

describe('vaktet e mia', () => {
  it('vakti i regjistruar ruhet me sasitë e veta dhe regjistrohet sërish te një vakt tjetër', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: '2026-12-08', meal: 'breakfast_1', foodId: bread, grams: 80 })
    await logFood(store, { date: '2026-12-08', meal: 'breakfast_1', foodId: cheese, grams: 50 })
    await logQuickMacros(store, { date: '2026-12-08', meal: 'breakfast_1', name: 'Kafe me qumësht', kcal: 90, proteinG: 4, carbsG: 8, fatG: 4, favorite: false })
    await saveOwnMeal(store, 'Sanduiçi im', await mealPortions(store, '2026-12-08', 'breakfast_1'))

    const [meal] = await ownMeals(store)
    expect(meal).toMatchObject({ name: 'Sanduiçi im', kcal: 440 })
    expect(meal.items.map((item) => [item.name, item.grams, item.servings])).toEqual([['Bukë', 80, null], ['Djathë', 50, null], ['Kafe me qumësht', null, 1]])

    for (const portion of meal.items) await logPortion(store, { date: TODAY, meal: 'dinner', portion })
    const dinner = (await nutritionDay(store, TODAY, NOON)).meals.find((slot) => slot.meal === 'dinner')!
    expect(Math.round(dinner.totals.kcal)).toBe(440)
  })

  it('i njëjti ushqim dy herë te vakti bëhet një rresht; pluhuri i suplementeve mbetet jashtë', async () => {
    const { store, bread, food } = await setup()
    const powder = await food('Proteinë whey', 380, 'supplement:x')
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: powder, grams: 30 })
    expect((await mealPortions(store, TODAY, 'lunch')).map((item) => [item.name, item.grams])).toEqual([['Bukë', 80]])
  })

  it('emri pa hapësira anash; vakti bosh ose pa emër nuk ruhet', async () => {
    const { store, bread } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    const items = await mealPortions(store, TODAY, 'lunch')
    expect(await saveOwnMeal(store, '   ', items)).toBeNull()
    expect(await saveOwnMeal(store, 'Bosh', [])).toBeNull()
    await saveOwnMeal(store, '  Dreka e punës ', items)
    expect((await ownMeals(store)).map((meal) => meal.name)).toEqual(['Dreka e punës'])
  })

  it('i njëjti emër e zëvendëson përmbajtjen, që lista të mos ketë dy vakte me një emër', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await saveOwnMeal(store, 'Dreka e punës', await mealPortions(store, TODAY, 'lunch'))
    await logFood(store, { date: TODAY, meal: 'dinner', foodId: cheese, grams: 100 })
    const saved = await saveOwnMeal(store, 'dreka e punes', await mealPortions(store, TODAY, 'dinner'))
    const meals = await ownMeals(store)
    expect(meals).toHaveLength(1)
    expect(meals[0].items.map((item) => item.name)).toEqual(['Djathë'])
    expect(await store.all('recipe_items')).toHaveLength(1)
    // "Zhbëj" kthen vaktin që u zëvendësua.
    await saved!.undo()
    expect(await ownMeals(store)).toMatchObject([{ name: 'Dreka e punës', items: [{ name: 'Bukë', grams: 40 }] }])
  })

  it('ndryshimi i emrit, heqja dhe "Zhbëj"', async () => {
    const { store, bread } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    const { id } = (await saveOwnMeal(store, 'Dreka', await mealPortions(store, TODAY, 'lunch')))!
    await renameOwnMeal(store, id, 'Dreka e shpejtë')
    expect((await ownMeals(store))[0].name).toBe('Dreka e shpejtë')
    const undo = await removeOwnMeal(store, id)
    expect(await ownMeals(store)).toEqual([])
    expect(await store.all('recipe_items')).toEqual([])
    await undo()
    expect(await ownMeals(store)).toMatchObject([{ name: 'Dreka e shpejtë', items: [{ name: 'Bukë', grams: 40 }] }])
  })

  it('një ushqim i fshirë nuk e prish vaktin; vakti pa asnjë ushqim nuk del', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: cheese, grams: 20 })
    await saveOwnMeal(store, 'Dreka', await mealPortions(store, TODAY, 'lunch'))
    await store.remove('foods', bread)
    expect((await ownMeals(store))[0].items.map((item) => item.name)).toEqual(['Djathë'])
    await store.remove('foods', cheese)
    expect(await ownMeals(store)).toEqual([])
  })
})
