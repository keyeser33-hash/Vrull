import { buildIndex } from '@/catalog/search'
import { decodeFile } from '@/catalog/decode'
import { commonPortion } from '@/catalog/search'
import common from '@/catalog/data/foods-common.json'
import { amountText, portionLabel } from '@/components/food/food-labels'
import { currentI18n, language } from '@/i18n'
import { planServing } from '@/nutrition/plan-serving'
import { VRULL_FOODS } from '@/nutrition/vrull-plan'
import { basketItemFromFood } from './basket'
import { createDatabase } from './db'
import { createCustomFood, foodById, foodsById, isRemovedFood, ownFoodNamed, recentFoods, removeFood, searchFoods, updateCustomFood } from './foods'
import { userFoodItem, userFoodOptions } from './my-plan'
import { logFood, logTemplateMeal, nutritionDay, planFoodId } from './nutrition'
import { catalogPlanOptions, pickPlanOption, uniqueByName } from './plan-search'
import { completeOnboarding } from './profile'
import { favoriteFoods, recentPortions, setFavorite } from './quick-food'
import { createLocalStore } from './store'

// Ushqimi yt ndryshohet ose hiqet, ushqimet e planit mbajnë copën, dhe Plani im kërkon te Lista (V204).

const DAY = '2026-12-09'
const catalog = decodeFile(common as unknown as Parameters<typeof decodeFile>[0])
const index = buildIndex(catalog)

