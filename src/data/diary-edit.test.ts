import { createDatabase } from './db'
import { logPlanList, logServing, logTemplateMeal, nutritionDay, takeOffDiaryEntry, updateDiaryAmount } from './nutrition'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { saveSupplement, setSupplementTaken } from './supplements'

// Ditari (V201, V202): ndryshimi dhe heqja e një regjistrimi me "Zhbëj", dhe regjistrimi i një liste të ndryshuar.
const USER = '11111111-1111-4111-8111-111111111111'
const DATE = '2026-12-09'

async function setup() {
  let time = Date.parse(`${DATE}T13:00:00`)
  const store = createLocalStore(createDatabase(`diary-edit-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date(time++) })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  return store
}
type Store = Awaited<ReturnType<typeof setup>>
const rows = async (store: Store) => (await store.where('diary_entries', 'date', DATE)).sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
const macros = ({ id, meal, logged_at, grams, servings, kcal, protein_g, carbs_g, fat_g }: Record<string, unknown>) => ({ id, meal, logged_at, grams, servings, kcal, protein_g, carbs_g, fat_g })

describe('ditari', () => {
  it('sasia e re shumëzon makrot e regjistruara, jo ushqimin e tanishëm; "Zhbëj" kthen të vjetrat saktë', async () => {
    const store = await setup()
    await logTemplateMeal(store, DATE, 'lunch')
    const [first] = await rows(store)
    // Ushqimi ndryshon pas regjistrimit: dita e shënuar nuk e ndjek.
    await store.put('foods', { id: String(first.food_id), kcal: 999 })
    const grams = Number(first.grams)
    const undo = await updateDiaryAmount(store, first.id, { grams: grams * 2 })
    const [changed] = await rows(store)
    expect(changed).toMatchObject({ id: first.id, meal: 'lunch', logged_at: first.logged_at, grams: grams * 2 })
    expect(changed.kcal).toBeCloseTo(Number(first.kcal) * 2, 0)
    expect(changed.protein_g).toBeCloseTo(Number(first.protein_g) * 2, 0)
    await undo!()
    expect(macros((await rows(store))[0])).toEqual(macros(first))
    expect(await updateDiaryAmount(store, first.id, { grams })).toBeNull()
  })

  it('me 0 g të vjetër merr vlerat e ushqimit; makrot e shpejta shumëzohen me porcionet', async () => {
    const store = await setup()
    const food = await store.put('foods', { source: 'custom', name: 'Oriz', kcal: 100, protein_g: 2, carbs_g: 20, fat_g: 1 })
    const empty = await store.put('diary_entries', { date: DATE, meal: 'lunch', food_id: food.id, grams: 0, kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, logged_at: `${DATE}T12:00:00.000Z` })
    await updateDiaryAmount(store, empty.id, { grams: 150 })
    expect((await store.get('diary_entries', empty.id))!).toMatchObject({ grams: 150, kcal: 150, protein_g: 3, carbs_g: 30, fat_g: 1.5 })
    await logServing(store, { date: DATE, meal: 'dinner', foodId: food.id, servings: 1, macros: { kcal: 400, proteinG: 30, carbsG: 40, fatG: 10 } })
    const quick = (await rows(store)).find((row) => row.meal === 'dinner')!
    await updateDiaryAmount(store, quick.id, { servings: 2 })
    expect((await store.get('diary_entries', quick.id))!).toMatchObject({ grams: null, servings: 2, kcal: 800, protein_g: 60 })
  })

  it('heqja kthen po atë rresht; te një pluhur heq edhe shenjën "E mora", dhe e kthen', async () => {
    const store = await setup()
    const supplementId = await saveSupplement(store, { name: 'Whey', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 30, timing: ['lunch'], macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1 }, countsAsFood: true })
    await setSupplementTaken(store, { date: DATE, supplementId, meal: 'lunch' }, true)
    const [entry] = await rows(store)
    const undo = await takeOffDiaryEntry(store, entry.id)
    expect(await rows(store)).toEqual([])
    expect(await store.where('supplement_logs', 'date', DATE)).toEqual([])
    await undo!()
    expect((await rows(store)).map((row) => row.id)).toEqual([entry.id])
    expect(await store.where('supplement_logs', 'date', DATE)).toHaveLength(1)
  })

  it('lista e ndryshuar regjistrohet si "Si në plan": pa pluhurin e marrë, me radhë 1 ms', async () => {
    const store = await setup()
    const day = await nutritionDay(store, DATE, new Date(`${DATE}T13:00:00`))
    const lunch = day.meals.find((meal) => meal.meal === 'lunch')!
    const items = lunch.template.map((line) => line.item)
    const changed = [{ ...items[0], grams: items[0].grams * 2, count: items[0].count * 2 }, ...items.slice(1)]
    const ids = await logPlanList(store, DATE, 'lunch', changed)
    const logged = await rows(store)
    expect(logged.map((row) => row.id)).toEqual(ids)
    expect(logged[0].grams).toBe(items[0].grams * 2)
    expect(Date.parse(String(logged[1].logged_at)) - Date.parse(String(logged[0].logged_at))).toBe(1)
    expect(await store.where('nutrition_targets', 'date', DATE)).toHaveLength(1)
  })
})
