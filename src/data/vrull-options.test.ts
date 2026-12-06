import { VRULL_FOODS, type VrullFoodKey } from '@/nutrition/vrull-plan'
import { createDatabase } from './db'
import { hasCustomPlan, type MyPlanItem, myPlan, saveMyPlanMeal, switchPlanBase, vrullFoodOptions } from './my-plan'
import { readPlanBase, savePlanBase } from './plan-base'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'

// Ndërrimet nga Plani i Vrullit (V106) dhe kalimi i bazës me heqjen e ndryshimeve.
const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-09T09:00:00')
const TARGETS = { kcal: 2200, proteinG: 140, carbsG: 250, fatG: 70 }
const MEALS = ['breakfast_1', 'lunch', 'dinner'] as const

async function setup() {
  const store = createLocalStore(createDatabase(`vrull-options-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOW })
  await completeOnboarding(store, { weightKg: 62, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => NOW)
  return store
}

const itemOf = async (store: Awaited<ReturnType<typeof setup>>, key: VrullFoodKey): Promise<MyPlanItem> => {
  const plan = await myPlan(store, 'training', MEALS, TARGETS)
  return plan.meals.flatMap((meal) => meal.items).find((item) => item.food === `vrull:${key}`)!
}

describe('vrullFoodOptions', () => {
  it('pulë: proteinat e tjera dhe ushqimet e të njëjtit dyqan, pa vetë pulën, me proteinën e njëjtë', async () => {
    const store = await setup()
    await savePlanBase(store, 'vrull')
    const chicken = await itemOf(store, 'chicken_breast')
    const options = vrullFoodOptions(chicken)
    const keys = options.map((option) => option.food)
    expect(keys).not.toContain('vrull:chicken_breast')
    expect(keys).toEqual(expect.arrayContaining(['vrull:beef', 'vrull:greek_yogurt', 'vrull:cottage_cheese']))
    const beef = options.find((option) => option.food === 'vrull:beef')!
    const protein = (item: MyPlanItem) => (item.per100.proteinG * item.grams) / 100
    // Porcioni rrumbullakoset në hapin e njësisë: afërsisht e njëjta proteinë.
    expect(Math.abs(protein(beef) - protein(chicken))).toBeLessThan(5)
    expect(beef.name).toBe(VRULL_FOODS.beef.name)
    expect(beef.sourceId).toBe('vrull:beef')
  })

  it('me të njëjtin dyqan, edhe pse lloji i makros ndryshon: domatja ndërrohet me patatën', async () => {
    const store = await setup()
    await savePlanBase(store, 'vrull')
    const keys = vrullFoodOptions(await itemOf(store, 'tomato')).map((option) => option.food)
    expect(keys).toEqual(expect.arrayContaining(['vrull:potato', 'vrull:apple', 'vrull:banana', 'vrull:salad']))
    expect(keys).not.toContain('vrull:tomato')
  })

  it('pa artikull ("Shto ushqim"): të 19-t, me një njësi', () => {
    const options = vrullFoodOptions(null)
    expect(options).toHaveLength(Object.keys(VRULL_FOODS).length)
    expect(options.find((option) => option.food === 'vrull:egg')).toMatchObject({ count: 1, grams: 50 })
    expect(options.find((option) => option.food === 'vrull:rice')).toMatchObject({ unit: 'gram', grams: 100 })
  })

  it('një artikull i Jimit merr ushqime të Vrullit të të njëjtit lloj makroje', () => {
    const jim: MyPlanItem = { food: 'tuna', name: 'Ton', sourceId: 'jim:tuna', unit: 'gram', per100: { kcal: 116, proteinG: 26, carbsG: 0, fatG: 1 }, unitGrams: 1, step: 10, grams: 140, count: 140 }
    const keys = vrullFoodOptions(jim).map((option) => option.food)
    expect(keys).toContain('vrull:chicken_breast')
    expect(keys).not.toContain('vrull:rice')
  })
})

describe('kalimi i bazës', () => {
  it('heq ndryshimet e të dy llojeve të ditës dhe ruan bazën', async () => {
    const store = await setup()
    for (const dayType of ['training', 'rest'] as const) {
      const plan = await myPlan(store, dayType, MEALS, TARGETS)
      await saveMyPlanMeal(store, dayType, plan.meals, 'lunch', [])
    }
    expect(await hasCustomPlan(store)).toBe(true)
    await switchPlanBase(store, 'vrull')
    expect(await hasCustomPlan(store)).toBe(false)
    expect(await readPlanBase(store)).toBe('vrull')
    expect((await myPlan(store, 'rest', MEALS, TARGETS)).custom).toBe(false)
    await switchPlanBase(store, 'jim')
    expect(await readPlanBase(store)).toBe('jim')
  })
})
