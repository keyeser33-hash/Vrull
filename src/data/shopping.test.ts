import { createDatabase } from './db'
import { saveDish } from './dishes'
import { saveMyPlanMeal, userFoodItem } from './my-plan'
import { savePlanBase } from './plan-base'
import { completeOnboarding } from './profile'
import { loadChecked, saveChecked, shoppingData } from './shopping'
import { createLocalStore } from './store'
import { EMPTY_TARGETS_PROFILE, saveTargetsProfile } from './targets-profile'

// Lista e blerjeve (V107): e mërkura 9 dhjetor, stërvitje e hënë, e mërkurë, e premte; 7 ditë nga e mërkura.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

async function setup(base: 'vrull' | 'jim', time = '09:00') {
  const store = createLocalStore(createDatabase(`shopping-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-12-09', time) })
  await completeOnboarding(store, { weightKg: 62, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at('2026-12-01', '08:00'))
  await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'light', goal: 'lose' }, '2026-12-01')
  await savePlanBase(store, base)
  return store
}

describe('lista e blerjeve (të dhënat)', () => {
  it('7 ditët nga e mërkura: 3 stërvitje dhe 4 pushim; ushqimet e Vrullit', async () => {
    const data = await shoppingData(await setup('vrull'))
    // E mërkurë, e enjte, e premte, e shtunë, e diel, e hënë, e martë: stërvitje mër, premte, hënë.
    expect(data).toMatchObject({ training: 3, rest: 4, start: '2026-12-09' })
    const foods = data.lines.map((line) => line.food)
    expect(foods).toEqual(expect.arrayContaining(['vrull:egg', 'vrull:chicken_breast', 'vrull:rice', 'vrull:wholegrain_bread']))
    expect(foods.every((food) => food.startsWith('vrull:'))).toBe(true)
    // 5 vakte në çdo ditë; asnjë rresht pa sasi.
    for (const line of data.lines) expect(line.amount.kind === 'mass' ? line.amount.grams : 1).toBeGreaterThan(0)
  })

  it('me bazën e Jimit lista del nga plani i Jimit, pa pluhur proteine', async () => {
    const data = await shoppingData(await setup('jim'))
    const foods = data.lines.map((line) => line.food)
    expect(foods).toContain('salmon')
    expect(foods).not.toContain('protein')
  })

  it('pas mesnate, kur dita e ushqimit është ende dje, lista nis nga data e kalendarit', async () => {
    const data = await shoppingData(await setup('vrull', '01:00'))
    expect(data.start).toBe('2026-12-09')
    expect(data.training + data.rest).toBe(7)
  })

  it('gatimi te plani zbërthehet në përbërës, edhe pasi është ndryshuar (V258a)', async () => {
    const store = await setup('vrull')
    const rice = await store.put('foods', { source: 'template', source_id: 'vrull:rice', name: 'Oriz', kcal: 130, protein_g: 2.7, carbs_g: 27.8, fat_g: 0.3 })
    const leek = await store.put('foods', { source: 'custom', name: 'Presh', kcal: 61, protein_g: 1.5, carbs_g: 14, fat_g: 0.3 })
    const input = { name: 'Oriz me presh', cookedG: 1000, potG: null, servings: 4 }
    const id = await saveDish(store, { ...input, items: [{ foodId: rice.id, grams: 100 }, { foodId: leek.id, grams: 100 }] }, '1 porcion')
    const stored = (await store.get('foods', id))!
    const item = userFoodItem({ id, name: input.name, sourceId: String(stored.source_id), per100: { kcal: 100, proteinG: 3, carbsG: 20, fatG: 1 } }, 500)
    for (const dayType of ['training', 'rest'] as const) await saveMyPlanMeal(store, dayType, 'lunch', [item])
    // Ndryshimi pas vendosjes te plani: receta është tjetër, gatimi i njëjti.
    await saveDish(store, { ...input, id, items: [{ foodId: rice.id, grams: 400 }, { foodId: leek.id, grams: 200 }] }, '1 porcion')
    const data = await shoppingData(store)
    const foods = data.lines.map((line) => line.food)
    expect(foods).not.toContain(`food:${id}`)
    // Gjysma e tenxheres në ditë, 7 ditë: 700 g presh.
    expect(data.lines.find((line) => line.food === `food:${leek.id}`)?.amount).toEqual({ kind: 'mass', grams: 700 })
    expect(foods.filter((food) => food === 'vrull:rice')).toHaveLength(1)
  })

  it('shenjat "E mora" mbeten 7 ditë nga dita kur u shënuan, edhe kur ndërron java', () => {
    const memory = new Map<string, string>()
    const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) }
    // E diela 13 dhjetor: vezët; e hëna 14: edhe orizi. Vezët mbeten deri të shtunën 19.
    saveChecked('2026-12-13', new Set(['vrull:egg']), storage)
    saveChecked('2026-12-14', new Set(['vrull:egg', 'vrull:rice']), storage)
    expect([...loadChecked('2026-12-14', storage)].sort()).toEqual(['vrull:egg', 'vrull:rice'])
    expect([...loadChecked('2026-12-19', storage)].sort()).toEqual(['vrull:egg', 'vrull:rice'])
    expect([...loadChecked('2026-12-20', storage)]).toEqual(['vrull:rice'])
    expect(loadChecked('2026-12-21', storage).size).toBe(0)
    expect(memory.size).toBe(0)
    // Hiqet shenja: kthehet sërish me datën e re.
    saveChecked('2026-12-13', new Set(['vrull:egg']), storage)
    saveChecked('2026-12-15', new Set(), storage)
    expect(loadChecked('2026-12-15', storage).size).toBe(0)
    memory.set('vrull.shopping.checked', '{dëmtuar')
    expect(loadChecked('2026-12-07', storage).size).toBe(0)
    memory.set('vrull.shopping.checked', JSON.stringify({ week: '2026-12-07', foods: ['vrull:egg'] }))
    expect(loadChecked('2026-12-09', storage).size).toBe(0)
  })
})
