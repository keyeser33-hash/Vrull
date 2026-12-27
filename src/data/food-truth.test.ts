import { catalogFood } from '@/test/catalog-food'
import { createDatabase } from './db'
import { moveDiaryEntries } from './meal-move'
import { type MyPlanItem, pdfFoodOptions, jimFoodOptions, userFoodItem, userFoodOptions, vrullFoodOptions } from './my-plan'
import { nutritionDay, saveTargets, takeOffDiaryEntry } from './nutrition'
import { addWeekday, saveWeekdayMeal } from './plan-week'
import { completeOnboarding, updateProfile } from './profile'
import { logQuickMacros } from './quick-food'
import { shoppingData } from './shopping'
import { createLocalStore } from './store'
import { switchProgram } from './training'
import { saveSupplement, setSupplementTaken, supplementList } from './supplements'
import { EMPTY_TARGETS_PROFILE, saveTargetsProfile, setTargetsChoice } from './targets-profile'
import { savePlanBase } from './plan-base'
import { VRULL_FOODS } from '@/nutrition/vrull-plan'

// Ushqimi që llogarit saktë (V252). E mërkura 9 dhjetor është ditë pushimi.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)
const WEDNESDAY = '2026-12-09'

async function setup() {
  const store = createLocalStore(createDatabase(`food-truth-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(WEDNESDAY, '21:00') })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at('2026-12-01', '08:00'))
  return store
}
type Store = Awaited<ReturnType<typeof setup>>

const whey = (store: Store, dose: { doseAmount: number; doseUnit: 'g' | 'mg' | 'scoop' }) =>
  saveSupplement(store, { name: 'Impact Whey', kind: 'protein', scoopG: 25, timing: ['bedtime'], macros: { kcal: 103, proteinG: 21, carbsG: 1, fatG: 2 }, countsAsFood: true, ...dose })

describe('(a) doza në gramë shënon aq lugë sa ka', () => {
  it.each([
    [{ doseAmount: 50, doseUnit: 'g' as const }, 50, 206],
    [{ doseAmount: 25_000, doseUnit: 'mg' as const }, 25, 103],
    [{ doseAmount: 2, doseUnit: 'scoop' as const }, 50, 206],
  ])('%o', async (dose, grams, kcal) => {
    const store = await setup()
    const id = await whey(store, dose)
    await setSupplementTaken(store, { date: WEDNESDAY, supplementId: id, meal: 'bedtime' }, true)
    expect(await store.where('diary_entries', 'date', WEDNESDAY)).toMatchObject([{ grams, kcal }])
  })
})

const item = (key: keyof typeof VRULL_FOODS, grams: number): MyPlanItem => {
  const def = VRULL_FOODS[key]
  return { food: `vrull:${key}`, name: def.name, sourceId: `vrull:${key}`, unit: def.unit, unitGrams: def.unitGrams, step: def.unit === 'gram' ? 10 : 1, grams, count: grams / def.unitGrams, per100: def }
}
const keys = (options: MyPlanItem[]) => options.map((option) => option.food.replace('vrull:', '')).sort()

describe('(b) "Ndërro": vetëm e njëjta punë, me sasi që hahen', () => {
  it('orizi: vetëm karbohidrate, asnjë perime, vaj a mjaltë', () => {
    const options = vrullFoodOptions(item('rice', 350))
    expect(keys(options)).toEqual(['banana', 'beans', 'oats', 'potato', 'wholegrain_bread'])
    for (const option of options) expect(option.grams, option.food).toBeLessThanOrEqual(350)
  })

  it('domatja ndërrohet me perime, pa kilogramë', () => {
    const options = vrullFoodOptions(item('tomato', 120))
    expect(keys(options)).toEqual(['cucumber', 'salad'])
    for (const option of options) expect(option.grams).toBeLessThanOrEqual(350)
  })

  it('zëvendësimet e Jimit dhe të PDF-së mbeten brenda kufirit', () => {
    const apple: MyPlanItem = { food: 'apple', name: 'Mollë', sourceId: 'jim:apple', unit: 'piece', unitGrams: 182, step: 1, grams: 364, count: 2, per100: { kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 } }
    for (const option of [...jimFoodOptions(apple), ...pdfFoodOptions(apple, () => true, false)]) expect(option.grams, option.food).toBeLessThanOrEqual(364)
  })

  it('perimet e tua: pa pije, qumësht e fruta; patëllxhani i pjekur mbetet', async () => {
    const store = await setup()
    for (const [name, kcal, protein, carbs] of [['Spec', 31, 1, 6], ['Patëllxhan i pjekur', 60, 1, 9], ['Luleshtrydhe', 32, 0.7, 7.7], ['Qumesht pa yndyre', 35, 3.4, 5], ['Coca-Cola', 42, 0, 10.6], ['Lëng domate', 17, 0.8, 3.5]] as const) {
      await store.put('foods', { source: 'custom', name, kcal, protein_g: protein, carbs_g: carbs, fat_g: 0.2 })
    }
    expect((await userFoodOptions(store, item('tomato', 120))).map((option) => option.name).sort()).toEqual(['Patëllxhan i pjekur', 'Spec'])
    expect((await userFoodOptions(store, item('rice', 350))).map((option) => option.name)).toEqual([])
  })

  it('pjepri ndërrohet me fruta, jo me perime', () => {
    const melon: MyPlanItem = { food: 'cantaloupe', name: 'Pjepër', sourceId: 'jim:cantaloupe', unit: 'gram', unitGrams: 1, step: 10, grams: 270, count: 270, per100: { kcal: 34, proteinG: 0.8, carbsG: 8, fatG: 0.2 } }
    expect(keys(vrullFoodOptions(melon))).toEqual(['apple', 'banana'])
  })

  it('ushqimet e tua: pa makro të shpejta dhe pa perime te orizi; me kërkim dalin, me sasi që hahet', async () => {
    const store = await setup()
    await logQuickMacros(store, { date: WEDNESDAY, meal: 'lunch', name: 'Sanduiç nga furra', kcal: 245, proteinG: 20, carbsG: 30, fatG: 5, favorite: false })
    await store.put('foods', { source: 'custom', name: 'Kastravec i kopshtit', kcal: 14, protein_g: 0.6, carbs_g: 3, fat_g: 0.2 })
    await store.put('foods', { source: 'custom', source_id: 'dish:x', name: 'Pilaf i shtëpisë', kcal: 150, protein_g: 3, carbs_g: 30, fat_g: 2, serving_g: 300 })
    const rice = item('rice', 350)
    expect((await userFoodOptions(store, rice)).map((option) => option.name)).toEqual(['Pilaf i shtëpisë'])
    expect(await userFoodOptions(store, rice, 'sandu')).toEqual([])
    expect(await userFoodOptions(store, null, 'sandu')).toEqual([])
    const [cucumber] = await userFoodOptions(store, rice, 'kastravec')
    expect(cucumber.grams).toBeLessThanOrEqual(350)
  })
})

describe('(c) "Zhvendos" e merr me vete shenjën "E mora"', () => {
  async function taken(store: Store, meal: 'bedtime' | 'breakfast_1' = 'bedtime') {
    const id = await saveSupplement(store, { name: 'Impact Whey', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 25, timing: ['breakfast_1', 'bedtime'], macros: { kcal: 103, proteinG: 21, carbsG: 1, fatG: 2 }, countsAsFood: true })
    const { diary } = await setSupplementTaken(store, { date: WEDNESDAY, supplementId: id, meal }, true)
    return { id, row: diary! }
  }
  const marks = async (store: Store) => (await store.all('supplement_logs')).map((log) => `${String(log.date)} ${String(log.timing)}`).sort()

  it('te dita tjetër, dhe "Zhbëj" e kthen', async () => {
    const store = await setup()
    const { row } = await taken(store)
    const { undo } = await moveDiaryEntries(store, [row], { date: '2026-12-08', meal: 'dinner' })
    // Koha e suplementit mbetet: çipi i mbrëmjes i ditës tjetër e tregon të marrë.
    expect(await marks(store)).toEqual(['2026-12-08 bedtime'])
    await undo()
    expect(await marks(store)).toEqual([`${WEDNESDAY} bedtime`])
  })

  it('te një vakt i suplementit: shenja shkon te ai vakt', async () => {
    const store = await setup()
    const { row } = await taken(store)
    await moveDiaryEntries(store, [row], { date: '2026-12-08', meal: 'breakfast_1' })
    expect(await marks(store)).toEqual(['2026-12-08 breakfast_1'])
  })

  it('kur vendi e ka tashmë shenjën, nuk bëhet e dyta', async () => {
    const store = await setup()
    const { id, row } = await taken(store)
    await setSupplementTaken(store, { date: '2026-12-08', supplementId: id, meal: 'bedtime' }, true)
    const { undo } = await moveDiaryEntries(store, [row], { date: '2026-12-08', meal: 'dinner' })
    expect(await marks(store)).toEqual(['2026-12-08 bedtime'])
    await undo()
    expect(await marks(store)).toEqual(['2026-12-08 bedtime', `${WEDNESDAY} bedtime`])
  })

  it('pas zhvendosjes, heqja e pluhurit heq edhe shenjën; heqja e shenjës heq edhe pluhurin', async () => {
    const first = await setup()
    const { row } = await taken(first)
    await moveDiaryEntries(first, [row], { date: WEDNESDAY, meal: 'lunch' })
    await takeOffDiaryEntry(first, row)
    expect(await marks(first)).toEqual([])

    const second = await setup()
    const next = await taken(second)
    await moveDiaryEntries(second, [next.row], { date: WEDNESDAY, meal: 'lunch' })
    await setSupplementTaken(second, { date: WEDNESDAY, supplementId: next.id, meal: 'bedtime' }, false)
    expect(await marks(second)).toEqual([])
    expect(await second.where('diary_entries', 'date', WEDNESDAY)).toEqual([])
    expect((await supplementList(second)).length).toBe(1)
  })
})

describe('(c) pluhuri i planit dhe ai i shënuar me dorë', () => {
  const jim = async (store: Store, date = WEDNESDAY) => (await store.put('foods', { source: 'template', source_id: 'jim:protein', name: 'Pluhur proteine', kcal: 400, protein_g: 80, carbs_g: 8, fat_g: 5, id: undefined, date })).id
  const planRow = async (store: Store, foodId: string, meal: 'breakfast_1' | 'lunch') =>
    (await store.put('diary_entries', { date: WEDNESDAY, meal, food_id: foodId, grams: 30, kcal: 120, protein_g: 24, carbs_g: 2, fat_g: 1, logged_at: at(WEDNESDAY, '08:00').toISOString() })).id
  const marks = async (store: Store) => (await store.all('supplement_logs')).map((log) => `${String(log.date)} ${String(log.timing)}`).sort()

  /** Mëngjesi ka pluhurin e planit dhe whey-n e shënuar (pa rresht); whey-ja shënohet me dorë edhe te dreka. */
  async function setupMarked() {
    const store = await setup()
    const id = await saveSupplement(store, { name: 'Impact Whey', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 25, timing: ['breakfast_1'], macros: { kcal: 103, proteinG: 21, carbsG: 1, fatG: 2 }, countsAsFood: true })
    const plan = await planRow(store, await jim(store), 'breakfast_1')
    await setSupplementTaken(store, { date: WEDNESDAY, supplementId: id, meal: 'breakfast_1' }, true)
    const [whey] = (await store.all('foods')).filter((row) => row.source_id === `supplement:${id}`)
    const hand = await planRow(store, whey.id, 'lunch')
    return { store, id, plan, hand }
  }

  it('fshirja e rreshtit të drekës nuk e heq shenjën e mëngjesit', async () => {
    const { store, hand } = await setupMarked()
    await takeOffDiaryEntry(store, hand)
    expect(await marks(store)).toEqual([`${WEDNESDAY} breakfast_1`])
  })

  it('zhvendosja e rreshtit të drekës nuk e zhvendos shenjën e mëngjesit', async () => {
    const { store, hand } = await setupMarked()
    await moveDiaryEntries(store, [hand], { date: '2026-12-08', meal: 'lunch' })
    expect(await marks(store)).toEqual([`${WEDNESDAY} breakfast_1`])
  })

  it('heqja e shenjës së mëngjesit nuk e fshin rreshtin e drekës', async () => {
    const { store, id, hand } = await setupMarked()
    await setSupplementTaken(store, { date: WEDNESDAY, supplementId: id, meal: 'breakfast_1' }, false)
    expect(await marks(store)).toEqual([])
    expect((await store.where('diary_entries', 'date', WEDNESDAY)).map((row) => row.id)).toContain(hand)
  })

  it('zhvendosja e pluhurit të planit e merr me vete shenjën, dhe "Zhbëj" e kthen', async () => {
    const { store, plan } = await setupMarked()
    const { undo } = await moveDiaryEntries(store, [plan], { date: '2026-12-08', meal: 'breakfast_1' })
    expect(await marks(store)).toEqual(['2026-12-08 breakfast_1'])
    await undo()
    expect(await marks(store)).toEqual([`${WEDNESDAY} breakfast_1`])
  })
})

describe('(e) lista e blerjeve', () => {
  const salmon = catalogFood({ id: 'usda-fdc-1', nameEn: 'Fish, salmon, Atlantic, farmed, cooked, dry heat', group: 'Finfish and Shellfish Products' })

  it('ushqimi i Listës te rafti i vet, me peshën e gatuar; edhe te plani i një dite të javës dhe te një gatim', async () => {
    const store = await setup()
    await savePlanBase(store, 'vrull')
    const food = await store.put('foods', { source: 'catalog', source_id: salmon.id, name: 'Salmon i pjekur', kcal: 206, protein_g: 22, carbs_g: 0, fat_g: 12 })
    const dish = await store.put('foods', { source: 'custom', source_id: 'dish:x', name: 'Tavë', kcal: 150, protein_g: 10, carbs_g: 10, fat_g: 8 })
    // Një vakt i ruajtur te plani: orizi i Vrullit si ushqim i përdoruesit mbetet oriz i thatë.
    const rice = await store.put('foods', { source: 'template', source_id: 'vrull:rice', name: VRULL_FOODS.rice.name, kcal: 130, protein_g: 2.7, carbs_g: 27.8, fat_g: 0.3 })
    await addWeekday(store, 3)
    const planned = (row: { id: string; name?: unknown; source_id?: unknown }) => userFoodItem({ id: row.id, name: String(row.name), sourceId: String(row.source_id), per100: { kcal: 150, proteinG: 10, carbsG: 10, fatG: 5 } }, 200)
    for (const meal of ['breakfast_1', 'lunch', 'snack_pm', 'dinner', 'bedtime'] as const) await saveWeekdayMeal(store, 3, meal, meal === 'lunch' ? [planned(food), planned(dish), planned(rice)] : [])
    const data = await shoppingData(store, [salmon])
    expect(data.lines.find((line) => line.food === `food:${food.id}`)).toMatchObject({ aisle: 'meat', cooked: true })
    expect(data.lines.find((line) => line.food === `food:${dish.id}`)).toMatchObject({ cooked: true })
    expect(data.lines.filter((line) => line.name === VRULL_FOODS.rice.name)).toMatchObject([{ food: 'vrull:rice', aisle: 'pantry', raw: true, cooked: false }])
  })
})

describe('(g) çdo ditë e kaluar mban objektivin që kishte', () => {
  const profile = { ...EMPTY_TARGETS_PROFILE, sex: 'male' as const, heightCm: 185, activity: 'sedentary' as const, goal: 'gain' as const }
  const targetsOf = async (store: Store, date: string) => (await nutritionDay(store, date, at(WEDNESDAY, '21:00'))).targets

  it('ndryshimi i qëllimit nuk i prek ditët pa asnjë shënim, as me dy ndryshime radhazi', async () => {
    const store = await setup()
    await saveTargetsProfile(store, profile, '2026-12-01')
    const before = await targetsOf(store, '2026-12-03')
    await saveTargetsProfile(store, { ...profile, goal: 'lose' }, '2026-12-05')
    const middle = await targetsOf(store, '2026-12-06')
    expect(middle).not.toEqual(before)
    await saveTargetsProfile(store, { ...profile, goal: 'maintain' }, WEDNESDAY)
    await saveTargetsProfile(store, { ...profile, goal: 'maintain', activity: 'physical' }, WEDNESDAY)
    expect(await targetsOf(store, '2026-12-03')).toEqual(before)
    expect(await targetsOf(store, '2026-12-06')).toEqual(middle)
    expect(await targetsOf(store, '2026-12-05')).toEqual(middle)
    expect(await targetsOf(store, WEDNESDAY)).not.toEqual(middle)
    // Një lloj dite i zgjedhur me dorë për një ditë të kaluar merr objektivin e asaj kohe.
    await saveTargets(store, '2026-12-03', 'rest', true)
    // E mërkura 2 dhjetor, pushim, me profilin e asaj kohe.
    expect(await targetsOf(store, '2026-12-03')).toEqual(await targetsOf(store, '2026-12-02'))
  })

  it('ndryshimi i ditëve të stërvitjes nuk i prek ditët e kaluara, as pa objektiva personale', async () => {
    for (const personal of [true, false]) {
      const store = await setup()
      if (personal) await saveTargetsProfile(store, profile, '2026-12-01')
      // E enjtja 3 dhjetor ishte ditë stërvitjeje; e mërkura 9 është sot.
      const before = await targetsOf(store, '2026-12-03')
      await updateProfile(store, { trainingDays: [1, 2] }, () => at(WEDNESDAY, '21:00'))
      expect(await targetsOf(store, '2026-12-03')).toEqual(before)
      expect((await nutritionDay(store, '2026-12-03', at(WEDNESDAY, '21:00'))).dayType).toBe('training')
      expect((await nutritionDay(store, '2026-12-10', at(WEDNESDAY, '21:00'))).dayType).toBe('rest')
    }
  })

  it('edhe ndërrimi i programit me ditë të reja', async () => {
    const store = await setup()
    await saveTargetsProfile(store, profile, '2026-12-01')
    const before = await targetsOf(store, '2026-12-03')
    const [program] = await store.all('programs')
    await switchProgram(store, program.id, { training_days: [1, 2] })
    expect(await targetsOf(store, '2026-12-03')).toEqual(before)
  })

  it('kalimi te "Plani i Jimit" nuk i prek ditët e kaluara; kolonat e vjetra mbeten ato të sotmet', async () => {
    const store = await setup()
    await saveTargetsProfile(store, profile, '2026-12-01')
    const before = await targetsOf(store, '2026-12-03')
    await setTargetsChoice(store, 'jim', WEDNESDAY)
    expect(await targetsOf(store, '2026-12-03')).toEqual(before)
    await saveTargetsProfile(store, { ...profile, goal: 'lose' }, WEDNESDAY)
    expect(await targetsOf(store, '2026-12-03')).toEqual(before)
    expect((await store.all('user_settings'))[0]).toMatchObject({ goal: 'lose', targets_from: '2026-12-01' })
  })
})
