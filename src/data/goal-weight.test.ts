import { weightGoalView, weightNow } from './goal-weight'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { saveMeasurement } from './progress'
import { createLocalStore } from './store'
import { EMPTY_TARGETS_PROFILE, saveTargetsProfile, setTargetsChoice, type TargetsInput } from './targets-profile'

// Pesha e synuar (V189) nga baza: 88 kg më 1 dhjetor, humbje 0,5% në javë drejt 82 kg.
const USER = '11111111-1111-4111-8111-111111111111'
const TODAY = '2026-12-22'
const goalWeight = { kg: 82, startKg: 88, setOn: '2026-12-01' }
const losing: TargetsInput = { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'lose', goalWeight }

async function setup(input: TargetsInput = losing, weights: [string, number][] = [['2026-12-17', 86.3], ['2026-12-19', 86.5], ['2026-12-21', 86.1]], startKg = 88) {
  const store = createLocalStore(createDatabase(`goal-weight-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date(`${TODAY}T09:00:00`) })
  await completeOnboarding(store, { weightKg: startKg, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  await saveTargetsProfile(store, input, '2026-12-01')
  for (const [date, kg] of weights) await saveMeasurement(store, date, { weight_kg: kg })
  return store
}

describe('pesha e synuar nga baza', () => {
  it('pesha e tanishme është mesatarja 7-ditore, me numrin e peshimeve', async () => {
    expect(await weightNow(await setup())).toEqual({ kg: 86.3, date: '2026-12-21', weighIns: 3, averaged: true })
  })

  it('me 2 matje është pesha e fundit, jo mesatare (V221c)', async () => {
    const two = await setup(losing, [['2026-12-19', 86.5], ['2026-12-21', 86.1]])
    expect(await weightNow(two)).toEqual({ kg: 86.1, date: '2026-12-21', weighIns: 2, averaged: false })
  })

  it('sa mbeten dhe data nga ritmi i objektivave', async () => {
    expect(await weightGoalView(await setup(), TODAY)).toEqual({ state: 'ahead', kg: 82, currentKg: 86.3, remainingKg: 4.3, date: '2027-03-03' })
  })

  it('kur dyshemeja e kalorive e ngadalëson ritmin, shtyhet edhe data (V189a)', async () => {
    // Grua, 165 cm, 60 kg, humbje 1%: objektivat ndalen te BMR-ja, ndaj ritmi i vërtetë është më i vogël.
    const woman: TargetsInput = { ...losing, sex: 'female', heightCm: 165, ratePct: 1, goalWeight: { kg: 55, startKg: 60, setOn: '2026-12-01' } }
    const view = (await weightGoalView(await setup(woman, [['2026-12-21', 60]], 60), TODAY))!
    // Me 1% të plotë do të ishte 8,7 javë = 21 shkurt.
    expect(view.state).toBe('ahead')
    expect(view.date! > '2027-03-01').toBe(true)
  })

  it('e arritur, e vjetruar, joaktive me "Plani i Jimit", dhe null pa një', async () => {
    const reached = await setup(losing, [['2026-12-17', 82], ['2026-12-19', 81.8], ['2026-12-21', 81.9]])
    expect(await weightGoalView(reached, TODAY)).toMatchObject({ state: 'reached' })
    expect(await weightGoalView(await setup(losing, []), TODAY)).toMatchObject({ state: 'stale', date: null })
    await setTargetsChoice(reached, 'jim', TODAY)
    expect(await weightGoalView(reached, TODAY)).toMatchObject({ state: 'inactive' })
    expect(await weightGoalView(await setup({ ...losing, goalWeight: null }), TODAY)).toBeNull()
  })

  it('një qëllim i ndërruar te telefoni tjetër e bën joaktive', async () => {
    const store = await setup()
    const [row] = await store.all('user_settings')
    await store.put('user_settings', { id: row.id, goal: 'gain' })
    expect(await weightGoalView(store, TODAY)).toMatchObject({ state: 'inactive' })
  })
})
