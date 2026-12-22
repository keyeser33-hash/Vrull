import { createFakeRemote } from '@/test/fake-remote'
import { SAMPLE_PROFILE, type TestClock } from '@/routes/programme-test-setup'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { setReminderToggle } from './reminders'
import { rememberAvoid } from './session-adapt'
import { settingsRow } from './settings-row'
import { createLocalStore, type LocalStore } from './store'
import { saveStretch, sessionStretch, stretchPlan, stretchSeconds, stretchWeek } from './stretching'
import { createSync } from './sync'
import { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'

// Shtrirja mbi bazën (V191): plani nga seanca, sekondat e ditës te `user_settings.reminders` (`stretch:<data>`) dhe java.

const clock: TestClock = { date: new Date(2026, 8, 6, 17, 30) }
let store: LocalStore
beforeEach(async () => {
  clock.date = new Date(2026, 8, 6, 17, 30)
  store = createLocalStore(createDatabase(`stretching-${crypto.randomUUID()}`), { userId: () => 'u', now: () => clock.date })
  await completeOnboarding(store, SAMPLE_PROFILE, () => clock.date)
})

const reminders = async () => ((await settingsRow(store))!.reminders ?? {}) as Record<string, unknown>
const stretchKeys = async () => Object.keys(await reminders()).filter((key) => key.startsWith('stretch:')).sort()

/** Stërvitja e radhës me të gjitha setet e planit, e mbyllur. */
async function workout({ finish = true } = {}) {
  const sessionId = await startWorkout(store)
  for (const slot of (await trainingSnapshot(store))!.plan.slots) await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10, rir: 2 })
  if (finish) await finishWorkout(store, sessionId)
  return sessionId
}

describe('plani', () => {
  it('nga setet e seancës: gjoks, triceps, pulpa; pa seancë, gjithë trupi', async () => {
    const id = await workout()
    const plan = await stretchPlan(store, id)
    expect(plan.session).toEqual({ id, dayName: 'Gjoks, triceps, pulpa' })
    const groups = plan.stretches.map((stretch) => stretch.group)
    expect(groups).toEqual(expect.arrayContaining(['gjoksi', 'tricepsi', 'pulpat']))
    expect(groups).not.toContain('kofshet-e-pasme')
    const body = await stretchPlan(store, null)
    expect(body.session).toBeNull()
    expect(body.stretches.map((stretch) => stretch.group)).toEqual(expect.arrayContaining(['kuadricepsi', 'kofshet-e-pasme', 'vithet', 'pulpat', 'gjoksi', 'shpina']))
  })

  it('një seancë e fshirë ose pa sete jep gjithë trupin', async () => {
    const id = await startWorkout(store)
    expect((await stretchPlan(store, id)).stretches).toEqual((await stretchPlan(store, null)).stretches)
    expect(await stretchPlan(store, '99999999-9999-4999-8999-999999999999')).toMatchObject({ session: null, avoid: [] })
  })

  it('vendi që dhemb ("Përshtate për sot"): shtrirjet që e ngarkojnë nuk dalin', async () => {
    const id = await workout()
    expect((await stretchPlan(store, id)).stretches.some((stretch) => stretch.joints.includes('shoulder'))).toBe(true)
    await rememberAvoid(store, ['shoulder'])
    const plan = await stretchPlan(store, id)
    expect(plan.avoid).toEqual(['shoulder'])
    expect(plan.stretches.filter((stretch) => stretch.joints.includes('shoulder'))).toEqual([])
    expect(plan.stretches.length).toBeGreaterThanOrEqual(4)
  })
})

