import { createDatabase } from './db'
import { savePlanBase } from './plan-base'
import { completeOnboarding } from './profile'
import { loadChecked, mondayOf, saveChecked, shoppingData } from './shopping'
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
    expect(data).toMatchObject({ training: 3, rest: 4, week: '2026-12-07' })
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

  it('pas mesnate, para ditës së re të ushqimit, javët numërohen nga dita e djeshme', async () => {
    const data = await shoppingData(await setup('vrull', '01:00'))
    expect(data.week).toBe('2026-12-07')
    expect(data.training + data.rest).toBe(7)
  })

  it('e hëna e javës', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07')
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')
  })

  it('shenjat "E mora" ruhen për javën dhe pastrohen kur kalon java', () => {
    const memory = new Map<string, string>()
    const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) }
    saveChecked('2026-12-07', new Set(['vrull:egg']), storage)
    expect([...loadChecked('2026-12-07', storage)]).toEqual(['vrull:egg'])
    expect(loadChecked('2026-12-14', storage).size).toBe(0)
    expect(memory.size).toBe(0)
    memory.set('vrull.shopping.checked', '{dëmtuar')
    expect(loadChecked('2026-12-07', storage).size).toBe(0)
  })
})
