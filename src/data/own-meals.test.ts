import { createFakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { logFood, nutritionDay } from './nutrition'
import { mealPortions, ownMeals, removeOwnMeal, renameOwnMeal, saveOwnMeal } from './own-meals'
import { completeOnboarding } from './profile'
import { logPortion, logQuickMacros } from './quick-food'
import { createLocalStore } from './store'
import { createSync } from './sync'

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

  it('emrat vetëm me emoji nuk janë i njëjti emër: secili mban vaktin e vet', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await logFood(store, { date: TODAY, meal: 'dinner', foodId: cheese, grams: 100 })
    await saveOwnMeal(store, '🍕', await mealPortions(store, TODAY, 'lunch'))
    await saveOwnMeal(store, '🥗', await mealPortions(store, TODAY, 'dinner'))
    expect((await ownMeals(store)).map((meal) => [meal.name, meal.items[0].name]).sort()).toEqual([['🍕', 'Bukë'], ['🥗', 'Djathë']].sort())
    // I njëjti emoji mbetet i njëjti emër.
    await saveOwnMeal(store, ' 🍕 ', await mealPortions(store, TODAY, 'dinner'))
    expect(await ownMeals(store)).toHaveLength(2)
  })

  it('emri i një vakti tjetër nuk merret: riemërtimi kthen false dhe asgjë nuk ndryshon', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 40 })
    await logFood(store, { date: TODAY, meal: 'dinner', foodId: cheese, grams: 100 })
    const { id } = (await saveOwnMeal(store, 'Dreka e punës', await mealPortions(store, TODAY, 'lunch')))!
    await saveOwnMeal(store, 'Darka', await mealPortions(store, TODAY, 'dinner'))
    expect(await renameOwnMeal(store, id, ' darka')).toBe(false)
    expect((await ownMeals(store)).map((meal) => meal.name)).toEqual(['Darka', 'Dreka e punës'])
    // I njëjti vakt me shkrim tjetër lejohet.
    expect(await renameOwnMeal(store, id, 'Dreka e Punës')).toBe(true)
    expect((await ownMeals(store)).map((meal) => meal.name)).toEqual(['Darka', 'Dreka e Punës'])
  })

  it('një regjistrim që fleta e tregon te ky vakt (pas stërvitjes, ditë pushimi) ruhet bashkë me të', async () => {
    const { store, bread, cheese } = await setup()
    await logFood(store, { date: TODAY, meal: 'post_workout', foodId: bread, grams: 80 })
    const shown = (await nutritionDay(store, TODAY, NOON)).meals.find((slot) => slot.entries.length > 0)!
    expect(shown.meal).not.toBe('post_workout')
    expect((await mealPortions(store, TODAY, shown.meal)).map((item) => [item.name, item.grams])).toEqual([['Bukë', 80]])
    await logFood(store, { date: TODAY, meal: shown.meal, foodId: cheese, grams: 50 })
    expect((await mealPortions(store, TODAY, shown.meal)).map((item) => item.name)).toEqual(['Bukë', 'Djathë'])
  })
})

