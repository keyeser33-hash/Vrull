import { amountText } from '@/components/food/food-labels'
import { basketItemFromFood, withCurrentFoods } from './basket'
import { i18nFor } from '@/i18n'
import { createDatabase } from './db'
import { readDish, removeDish, saveDish } from './dishes'
import { mergeServerRow } from './field-merge'
import { createCustomFood, foodById, foodsById, isRemovedFood, recalculateDishes, refreshCatalogCopies, removeFood, saveCatalogFood, saveExternalFood, updateCustomFood } from './foods'
import { logFood, logPlanList, nutritionDay, updateDiaryAmount } from './nutrition'
import { myPlan, saveMyPlanMeal, userFoodItem } from './my-plan'
import { addWeekday, saveWeekdayMeal, weekdayOf } from './plan-week'
import { completeOnboarding } from './profile'
import { lastMeal, logPortions, recentPortions, yesterdayMeal } from './quick-food'
import { shoppingData } from './shopping'
import { createLocalStore } from './store'
import { tablePulledKey } from './sync'
import { CLEAN, type LocalRow, PENDING } from './tables'

// V259: një vlerë kudo pas ndryshimit të një gatimi ose të një ushqimi.
const USER = '11111111-1111-4111-8111-111111111111'
const TODAY = '2026-12-09'
const YESTERDAY = '2026-12-08'
const NOON = new Date('2026-12-09T12:40:00')

