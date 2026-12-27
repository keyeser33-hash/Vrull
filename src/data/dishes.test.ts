import { createDatabase } from './db'
import { mergeServerRow } from './field-merge'
import { CLEAN } from './tables'
import { searchFoods, removeFood, isEditableFood, foodById, ownFoodNamed, createCustomFood } from './foods'
import { cookAgain, dishSummaries, MissingIngredientError, readDish, removeDish, saveDish } from './dishes'
import { logFood, nutritionDay } from './nutrition'
import { mealPortions, ownMeals, saveOwnMeal } from './own-meals'
import type { ExportFile } from './export'
import { completeOnboarding } from './profile'
import { restoreExport } from './restore'
import { createLocalStore } from './store'

// Gatimi (V240): receta te `recipes`, ushqimi i saj te `foods`, shënimet te ditari si çdo ushqim.
const USER = '11111111-1111-4111-8111-111111111111'
const TODAY = '2026-12-09'
const NOON = new Date('2026-12-09T12:40:00')

async function setup() {
  const clock = { at: NOON.getTime() }
  const db = createDatabase(`dishes-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => new Date((clock.at += 1000)) })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  const food = (name: string, kcal: number) => createCustomFood(store, { name, kcal, proteinG: 20, carbsG: 30, fatG: 1 })
  const beans = await food('Fasule të thata', 330)
  const onion = await food('Qepë', 40)
  const save = (over: Partial<Parameters<typeof saveDish>[1]> = {}) =>
    saveDish(store, { name: 'Fasule', items: [{ foodId: beans, grams: 500 }, { foodId: onion, grams: 100 }], cookedG: 2000, potG: null, servings: 5, ...over }, '1 porcion')
  return { store, db, beans, onion, save, clock }
}

describe('gatimi', () => {
  it('ruhet si recetë dhe si ushqim me vlerat për 100 g dhe me porcionin', async () => {
    const { store, save } = await setup()
    const id = await save()
    const food = (await foodById(store, id))!
    expect(food).toMatchObject({ source: 'custom', name: 'Fasule', kcal: 84.5, servingG: 400, servingLabel: '1 porcion' })
    expect(food.sourceId).toMatch(/^dish:/)
    expect(isEditableFood(food)).toBe(false)
    expect(await ownFoodNamed(store, 'Fasule')).toBeNull()
    expect((await searchFoods(store, 'fasu')).map((found) => found.id)).toContain(id)
    const [recipe] = await store.all('recipes')
    expect(recipe).toMatchObject({ name: 'Fasule', total_weight_g: 2000, servings: 5 })
    expect(await readDish(store, id)).toMatchObject({ cookedG: 2000, potG: null, servings: 5, left: 5 })
  })

  it('pa peshë të gatuar merr shumën dhe e mban mend që nuk u peshua', async () => {
    const { store, save } = await setup()
    const id = await save({ cookedG: null, servings: null })
    expect(await readDish(store, id)).toMatchObject({ cookedG: null, servings: null, left: null })
    expect((await foodById(store, id))!.servingG).toBeNull()
    expect((await store.all('recipes'))[0]).toMatchObject({ total_weight_g: 600 })
  })

  it('nuk del te Vaktet e mia dhe një vakt me të njëjtin emër nuk e fshin', async () => {
    const { store, save, beans } = await setup()
    const id = await save()
    expect(await ownMeals(store)).toEqual([])
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: beans, grams: 50 })
    await saveOwnMeal(store, 'Fasule', await mealPortions(store, TODAY, 'lunch'))
    expect((await ownMeals(store)).map((meal) => meal.name)).toEqual(['Fasule'])
    expect((await readDish(store, id))!.items).toHaveLength(2)
  })

  it('porcionet e ngrëna numërohen nga gatimi i fundit; "Gatuaje sërish" nis nga e para', async () => {
    const { store, save } = await setup()
    const id = await save()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 400 })
    await logFood(store, { date: TODAY, meal: 'dinner', foodId: id, grams: 400 })
    expect((await readDish(store, id))!.left).toBe(3)
    expect((await dishSummaries(store)).get(id)).toEqual({ left: 3, servings: 5 })
    await cookAgain(store, id)
    expect((await readDish(store, id))!.left).toBe(5)
  })

  it('ndryshimi i gatimit nuk prek ditët e shënuara; numri i mbetur ruhet', async () => {
    const { store, save, beans } = await setup()
    const id = await save()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 400 })
    const before = (await nutritionDay(store, TODAY, NOON)).totals.kcal
    expect(await save({ id, items: [{ foodId: beans, grams: 1000 }] })).toBe(id)
    expect((await nutritionDay(store, TODAY, NOON)).totals.kcal).toBe(before)
    expect((await foodById(store, id))!.kcal).toBe(165)
    expect((await readDish(store, id))!.items).toHaveLength(1)
    expect((await readDish(store, id))!.left).toBe(4)
    expect(await store.all('recipes')).toHaveLength(1)
  })

  it('ndryshimi i peshës, i porcioneve ose i përbërësve nuk i rinumëron porcionet e ngrëna', async () => {
    const { store, save, beans } = await setup()
    const id = await save({ cookedG: null })
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 240 })
    expect((await readDish(store, id))!.left).toBe(3)
    await save({ id, cookedG: 2000 })
    expect((await readDish(store, id))!.left).toBe(3)
    // Dy porcionet e ngrëna janë 2/5 e tenxheres: nga 10 porcione mbeten 6.
    await save({ id, cookedG: 2000, servings: 10 })
    expect((await readDish(store, id))!.left).toBe(6)
    await save({ id, cookedG: null, servings: 5, items: [{ foodId: beans, grams: 1000 }] })
    expect((await readDish(store, id))!.left).toBe(3)
    // Një porcion pas ndryshimit numërohet me madhësinë e re.
    await logFood(store, { date: TODAY, meal: 'dinner', foodId: id, grams: 200 })
    expect((await dishSummaries(store)).get(id)).toEqual({ left: 2, servings: 5 })
  })

  it('pas "Gatuaje sërish" një ditë e shkuar e shënuar tani nuk zbritet nga tenxherja e re', async () => {
    const { store, save } = await setup()
    const id = await save()
    await logFood(store, { date: '2026-12-08', meal: 'dinner', foodId: id, grams: 400 })
    // Gatimi i ri në telefon mund të jetë ngrënë një ditë më parë: para "Gatuaje sërish" numërohet.
    expect((await readDish(store, id))!.left).toBe(4)
    await cookAgain(store, id)
    await logFood(store, { date: '2026-12-08', meal: 'dinner', foodId: id, grams: 400 })
    expect((await readDish(store, id))!.left).toBe(5)
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 400 })
    expect((await readDish(store, id))!.left).toBe(4)
  })

  it('dy gatime të ndryshuara në dy telefona bashkohen të dyja', async () => {
    const { store, db, save, onion } = await setup()
    const fasule = await save()
    const supe = await save({ name: 'Supë', items: [{ foodId: onion, grams: 300 }], cookedG: 1000, potG: null, servings: 4 })
    const [row] = await store.all('user_settings')
    const { _changed: _changed_, _base: _base_, ...rest } = (await db.user_settings.get(row.id))!
    const synced = { ...rest, _dirty: CLEAN as typeof CLEAN }
    await db.user_settings.put(synced)
    // Telefoni B ruan Supën me tenxheren.
    await save({ id: supe, name: 'Supë', items: [{ foodId: onion, grams: 300 }], cookedG: 1000, potG: 900, servings: 4 })
    const server = (await db.user_settings.get(row.id))!
    // Telefoni A, pa e parë, gatuan sërish Fasulen.
    await db.user_settings.put(synced)
    await cookAgain(store, fasule)
    const local = (await db.user_settings.get(row.id))!
    const merged = mergeServerRow(local, server, NOON.toISOString(), 'user_settings')
    expect(merged.reminders).toMatchObject({ [`dish:${fasule}`]: { again: true }, [`dish:${supe}`]: { pot: 900 } })
  })

  it('një përbërës që nuk gjendet ndalon ruajtjen', async () => {
    const { save } = await setup()
    await expect(save({ items: [{ foodId: '33333333-3333-4333-8333-333333333333', grams: 10 }] })).rejects.toBeInstanceOf(MissingIngredientError)
  })

  it('heqja e një përbërësi ose e gatimit nuk prish ditën; "Zhbëj" e kthen gatimin', async () => {
    const { store, save, onion } = await setup()
    const id = await save()
    await logFood(store, { date: TODAY, meal: 'lunch', foodId: id, grams: 400 })
    const before = (await nutritionDay(store, TODAY, NOON)).totals.kcal
    await removeFood(store, onion)
    expect((await readDish(store, id))!.items.map((item) => item.name)).toEqual(['Fasule të thata', 'Qepë'])
    const undo = await removeDish(store, id)
    expect(await searchFoods(store, 'fasule')).not.toContainEqual(expect.objectContaining({ id }))
    expect((await nutritionDay(store, TODAY, NOON)).totals.kcal).toBe(before)
    expect((await nutritionDay(store, TODAY, NOON)).meals.flatMap((meal) => meal.entries.map((entry) => entry.name))).toContain('Fasule')
    await undo()
    expect((await readDish(store, id))!.items).toHaveLength(2)
  })
})

describe('gatimi te rikthimi i një llogarie tjetër', () => {
  it('lidhja ushqim-recetë mbetet', async () => {
    const { store, save } = await setup()
    const id = await save()
    await cookAgain(store, id)
    const db = createDatabase(`dishes-restore-${crypto.randomUUID()}`)
    const other = '22222222-2222-4222-8222-222222222222'
    const tables: Record<string, unknown[]> = {}
    for (const table of ['user_settings', 'foods', 'recipes', 'recipe_items'] as const) tables[table] = [...(await store.all(table))]
    await restoreExport(db, { app: 'vrull', version: '0.1.0', exported_at: NOON.toISOString(), user_id: USER, tables } as unknown as ExportFile, { userId: other, now: () => NOON })
    const restored = createLocalStore(db, { userId: () => other, now: () => NOON })
    const food = (await restored.all('foods')).find((row) => row.name === 'Fasule')!
    expect(await readDish(restored, food.id)).toMatchObject({ cookedG: 2000, left: 5, items: [{ grams: 500 }, { grams: 100 }] })
    expect((await restored.all('user_settings'))[0].reminders).toHaveProperty([`dish:${food.id}`, 'again'], true)
  })
})