async function setup() {
  let clock = Date.parse(`${DAY}T08:00:00`)
  const store = createLocalStore(createDatabase(`own-food-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((clock += 1000)) })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  return store
}

const BAR = { name: 'Bari Fit', kcal: 500, proteinG: 20, carbsG: 40, fatG: 20, servingG: 45 }
const diary = async (store: Awaited<ReturnType<typeof setup>>) => (await nutritionDay(store, DAY, store.now())).meals.flatMap((meal) => meal.entries)

afterEach(() => language.set('sq'))

describe('ushqimi i përdoruesit (V204)', () => {
  it('"Ndrysho" nuk e prek ditarin; emri i njëjtë gjendet pa dallim shkronjash dhe theksash', async () => {
    const store = await setup()
    const id = await createCustomFood(store, { ...BAR, name: 'Bari Fitë' })
    await logFood(store, { date: DAY, meal: 'lunch', foodId: id, grams: 45 })
    expect((await ownFoodNamed(store, '  bari FITE '))?.id).toBe(id)
    expect(await ownFoodNamed(store, 'bari fite', id)).toBeNull()
    await updateCustomFood(store, id, { ...BAR, kcal: 380 })
    expect((await foodById(store, id))?.kcal).toBe(380)
    expect((await diary(store)).map((entry) => [entry.name, entry.kcal])).toEqual([['Bari Fit', 225]])
  })

  it('"Hiqe": del nga kërkimi, të fundit, të preferuarat dhe Plani im; ditari e mban emrin; "Zhbëj" e kthen', async () => {
    const store = await setup()
    const id = await createCustomFood(store, BAR)
    await logFood(store, { date: DAY, meal: 'lunch', foodId: id, grams: 45 })
    await setFavorite(store, id, 45)
    const undo = await removeFood(store, id)
    expect(await searchFoods(store, 'bari')).toEqual([])
    expect(await recentFoods(store)).toEqual([])
    expect(await recentPortions(store)).toEqual([])
    expect(await favoriteFoods(store)).toEqual([])
    expect(await userFoodOptions(store, null, 'bari')).toEqual([])
    expect(await ownFoodNamed(store, 'Bari Fit')).toBeNull()
    expect((await diary(store)).map((entry) => entry.name)).toEqual(['Bari Fit'])
    await undo()
    expect((await searchFoods(store, 'bari')).map((food) => food.id)).toEqual([id])
    expect((await favoriteFoods(store)).map((portion) => portion.grams)).toEqual([45])
  })
})

describe('copat e planit (V204)', () => {
  it('ushqimi i planit ruhet me njësinë e tij dhe "2 vezë" mbeten vezë, edhe anglisht', async () => {
    const store = await setup()
    const egg = await foodById(store, await planFoodId(store, 'egg'))
    expect(egg).toMatchObject({ servingG: 50, servingLabel: '1 vezë' })
    expect((await store.get('foods', egg!.id))?.serving_g).toBe(50)
    expect(amountText(currentI18n(), 100, egg)).toBe('2 vezë')
    expect(amountText(currentI18n(), 27, await foodById(store, await planFoodId(store, 'olive_oil')))).toBe('2 lugë gjelle')
    expect(portionLabel(currentI18n(), basketItemFromFood(egg!, 70))).toBe('70\u00a0g')
    language.set('en')
    expect(amountText(currentI18n(), 100, egg)).toBe('2 eggs')
    expect((await foodById(store, egg!.id))?.servingLabel).toBe('1 egg')
  })

  it('një rresht i vjetër pa porcion e merr kur lexohet, pa asnjë shkrim', async () => {
    const store = await setup()
    const row = await store.put('foods', { source: 'template', source_id: 'vrull:tomato', name: 'Domate', kcal: 18, protein_g: 0.9, carbs_g: 2.7, fat_g: 0.2 })
    expect((await foodsById(store)).get(row.id)).toMatchObject({ servingG: 123, servingLabel: '1 domate' })
    expect((await store.get('foods', row.id))?.updated_at).toBe(row.updated_at)
    expect((await store.get('foods', row.id))?.serving_g).toBeUndefined()
  })

  it('domatja dhe patatja kanë gramët e Listës; ushqimet që peshohen nuk kanë porcion', () => {
    for (const key of ['tomato', 'potato'] as const) {
      const listed = catalog.find((food) => food.id === VRULL_FOODS[key].catalogId)!
      expect(planServing(`vrull:${key}`)?.grams).toBe(commonPortion(listed, 'sq').grams)
    }
    for (const source of ['vrull:rice', 'jim:salmon', 'jim:gummies', 'pdf:banana', 'jim:nuk-ekziston', null]) expect(planServing(source)).toBeNull()
  })

  it('i njëjti ushqim i planit del një herë te kërkimi; të tuat me po atë emër mbeten', async () => {
    const store = await setup()
    await planFoodId(store, 'wheat_bread')
    const vrull = await planFoodId(store, 'vrull:wholegrain_bread')
    const own = await createCustomFood(store, { name: 'Bukë integrale', kcal: 250, proteinG: 10, carbsG: 45, fatG: 3 })
    expect((await searchFoods(store, 'buke')).map((food) => food.id).sort()).toEqual([vrull, own].sort())
  })

  it('"Si në plan" e shkruan porcionin te ushqimi', async () => {
    const store = await setup()
    await logTemplateMeal(store, DAY, 'breakfast_2')
    expect((await searchFoods(store, 'veze')).some((food) => food.servingLabel === '1 vezë')).toBe(true)
  })
})

describe('Lista e Vrullit te Plani im (V204)', () => {
  it('vetëm me kërkim; zgjedhja ruhet si food:<id>', async () => {
    const store = await setup()
    expect(catalogPlanOptions(index, null, '  ', 'sq')).toEqual([])
    const [first] = catalogPlanOptions(index, null, 'spinaq', 'sq')
    expect(first.food.startsWith('catalog:')).toBe(true)
    const picked = await pickPlanOption(store, first, index, 'sq')
    expect(picked.food).toBe(`food:${(await store.all('foods'))[0].id}`)
    expect(picked.grams).toBe(first.grams)
  })

  it('një emër del një herë në gjithë fletën; ushqimi me vlerat e tua nuk fshihet', () => {
    const per100 = { kcal: 100, proteinG: 10, carbsG: 0, fatG: 0 }
    const plan = userFoodItem({ id: 'a', name: 'Djathë i bardhë (feta)', sourceId: 'usda-fdc-1', per100 }, 100)
    const copy = userFoodItem({ id: 'b', name: 'djathe i bardhe', sourceId: 'usda-fdc-2', per100 }, 100)
    const own = userFoodItem({ id: 'c', name: 'Djathë i bardhë', sourceId: null, per100 }, 100)
    const groups = uniqueByName([[plan], [copy, own]], (option) => option.name)
    expect(groups.map((group) => group.map((option) => option.food))).toEqual([['food:a'], ['food:c']])
  })
})

describe('gjetjet e rishikimit të Valës 23', () => {
  // 150 g gjoks pule: 46,5 g proteinë.
  const chicken = userFoodItem({ id: 'p', name: 'Gjoks pule', sourceId: null, per100: { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6 } }, 150)

  it('"Ndërro" nuk propozon kilogramë: mbi kufirin merret porcioni i zakonshëm (deri 600 g te pjatat)', async () => {
    for (const query of ['kos', 'mollë', 'domate', 'gjellë me fasule']) {
      const options = catalogPlanOptions(index, chicken, query, 'sq')
      expect(options.length, query).toBeGreaterThan(0)
      for (const option of options) expect(option.grams, `${query}: ${option.name}`).toBeLessThanOrEqual(600)
    }
    const store = await setup()
    await createCustomFood(store, { name: 'Mollë ime', kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2, servingG: 180 })
    await createCustomFood(store, { name: 'Lëng', kcal: 45, proteinG: 0.5, carbsG: 10, fatG: 0 })
    // Pa kërkim dalin vetëm ushqimet e së njëjtës punë (V252); me kërkim edhe të tjerat, me sasi që hahen.
    const own = await userFoodOptions(store, chicken, 'l')
    expect(own.map((option) => [option.name, option.grams]).sort()).toEqual([['Lëng', 100], ['Mollë ime', 180]])
  })

  it('një ushqim i hequr nuk del te të preferuarat, edhe kur ylli erdhi nga telefoni tjetër', async () => {
    const store = await setup()
    const id = await createCustomFood(store, BAR)
    await removeFood(store, id)
    await setFavorite(store, id, 50)
    expect(await favoriteFoods(store)).toEqual([])
  })

  it('shenja e heqjes është unike për rresht, dhe e vjetra njihet ende', async () => {
    const store = await setup()
    const label = async () => {
      const id = await createCustomFood(store, BAR)
      await store.put('foods', { id, source_id: 'label:123' })
      await removeFood(store, id)
      return String((await store.get('foods', id))!.source_id)
    }
    const [first, second] = [await label(), await label()]
    expect(first).not.toBe(second)
    expect([first, second, 'label:123#removed'].map(isRemovedFood)).toEqual([true, true, true])
    expect(first.startsWith('label:123')).toBe(true)
    expect(isRemovedFood('label:123')).toBe(false)
  })
})