describe('sekondat e ditës dhe java', () => {
  it('mblidhen në një ditë, dy ditë janë dy herë, dhe cilësimet e tjera nuk preken', async () => {
    await setReminderToggle(store, 'water', false)
    await saveStretch(store, '2026-09-07', 150)
    await saveStretch(store, '2026-09-07', 60)
    await saveStretch(store, '2026-09-09', 330)
    expect(await stretchKeys()).toEqual(['stretch:2026-09-07', 'stretch:2026-09-09'])
    expect(await stretchSeconds(store, '2026-09-07')).toBe(210)
    expect(await stretchSeconds(store, '2026-09-08')).toBe(0)
    expect((await reminders()).water).toBe(false)
    expect(await stretchWeek(store, '2026-09-13')).toEqual({ times: 2, minutes: 9 })
    expect(await stretchWeek(store, '2026-09-14')).toEqual({ times: 0, minutes: 0 })
  })

  it('dy ruajtje njëkohësisht mblidhen të dyja', async () => {
    await Promise.all([saveStretch(store, '2026-09-07', 90), saveStretch(store, '2026-09-07', 30)])
    expect(await stretchSeconds(store, '2026-09-07')).toBe(120)
  })

  it('ditët më të vjetra se 26 javë hiqen në të njëjtin shkrim', async () => {
    await saveStretch(store, '2026-03-01', 60)
    await saveStretch(store, '2026-03-09', 60)
    await saveStretch(store, '2026-09-07', 60)
    expect(await stretchKeys()).toEqual(['stretch:2026-03-09', 'stretch:2026-09-07'])
  })

  it('asgjë e mbajtur nuk shkruan asgjë; një vlerë e prishur lexohet si zero', async () => {
    await saveStretch(store, '2026-09-07', 0.4)
    expect(await stretchKeys()).toEqual([])
    const row = (await settingsRow(store))!
    await store.patchKeys('user_settings', row.id, 'reminders', { 'stretch:2026-09-07': 'shumë', 'stretch:2026-09-08': -5 })
    expect(await stretchWeek(store, '2026-09-08')).toEqual({ times: 0, minutes: 0 })
    await saveStretch(store, '2026-09-07', 60)
    expect(await stretchSeconds(store, '2026-09-07')).toBe(60)
  })
})

describe('butoni te mbyllja', () => {
  it('sot: minutat e planit dhe ajo që u mbajt tashmë; edhe pas mesnate, deri sa ndërron dita e ushqimit', async () => {
    clock.date = new Date(2026, 8, 6, 23, 30)
    const id = await workout()
    const plan = await stretchPlan(store, id)
    const before = await sessionStretch(store, id)
    expect(before).toEqual({ minutes: expect.any(Number), heldMinutes: 0 })
    expect(before!.minutes).toBe(Math.round(plan.stretches.reduce((total, stretch) => total + stretch.sides * 35, 0) / 60))
    clock.date = new Date(2026, 8, 7, 0, 20)
    await saveStretch(store, '2026-09-06', 230)
    expect(await sessionStretch(store, id)).toMatchObject({ heldMinutes: 4 })
    clock.date = new Date(2026, 8, 7, 12, 0)
    expect(await sessionStretch(store, id)).toBeNull()
  })

  it('jo për një stërvitje të kapërcyer ose të hapur', async () => {
    const open = await workout({ finish: false })
    expect(await sessionStretch(store, open)).toBeNull()
    await finishWorkout(store, open)
    await skipWorkout(store)
    const skipped = (await store.all('workout_sessions')).find((row) => row.status === 'skipped')!
    expect(await sessionStretch(store, skipped.id)).toBeNull()
  })
})

it('dy telefona pa rrjet: ditët e ndryshme mbeten të dyja, dhe një rikujtues i fikur në tjetrin nuk humbet', async () => {
  const remote = createFakeRemote()
  let now = Date.parse('2026-09-07T08:00:00.000Z')
  const phone = () => {
    const db = createDatabase(`stretching-phone-${crypto.randomUUID()}`)
    const options = { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(now) }
    return { store: createLocalStore(db, options), sync: createSync({ db, remote, ...options }) }
  }
  const [a, b] = [phone(), phone()]
  await a.store.put('user_settings', { reminders: { meals: true } })
  await saveStretch(a.store, '2026-09-05', 60)
  await a.sync.run()
  await b.sync.run()
  remote.offline = true
  now += 60_000
  await saveStretch(a.store, '2026-09-06', 120)
  now += 60_000
  await saveStretch(b.store, '2026-09-07', 180)
  await setReminderToggle(b.store, 'meals', false)
  remote.offline = false
  for (const device of [a, b, a]) expect(await device.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
  for (const device of [a, b]) {
    expect((await settingsRow(device.store))!.reminders).toMatchObject({ 'stretch:2026-09-05': 60, 'stretch:2026-09-06': 120, 'stretch:2026-09-07': 180, meals: false })
  }
})
