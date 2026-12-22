import commonFile from '@/catalog/data/foods-common.json'
import { decodeFile } from '@/catalog/decode'
import type { CatalogFile } from '@/catalog/types'
import { i18nFor } from '@/i18n'
import { boxContext, hasRows, isUnderstood, localDraft, logBoxDraft } from './ai-box'
import { createDatabase } from './db'
import { logFood, nutritionDay } from './nutrition'
import { mealPortions, saveOwnMeal } from './own-meals'
import { completeOnboarding } from './profile'
import { logQuickMacros } from './quick-food'
import { createLocalStore, type LocalStore } from './store'
import { ensureSupplements } from './supplements'
import { setTargetsChoice } from './targets-profile'

// Kutia pa AI (V177): teksti lexohet në telefon, me ushqimet e përdoruesit dhe Listën e Vrullit, dhe regjistrohet si
// drafti i AI-së.
const USER = '11111111-1111-4111-8111-111111111111'
const WEDNESDAY = '2026-12-09'
const NOON = new Date('2026-12-09T12:40:00')
const sq = i18nFor('sq')
const catalog = decodeFile(commonFile as unknown as CatalogFile)

async function setup() {
  const store = createLocalStore(createDatabase(`ai-box-local-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOON })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  await setTargetsChoice(store, 'jim', '2026-12-01')
  await ensureSupplements(store)
  return store
}
const read = async (store: LocalStore, text: string) => localDraft(store, text, await boxContext(store, NOON, sq), catalog, NOON, 'sq')

describe('leximi pa AI', () => {
  it('ushqimet shkojnë te vakti i thënë dhe te ditari, me ushqimin e Listës të ruajtur një herë', async () => {
    const store = await setup()
    const draft = await read(store, 'në mëngjes 2 patate të ziera, në drekë 200 g gjoks pule dhe 150 g oriz')
    expect(isUnderstood(draft)).toBe(true)
    expect(draft.foods.map((row) => row.meal)).toEqual(['breakfast_1', 'lunch', 'lunch'])
    expect(draft.foods.every((row) => !row.isNew)).toBe(true)
    await logBoxDraft(store, draft)
    await logBoxDraft(store, await read(store, 'në darkë 100 g oriz'))
    const day = await nutritionDay(store, WEDNESDAY, NOON)
    expect(day.meals.find((meal) => meal.meal === 'lunch')?.entries).toHaveLength(2)
    const saved = (await store.all('foods')).filter((food) => food.source === 'catalog')
    expect(new Set(saved.map((food) => food.source_id)).size).toBe(saved.length)
    expect(saved.filter((food) => String(food.name).startsWith('Oriz'))).toHaveLength(1)
  })

  it('pa sasi: gramët e herës së fundit të ushqimit', async () => {
    const store = await setup()
    await logBoxDraft(store, await read(store, 'dje në darkë 230 g salmon të pjekur'))
    const draft = await read(store, 'salmon i pjekur')
    expect(draft.foods[0]).toMatchObject({ grams: 230, estimated: true, target: { kind: 'food' } })
  })

  it('ushqimi i përdoruesit fiton mbi Listën', async () => {
    const store = await setup()
    const id = (await store.put('foods', { source: 'custom', source_id: null, name: 'Kos fshati', brand: null, kcal: 70, protein_g: 4, carbs_g: 5, fat_g: 4, serving_g: null, serving_label: null })).id
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: id, grams: 300 })
    const draft = await read(store, '250 g kos fshati')
    expect(draft.foods[0]).toMatchObject({ name: 'Kos fshati', grams: 250, target: { kind: 'food', id } })
    expect(draft.foods[0].macros.kcal).toBe(175)
  })

  it('uji dhe suplementi', async () => {
    const store = await setup()
    const draft = await read(store, '2 gota ujë dhe kreatinë')
    expect(draft.water).toMatchObject([{ ml: 500, date: WEDNESDAY }])
    expect(draft.supplements).toMatchObject([{ name: 'Kreatinë', amount: 1 }])
    expect(isUnderstood(draft)).toBe(true)
  })

  it('një vakt i ruajtur bëhet rreshtat e ushqimeve të tij (V178)', async () => {
    const store = await setup()
    const bread = (await store.put('foods', { source: 'custom', source_id: null, name: 'Bukë shtëpie', brand: null, kcal: 250, protein_g: 9, carbs_g: 50, fat_g: 1, serving_g: null, serving_label: null })).id
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: bread, grams: 60 })
    await logQuickMacros(store, { date: '2026-12-08', meal: 'lunch', name: 'Krem kaçkavalli', kcal: 120, proteinG: 6, carbsG: 2, fatG: 10, favorite: false })
    await saveOwnMeal(store, 'Sanduiçi im', await mealPortions(store, '2026-12-08', 'lunch'))
    const draft = await read(store, 'në darkë 2 sanduiçi im')
    expect(isUnderstood(draft)).toBe(true)
    expect(draft.foods.map((row) => row.grams).sort()).toEqual([120, 200])
    await logBoxDraft(store, draft)
    const dinner = (await nutritionDay(store, WEDNESDAY, NOON)).meals.find((meal) => meal.meal === 'dinner')!
    expect(Math.round(dinner.totals.kcal)).toBe(540)
    expect(dinner.entries.find((entry) => entry.name === 'Krem kaçkavalli')?.grams).toBeNull()
  })

  it('një pyetje ose diçka e panjohur nuk është e lexuar e tëra', async () => {
    const store = await setup()
    const question = await read(store, 'sa proteina më kanë mbetur?')
    expect(hasRows(question)).toBe(false)
    const partly = await read(store, '3 vezë dhe 2 zgjurla')
    expect(hasRows(partly)).toBe(true)
    expect(isUnderstood(partly)).toBe(false)
    expect(partly.notUnderstood).toEqual(['2 zgjurla'])
  })
})