async function setup() {
  const clock = { at: NOON.getTime() }
  const db = createDatabase(`dish-truth-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => new Date((clock.at += 1000)) })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  const food = (name: string, kcal: number, fiberG: number | null = null) => createCustomFood(store, { name, kcal, proteinG: 10, carbsG: 20, fatG: 1, fiberG })
  const change = (id: string, kcal: number, fiberG?: number | null) => updateCustomFood(store, id, { name: 'Bukë shtëpie', kcal, proteinG: 10, carbsG: 20, fatG: 1, fiberG })
  const bread = await food('Bukë shtëpie', 300, 4.5)
  const curd = await food('Gjizë', 100, 0)
  const save = (over: Partial<Parameters<typeof saveDish>[1]> = {}) =>
    saveDish(store, { name: 'Byrek im', items: [{ foodId: bread, grams: 400 }, { foodId: curd, grams: 300 }], cookedG: null, potG: null, servings: 4, ...over }, '1 porcion')
  return { store, db, bread, curd, food, change, save }
}

const lines = async (store: Awaited<ReturnType<typeof setup>>['store'], date: string) => (await nutritionDay(store, date, NOON)).meals.flatMap((meal) => meal.template)

describe('V259c: vlerat e reja te çdo regjistrim që vjen', () => {
  it('Plani im dhe "Si në plan" marrin ushqimin e sotëm; vlerat e ruajtura vetëm kur u hoq', async () => {
    const { store, bread, change } = await setup()
    const item = userFoodItem({ id: bread, name: 'Bukë shtëpie', sourceId: null, per100: { kcal: 300, proteinG: 10, carbsG: 20, fatG: 1 } }, 200)
    await saveMyPlanMeal(store, 'rest', 'lunch', [item])
    await change(bread, 200)
    await updateCustomFood(store, bread, { name: 'Bukë e re', kcal: 200, proteinG: 10, carbsG: 20, fatG: 1 })
    const plan = await myPlan(store, 'rest', ['lunch'], null)
    expect(plan.meals[0].items[0]).toMatchObject({ name: 'Bukë e re', grams: 200, per100: { kcal: 200 } })
    await logPlanList(store, TODAY, 'lunch')
    expect((await store.where('diary_entries', 'date', TODAY))[0]).toMatchObject({ kcal: 400 })
    await removeFood(store, bread)
    expect((await myPlan(store, 'rest', ['lunch'], null)).meals[0].items[0]).toMatchObject({ name: 'Bukë shtëpie', per100: { kcal: 300 } })
  })

  it('edhe plani i një dite të javës', async () => {
    const { store, bread, change } = await setup()
    const item = userFoodItem({ id: bread, name: 'Bukë shtëpie', sourceId: null, per100: { kcal: 300, proteinG: 10, carbsG: 20, fatG: 1 } }, 100)
    await addWeekday(store, weekdayOf(TODAY))
    await saveWeekdayMeal(store, weekdayOf(TODAY), 'lunch', [item])
    await change(bread, 200)
    expect((await lines(store, TODAY)).find((line) => line.food === `food:${bread}`)).toMatchObject({ kcal: 200 })
  })

  it('"Si dje", "Si më parë" dhe të fundit tregojnë atë që shton "+"', async () => {
    const { store, bread, change } = await setup()
    await logFood(store, { date: YESTERDAY, meal: 'lunch', foodId: bread, grams: 200 })
    await change(bread, 200)
    for (const found of [(await yesterdayMeal(store, TODAY, 'lunch'))!, (await lastMeal(store, TODAY, 'lunch'))!]) {
      expect(found.kcal).toBe(400)
      expect(found.items[0]).toMatchObject({ kcal: 400, proteinG: 20, grams: 200 })
    }
    const [recent] = await recentPortions(store)
    expect(recent.kcal).toBe(400)
    await logPortions(store, TODAY, 'lunch', [recent])
    expect((await store.where('diary_entries', 'date', TODAY))[0]).toMatchObject({ kcal: 400 })
    expect((await store.where('diary_entries', 'date', YESTERDAY))[0]).toMatchObject({ kcal: 600 })
  })
})

describe('V259d: përbërësi i ndryshuar rillogarit gatimet', () => {
  // 400 g bukë + 300 g gjizë: (1200 + 300) / 700 = 214,3; me bukën 200: 157,1.
  it('faqja, kërkimi dhe gatimi brenda gatimit thonë të njëjtën vlerë; ditari mbetet', async () => {
    const { store, bread, food, change, save } = await setup()
    const inner = await save()
    const oil = await food('Vaj', 900)
    const outer = await saveDish(store, { name: 'Sofra', items: [{ foodId: inner, grams: 700 }, { foodId: oil, grams: 100 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    const top = await saveDish(store, { name: 'Festa', items: [{ foodId: outer, grams: 800 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: inner, grams: 175 })
    await change(bread, 200)
    expect((await foodById(store, inner))!.kcal).toBe(157.1)
    expect((await foodById(store, outer))!.kcal).toBe(250)
    expect((await foodById(store, top))!.kcal).toBe(250)
    expect((await store.all('diary_entries'))[0]).toMatchObject({ kcal: 375 })
  })

  it('ndryshimi i gatimit të brendshëm rillogarit të jashtmin', async () => {
    const { store, bread, save } = await setup()
    const inner = await save()
    const outer = await saveDish(store, { name: 'Sofra', items: [{ foodId: inner, grams: 700 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await save({ id: inner, items: [{ foodId: bread, grams: 100 }] })
    expect((await foodById(store, outer))!.kcal).toBe(300)
  })

  it('dy gatime që mbajnë njëri-tjetrin nuk bëjnë lak pa fund', async () => {
    const { store, bread, change, save } = await setup()
    const a = await save()
    const b = await saveDish(store, { name: 'B', items: [{ foodId: a, grams: 100 }, { foodId: bread, grams: 100 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await save({ id: a, items: [{ foodId: b, grams: 100 }, { foodId: bread, grams: 100 }] })
    await change(bread, 200)
    expect((await foodById(store, a))!.kcal).toBeLessThan(260)
  })

  it('edhe produkti me barkod dhe kopja e Listës', async () => {
    const { store } = await setup()
    const product = { source: 'off' as const, sourceId: '123', name: 'Salcë', brand: null, kcal: 100, proteinG: 1, carbsG: 2, fatG: 3, fiberG: null, servingG: null, servingLabel: null }
    const sauce = await saveExternalFood(store, product)
    const listed = { id: 'usda-fdc-1', nameEn: 'Rice', nameSq: 'Oriz', nameSqChecked: false, group: '', source: 'usda_sr_legacy' as const, license: '', kcal: 360, proteinG: 7, carbsG: 80, fatG: 1, fiberG: null, portions: [], alsoIn: [], commonRank: 1, dish: null }
    const rice = await saveCatalogFood(store, listed, 'sq')
    const dish = await saveDish(store, { name: 'Pilaf', items: [{ foodId: sauce, grams: 100 }, { foodId: rice, grams: 100 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await saveExternalFood(store, { ...product, kcal: 200 })
    expect((await foodById(store, dish))!.kcal).toBe(280)
    await refreshCatalogCopies(store, [{ ...listed, kcal: 400 }], 'sq')
    expect((await foodById(store, dish))!.kcal).toBe(300)
  })
})

describe('V259e: fibra e gatimit', () => {
  it('shuma kur të gjithë përbërësit e kanë; përndryshe pa vlerë; rillogaritet', async () => {
    const { store, bread, curd, food, change, save } = await setup()
    const id = await save()
    // 4,5 g × 400 / 700 = 2,6
    expect((await foodById(store, id))!.fiberG).toBe(2.6)
    await change(bread, 300, 7)
    expect((await foodById(store, id))!.fiberG).toBe(4)
    const unknown = await food('Pa fibër', 100)
    await save({ id, items: [{ foodId: curd, grams: 100 }, { foodId: unknown, grams: 100 }] })
    expect((await foodById(store, id))!.fiberG).toBeNull()
  })
})

describe('V259f: ditët e kaluara mbajnë numrin e porcioneve', () => {
  const sq = i18nFor('sq')
  const entry = async (store: Awaited<ReturnType<typeof setup>>['store']) => (await nutritionDay(store, TODAY, NOON)).meals.flatMap((meal) => meal.entries)[0]

  it('porcioni i asaj dite mbetet; pa të, gramët', async () => {
    const { store, save } = await setup()
    const id = await save()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 175 })
    await save({ id, servings: 6 })
    expect(amountText(sq, 175, await entry(store))).toBe('1 porcion')
    const [row] = await store.all('diary_entries')
    await store.put('diary_entries', { id: row.id, servings: null })
    expect(amountText(sq, 175, await entry(store))).toMatch(/^175\sg$/)
  })

  it('ndryshimi i sasisë mban porcionin e asaj dite; "Zhbëj" e kthen', async () => {
    const { store, save } = await setup()
    const id = await save()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 175 })
    await save({ id, servings: 6 })
    const [row] = await store.all('diary_entries')
    const undo = await updateDiaryAmount(store, row.id, { grams: 350 })
    expect(amountText(sq, 350, await entry(store))).toBe('2 porcione')
    await updateDiaryAmount(store, row.id, { grams: 100 })
    expect(amountText(sq, 100, await entry(store))).toMatch(/^100\sg$/)
    await undo!()
    expect((await store.all('diary_entries'))[0]).toMatchObject({ grams: 175, servings: 1 })
  })

  it('një ditë e kaluar pa numër porcionesh nuk merr porcionin e sotëm', async () => {
    const { store, save } = await setup()
    const id = await save()
    await logFood(store, { date: YESTERDAY, meal: 'lunch', foodId: id, grams: 175 })
    await save({ id, servings: 6 })
    const [row] = await store.all('diary_entries')
    await updateDiaryAmount(store, row.id, { grams: 100 })
    await updateDiaryAmount(store, row.id, { grams: 350 })
    expect((await store.all('diary_entries'))[0].servings ?? null).toBeNull()
  })

  it('"Si në plan" e ruan porcionin', async () => {
    const { store, save } = await setup()
    const id = await save()
    const food = (await foodById(store, id))!
    await saveMyPlanMeal(store, 'rest', 'lunch', [userFoodItem({ id, name: food.name, sourceId: food.sourceId, per100: food }, 350)])
    await logPlanList(store, TODAY, 'lunch')
    expect((await store.all('diary_entries'))[0]).toMatchObject({ servings: 2 })
  })
})

describe('V259g: gatimi që humbi recetën', () => {
  async function lost() {
    const context = await setup()
    const id = await context.save()
    const [recipe] = await context.store.all('recipes')
    await context.store.remove('recipes', recipe.id)
    return { ...context, id }
  }

  it('faqja e hap me vlerat që ka dhe e thotë', async () => {
    const { store, id } = await lost()
    expect(await readDish(store, id)).toMatchObject({ name: 'Byrek im', items: [], servings: null, left: null, lost: { per100: { kcal: 214.3 }, portionG: 175 } })
  })

  it('"Hiqe" dhe "Zhbëj" nuk e kthejnë recetën e fshirë', async () => {
    const { store, id } = await lost()
    const undo = await removeDish(store, id)
    expect(await readDish(store, id)).toBeNull()
    await undo()
    expect(await store.all('recipes')).toEqual([])
    expect((await readDish(store, id))!.lost).toBeDefined()
  })

  it('te blerjet mbetet si artikull, nuk zhduket', async () => {
    const { store, id } = await lost()
    const food = (await foodById(store, id))!
    await saveMyPlanMeal(store, 'rest', 'lunch', [userFoodItem({ id, name: food.name, sourceId: food.sourceId, per100: food }, 350)])
    expect((await shoppingData(store)).lines.map((line) => line.name)).toContain('Byrek im')
  })
})

describe('V259g: vlerat dhe porcioni bashkohen nga një telefon', () => {
  const values = (source: string, kcal: number, servingG: number) => ({ source_id: source, kcal, protein_g: 10, carbs_g: 20, fat_g: 1, fiber_g: null, serving_g: servingG, serving_label: '1 porcion' })
  const row = (at: string, over: Record<string, unknown>): LocalRow => ({ id: 'f1', user_id: USER, created_at: '2026-12-01T07:00:00.000Z', updated_at: at, deleted_at: null, _dirty: CLEAN, ...over })
  const phone = (at: string, mine: Record<string, unknown>, base: Record<string, unknown>): LocalRow =>
    row(at, { ...mine, _dirty: PENDING, _changed: Object.keys(base), _base: base, _at: Object.fromEntries(Object.keys(base).map((key) => [key, at])) })
  const early = '2026-12-02T08:00:00.000Z'
  const late = '2026-12-02T09:00:00.000Z'

  it('dy ruajtje gatimi: e vona e tëra', () => {
    // A (më herët) ndryshoi përbërësit; B (më vonë) vetëm porcionet.
    const server = row(early, values('dish:a', 158, 300))
    const b = phone(late, values('dish:b', 147.5, 200), { source_id: 'dish:0', serving_g: 250 })
    const merged = mergeServerRow({ ...b, kcal: 147.5 }, server, 'foods')
    expect(merged).toMatchObject(values('dish:b', 147.5, 200))
  })

  it('receta e ruajtur nga telefoni tjetër fiton mbi një rillogaritje të mëvonshme', () => {
    const recalculated = phone(late, values('dish:0', 120, 250), { kcal: 100 })
    expect(mergeServerRow(recalculated, row(early, values('dish:b', 147.5, 200)), 'foods')).toMatchObject(values('dish:b', 147.5, 200))
    const saved = phone(early, values('dish:b', 147.5, 200), { source_id: 'dish:0', serving_g: 250 })
    expect(mergeServerRow(saved, row(late, values('dish:0', 120, 250)), 'foods')).toMatchObject(values('dish:b', 147.5, 200))
  })

  it('ushqimi i zakonshëm i ndryshuar në dy telefona: vlerat e ndryshimit të fundit', () => {
    const here = phone(late, { ...values('', 210, 50), source_id: null }, { kcal: 100 })
    const there = row(early, { ...values('', 100, 50), source_id: null, protein_g: 33 })
    expect(mergeServerRow(here, there, 'foods')).toMatchObject({ kcal: 210, protein_g: 10 })
  })
})

describe('"Hiqe" mbijeton bashkimin e dy telefonave', () => {
  const early = '2026-12-02T08:00:00.000Z'
  const late = '2026-12-02T09:00:00.000Z'
  const food = (source: string | null, kcal: number) => ({ source_id: source, kcal, protein_g: 10, carbs_g: 20, fat_g: 1, fiber_g: null, serving_g: null, serving_label: null })
  const row = (at: string, over: Record<string, unknown>): LocalRow => ({ id: 'f1', user_id: USER, created_at: '2026-12-01T07:00:00.000Z', updated_at: at, deleted_at: null, _dirty: CLEAN, ...over })
  const phone = (at: string, mine: Record<string, unknown>, base: Record<string, unknown>): LocalRow =>
    row(at, { ...mine, _dirty: PENDING, _changed: Object.keys(base), _base: base, _at: Object.fromEntries(Object.keys(base).map((key) => [key, at])) })

  it.each([
    ['ushqimi yt', null, '#removed:f1'],
    ['gatimi', 'dish:a', 'dish:a#removed:f1'],
  ])('%s: i hequr këtu, i ndryshuar më vonë në server', (_, source, removed) => {
    const merged = mergeServerRow(phone(early, food(removed, 100), { source_id: source }), row(late, food(source, 150)), 'foods')
    expect(merged).toMatchObject({ source_id: removed, kcal: 150 })
  })

  it.each([
    ['ushqimi yt', null, '#removed:f1'],
    ['gatimi', 'dish:a', 'dish:a#removed:f1'],
  ])('%s: i hequr në server, i ndryshuar më vonë këtu', (_, source, removed) => {
    const merged = mergeServerRow(phone(late, food(source, 150), { kcal: 100 }), row(early, food(removed, 100)), 'foods')
    expect(isRemovedFood(merged.source_id)).toBe(true)
  })

  it('gatimi i ruajtur përsëri nga telefoni tjetër mbetet i hequr', () => {
    const saved = phone(late, food('dish:b', 150), { source_id: 'dish:a', kcal: 100 })
    expect(mergeServerRow(saved, row(early, food('dish:a#removed:f1', 100)), 'foods')).toMatchObject({ source_id: 'dish:a#removed:f1' })
  })

  it('"Zhbëj" pas dërgimit e kthen', () => {
    const undone = phone(late, food(null, 100), { source_id: '#removed:f1' })
    expect(mergeServerRow(undone, row(early, food('#removed:f1', 100)), 'foods')).toMatchObject({ source_id: null })
  })
})

describe('rillogaritja e të gjitha gatimeve (V259d)', () => {
  // Gatimi siç e la versioni i vjetër, ose sinkronizimi: vlera të vjetra mbi përbërës të rinj.
  it('gatimi i vjetër merr vlerat dhe fibrën e sotme; herën e dytë s\'shkruan gjë', async () => {
    const { store, bread, save } = await setup()
    const inner = await save()
    const outer = await saveDish(store, { name: 'Sofra', items: [{ foodId: inner, grams: 700 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await store.put('foods', { id: bread, kcal: 200 })
    await store.put('foods', { id: inner, fiber_g: null })
    expect(await recalculateDishes(store)).toBe(2)
    expect(await foodById(store, inner)).toMatchObject({ kcal: 157.1, fiberG: 2.6 })
    expect(await foodById(store, outer)).toMatchObject({ kcal: 157.1, fiberG: 2.6 })
    expect(await recalculateDishes(store)).toBe(0)
  })

  it('gatimet që mbajnë njëri-tjetrin mbeten siç janë', async () => {
    const { store, bread, save } = await setup()
    const a = await save()
    const b = await saveDish(store, { name: 'B', items: [{ foodId: a, grams: 100 }, { foodId: bread, grams: 100 }], cookedG: null, potG: null, servings: null }, '1 porcion')
    await save({ id: a, items: [{ foodId: b, grams: 100 }, { foodId: bread, grams: 100 }] })
    expect(await recalculateDishes(store)).toBe(0)
  })
})

describe('receta që s\'ka ardhur ende nuk është e humbur', () => {
  it('pa rreshtin e recetës, edhe pas marrjes së plotë: pret, pa "Rikthe"', async () => {
    const { store, db, save } = await setup()
    const id = await save()
    const [recipe] = await store.all('recipes')
    await db.recipes.delete(recipe.id)
    await db._meta.put({ key: tablePulledKey('recipes'), value: USER })
    await store.put('foods', { id, name: 'Byrek im' })
    expect((await readDish(store, id))!.lost).toMatchObject({ waiting: true })
  })
})

describe('shporta merr porcionin e sotëm të gatimit', () => {
  it('gramët e numëruar me porcione ndjekin porcionin e ri; të tjerët jo', async () => {
    const { store, save } = await setup()
    const id = await save()
    const item = basketItemFromFood((await foodById(store, id))!)
    await save({ id, servings: 6 })
    const foods = await foodsById(store)
    expect(withCurrentFoods([item], foods)[0]).toMatchObject({ grams: 116.7, servingG: 116.7, servingLabel: '1 porcion' })
    expect(withCurrentFoods([{ ...item, grams: 350 }], foods)[0]).toMatchObject({ grams: 233.4 })
    expect(withCurrentFoods([{ ...item, grams: 100 }], foods)[0]).toMatchObject({ grams: 100 })
  })
})