describe('vaktet e mia në dy telefona (V119)', () => {
  function phone(remote: ReturnType<typeof createFakeRemote>) {
    const db = createDatabase(`own-meals-phone-${crypto.randomUUID()}`)
    let clock = Date.parse('2026-12-01T08:00:00.000Z')
    const now = () => new Date(clock)
    const store = createLocalStore(db, { userId: () => USER, now })
    const at = (time: string) => {
      clock = Date.parse(`2026-12-01T${time}.000Z`)
    }
    return { store, at, sync: createSync({ db, remote, userId: () => USER, now }) }
  }
  type Phone = ReturnType<typeof phone>
  const contents = async (device: Phone) => (await ownMeals(device.store)).map((meal) => [meal.name, ...meal.items.map((item) => `${item.name} ${item.grams}`)])
  const inTurn = async (...devices: Phone[]) => {
    for (const device of devices) expect(await device.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
  }

  /** Vakti "Sanduiçi" me dy ushqime në të dy telefonat; pastaj pa rrjet. */
  async function twoPhones() {
    const remote = createFakeRemote()
    const [a, b] = [phone(remote), phone(remote)]
    const food = async (name: string) => (await a.store.put('foods', { source: 'custom', source_id: null, name, brand: null, kcal: 200, protein_g: 10, carbs_g: 5, fat_g: 2, serving_g: null, serving_label: null })).id
    const ids = { bread: await food('Bukë'), cheese: await food('Djathë'), egg: await food('Vezë'), rice: await food('Oriz') }
    const items = (...rows: [keyof typeof ids, number][]) => rows.map(([name, grams]) => ({ foodId: ids[name], name, sourceId: null, grams, servings: null, kcal: 0, proteinG: 0 }))
    await saveOwnMeal(a.store, 'Sanduiçi', items(['bread', 80], ['cheese', 40]))
    await inTurn(a, b)
    expect(await contents(b)).toEqual([['Sanduiçi', 'Bukë 80', 'Djathë 40']])
    remote.offline = true
    return { remote, a, b, items }
  }

  it.each([
    { order: 'B e ruajti më vonë', timeA: '08:10:00', timeB: '08:20:00', expected: ['Sanduiçi', 'Oriz 150'] },
    { order: 'A e ruajti më vonë', timeA: '08:20:00', timeB: '08:10:00', expected: ['Sanduiçi', 'Vezë 100', 'Oriz 60'] },
  ])('i njëjti vakt i zëvendësuar në të dy pa rrjet: mbetet ruajtja më e re, jo bashkimi ($order)', async ({ timeA, timeB, expected }) => {
    const { remote, a, b, items } = await twoPhones()
    a.at(timeA)
    await saveOwnMeal(a.store, 'Sanduiçi', items(['egg', 100], ['rice', 60]))
    b.at(timeB)
    await saveOwnMeal(b.store, 'Sanduiçi', items(['rice', 150]))
    remote.offline = false
    await inTurn(a, b, a)
    expect(await contents(a)).toEqual([expected])
    expect(await contents(b)).toEqual([expected])
  })

  it('ruajtja e mbuluar e telefonit tjetër nuk del kur vakti hiqet ose merr një emër tjetër', async () => {
    const { remote, a, b, items } = await twoPhones()
    a.at('08:10:00')
    await saveOwnMeal(a.store, 'Sanduiçi', items(['egg', 100]))
    b.at('08:20:00')
    await saveOwnMeal(b.store, 'Sanduiçi', items(['rice', 150]))
    remote.offline = false
    await inTurn(a, b, a)
    const [meal] = await ownMeals(a.store)
    a.at('08:30:00')
    const undo = await removeOwnMeal(a.store, meal.id)
    expect(await contents(a)).toEqual([])
    await undo()
    expect(await contents(a)).toEqual([['Sanduiçi', 'Oriz 150']])
    b.at('08:40:00')
    expect(await renameOwnMeal(b.store, meal.id, 'Drekë')).toBe(true)
    expect(await contents(b)).toEqual([['Drekë', 'Oriz 150']])
  })

  it('heqja dhe "Zhbëj" kthejnë të njëjtët rreshta, edhe te serveri', async () => {
    const { remote, a, b } = await twoPhones()
    a.at('08:10:00')
    const [meal] = await ownMeals(a.store)
    const undo = await removeOwnMeal(a.store, meal.id)
    remote.offline = false
    await inTurn(a, b)
    expect(await contents(b)).toEqual([])
    await undo()
    await inTurn(a, b)
    expect(await contents(b)).toEqual([['Sanduiçi', 'Bukë 80', 'Djathë 40']])
    expect(remote.rows('recipe_items')).toHaveLength(2)
  })
})
