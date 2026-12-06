import { createDatabase } from './db'
import { logTemplateMeal, nutritionDay } from './nutrition'
import { adoptVrullBase, pinPlanBase } from './my-plan'
import { readPlanBase, savedPlanBase, savePlanBase } from './plan-base'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { EMPTY_TARGETS_PROFILE, saveTargetsProfile } from './targets-profile'

// Baza e Planit tim (V106): pa vlerë mbetet plani i Jimit; me 'vrull' dhe objektivat personale, ushqimet e Vrullit.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)
const WEDNESDAY = '2026-12-09'

async function setup(personal = true) {
  const store = createLocalStore(createDatabase(`plan-base-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(WEDNESDAY, '09:00') })
  await completeOnboarding(store, { weightKg: 62, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at('2026-12-01', '08:00'))
  if (personal) await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'light', goal: 'lose' }, '2026-12-01')
  return store
}

const lunchFoods = async (store: Awaited<ReturnType<typeof setup>>) =>
  (await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))).meals.find((meal) => meal.meal === 'lunch')!.template.map((item) => item.food)

describe('baza e Planit tim', () => {
  it('pa vlerë është plani i Jimit, që llogaritë e vjetra të mos ndryshojnë', async () => {
    const store = await setup()
    expect(await readPlanBase(store)).toBe('jim')
    expect(await lunchFoods(store)).toContain('tuna')
  })

  it('kalimi i parë te "Të miat" zgjedh Vrullin vetëm kur baza s\'është ruajtur; e nguli ndalon kalimin', async () => {
    const store = await setup()
    expect(await savedPlanBase(store)).toBeNull()
    await pinPlanBase(store)
    expect(await savedPlanBase(store)).toBe('jim')
    await adoptVrullBase(store)
    expect(await readPlanBase(store)).toBe('jim')
    const fresh = await setup()
    await adoptVrullBase(fresh)
    expect(await readPlanBase(fresh)).toBe('vrull')
    await pinPlanBase(fresh)
    expect(await savedPlanBase(fresh)).toBe('vrull')
  })

  it('Plani i Vrullit me objektivat personale: ushqime të Listës, dita te objektivat', async () => {
    const store = await setup()
    await savePlanBase(store, 'vrull')
    expect(await readPlanBase(store)).toBe('vrull')
    expect(await lunchFoods(store)).toEqual(['vrull:chicken_breast', 'vrull:rice', 'vrull:salad', 'vrull:olive_oil'])
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))
    const kcal = day.meals.reduce((total, meal) => total + meal.templateTotals.kcal, 0)
    expect(Math.abs(kcal - day.targets!.kcal) / day.targets!.kcal).toBeLessThanOrEqual(0.05)
  })

  it('me "Plani i Jimit" te objektivat vaktet mbeten të Jimit edhe me bazën e Vrullit (V94)', async () => {
    const store = await setup(false)
    await savePlanBase(store, 'vrull')
    expect(await lunchFoods(store)).toContain('tuna')
  })

  it('regjistrimi nga plani krijon ushqimin një herë, me emrin dhe vlerat e Listës', async () => {
    const store = await setup()
    await savePlanBase(store, 'vrull')
    await logTemplateMeal(store, WEDNESDAY, 'lunch')
    await logTemplateMeal(store, '2026-12-10', 'lunch')
    const foods = (await store.all('foods')).filter((row) => row.source === 'template')
    expect(foods.map((row) => [row.source_id, row.name, row.kcal]).sort()).toEqual([
      ['vrull:chicken_breast', 'Gjoks pule pa lëkurë, i pjekur', 165],
      ['vrull:olive_oil', 'Vaj ulliri', 884],
      ['vrull:rice', 'Oriz i bardhë, i zier', 130],
      ['vrull:salad', 'Sallatë jeshile', 15],
    ])
  })
})
