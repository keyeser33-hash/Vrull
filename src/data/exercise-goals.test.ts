import { SAMPLE_PROFILE, type TestClock } from '@/routes/programme-test-setup'
import { createDatabase, type LocalDatabase } from './db'
import { liftOutlook, liftOutlooks, losingFat, reachedGoals, removeExerciseGoal, saveExerciseGoal } from './exercise-goals'
import { completeOnboarding } from './profile'
import { setReminderToggle } from './reminders'
import { createLocalStore, type LocalStore } from './store'
import { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { saveTrainingProfile } from './training-profile'

// Synimet (V186), ritmi (V187) dhe ngecja (V188) mbi bazën: Shortcut to Size, Bench Press një herë në javë.

const clock: TestClock = { date: new Date(2026, 8, 6, 17, 30) }
let db: LocalDatabase
let store: LocalStore
beforeEach(async () => {
  clock.date = new Date(2026, 8, 6, 17, 30)
  db = createDatabase(`goals-${crypto.randomUUID()}`)
  store = createLocalStore(db, { userId: () => 'u', now: () => clock.date })
  await completeOnboarding(store, SAMPLE_PROFILE, () => clock.date)
})

/** Stërvitja 1 e javës së radhës me një set Bench Press; tri të tjerat kapërcehen dhe ora shkon një javë para. */
async function benchWeek(weightKg: number, reps: number, { finish = true, rir = null as number | null } = {}) {
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg, reps, rir })
  if (!finish) return { sessionId, exerciseId: slot.exerciseId }
  await finishWorkout(store, sessionId)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  clock.date = new Date(clock.date.getTime() + 7 * 86_400_000)
  return { sessionId, exerciseId: slot.exerciseId }
}

const reminders = async () => (await store.all('user_settings'))[0].reminders as Record<string, unknown>
const goalKeys = async () => Object.keys(await reminders()).filter((key) => key.startsWith('goal:'))

describe('synimi i ruajtur', () => {
  it('një çelës për synim, mes cilësimeve të tjera; ndryshimi i datës e mban ditën e vendosjes, ai i peshës nis nga sot', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    await saveExerciseGoal(store, { exerciseId, kg: 80, reps: 5, by: '2027-03-01' })
    const [key] = await goalKeys()
    expect((await reminders())[key]).toEqual({ kind: 'lift', exerciseId, kg: 80, reps: 5, by: '2027-03-01', createdOn: '2026-09-13' })
    await setReminderToggle(store, 'water', false)
    clock.date = new Date(2026, 8, 20, 9, 0)
    await saveExerciseGoal(store, { exerciseId, kg: 80, reps: 5, by: '2027-04-01' })
    expect((await liftOutlook(store, exerciseId)).goal).toEqual({ exerciseId, kg: 80, reps: 5, by: '2027-04-01', createdOn: '2026-09-13' })
    await saveExerciseGoal(store, { exerciseId, kg: 82.5, reps: 5, by: '2027-04-01' })
    expect((await liftOutlook(store, exerciseId)).goal?.createdOn).toBe('2026-09-20')
    expect(await goalKeys()).toEqual([key])
    expect((await reminders()).water).toBe(false)
    await removeExerciseGoal(store, exerciseId)
    expect(await goalKeys()).toEqual([])
    expect((await reminders()).water).toBe(false)
    expect((await liftOutlook(store, exerciseId)).goal).toBeNull()
  })

  it('një synim i arritur që ruhet sërish nis nga e para; pas mesnate dita e nisjes është ajo e seancës së hapur', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    await saveExerciseGoal(store, { exerciseId, kg: 60, reps: 5, by: '2027-03-01' })
    await benchWeek(60, 14)
    expect((await liftOutlook(store, exerciseId)).status).toMatchObject({ kind: 'reached' })
    await saveExerciseGoal(store, { exerciseId, kg: 60, reps: 5, by: '2027-04-01' })
    expect((await liftOutlook(store, exerciseId)).goal?.createdOn).toBe('2026-09-20')
    expect((await liftOutlook(store, exerciseId)).status?.kind).not.toBe('reached')

    // Seanca e nisur më 20 shtator në mbrëmje mban datën e saj; synimi i vendosur në 00:20 numëron edhe setet e saj.
    clock.date = new Date(2026, 8, 20, 23, 30)
    const sessionId = await startWorkout(store)
    // Një seancë bosh e harruar nuk e ndërron ditën.
    const [real] = await store.where('workout_sessions', 'date', '2026-09-20')
    await store.put('workout_sessions', { ...real, id: '00000000-0000-4000-8000-000000000001', date: '2026-08-01', status: 'in_progress' })
    clock.date = new Date(2026, 8, 21, 0, 20)
    await saveExerciseGoal(store, { exerciseId, kg: 70, reps: 5, by: '2027-04-01' })
    expect((await liftOutlook(store, exerciseId)).goal?.createdOn).toBe('2026-09-20')
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 70, reps: 10, rir: null })
    await finishWorkout(store, sessionId)
    expect((await liftOutlook(store, exerciseId)).status).toMatchObject({ kind: 'reached', on: '2026-09-20' })
  })

  it('dy synime të të njëjtit ushtrim nga dy telefona lexohen si më i riu, dhe ruajtja i bën një', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    const [row] = await store.all('user_settings')
    const goal = (kg: number, createdOn: string) => ({ kind: 'lift', exerciseId, kg, reps: 5, by: '2027-03-01', createdOn })
    await store.patchKeys('user_settings', row.id, 'reminders', { 'goal:a': goal(90, '2026-09-13'), 'goal:b': goal(80, '2026-09-10'), 'goal:c': { kind: 'tjetër' } })
    expect((await liftOutlook(store, exerciseId)).goal?.kg).toBe(90)
    await saveExerciseGoal(store, { exerciseId, kg: 85, reps: 5, by: '2027-03-01' })
    // Një lloj që ky version nuk e njeh mbetet.
    expect((await goalKeys()).sort()).toEqual(['goal:a', 'goal:c'])
  })

  it('një synim për një ushtrim pa sete ka gjendje, pa datë', async () => {
    const id = '11111111-1111-4111-8111-111111111111'
    await saveExerciseGoal(store, { exerciseId: id, kg: 40, reps: 8, by: '2027-03-01' })
    expect(await liftOutlook(store, id)).toMatchObject({ status: { kind: 'unknown' }, rate: null, stall: null, recent: [] })
  })
})

describe('ritmi, ngecja dhe arritja nga seancat', () => {
  // Java 0, pastaj dy faza të njëjta: shkalla e përsëritjeve e lëviz 1RM-në e vlerësuar, forca jo.
  const LADDER: [number, number][] = [[60, 14], [70, 10], [77.5, 7], [85, 4]]

  it('të njëjtat pesha në fazën e dytë: ngecje, dhe asnjë datë për synimin', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    for (const [kg, reps] of [...LADDER, ...LADDER.slice(0, 3)]) await benchWeek(kg, reps)
    await saveExerciseGoal(store, { exerciseId, kg: 100, reps: 5, by: '2027-06-01' })
    const outlook = await liftOutlook(store, exerciseId)
    expect(outlook.stall).toEqual({ since: '2026-10-11', sessions: 3 })
    expect(outlook.rate?.kgPerWeek).toBeCloseTo(0)
    expect(outlook.status).toEqual({ kind: 'flat' })
    // 28 ditët e fundit: katër javë me nga një set.
    expect(outlook.recent.map((set) => [set.kg, set.reps])).toEqual([[60, 14], [70, 10], [77.5, 7]])
  })

  it('pesha më të rënda në fazën e dytë: pa ngecje dhe me datë', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    for (const [kg, reps] of [...LADDER, ...LADDER.slice(0, 3).map(([kg, reps]): [number, number] => [kg * 1.05, reps])]) await benchWeek(kg, reps)
    await saveExerciseGoal(store, { exerciseId, kg: 90, reps: 5, by: '2027-06-01' })
    const outlook = await liftOutlook(store, exerciseId)
    expect(outlook.stall).toBeNull()
    expect(outlook.status).toMatchObject({ kind: 'date', late: false })
  })

  it('një set i hapur nuk e arrin synimin; i mbyllur po, me seancën dhe ditën e vet, dhe setet e lehta të përshtatura nuk e ulin ritmin', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    await saveExerciseGoal(store, { exerciseId, kg: 80, reps: 5, by: '2027-03-01' })
    const { sessionId } = await benchWeek(80, 5, { finish: false })
    expect((await liftOutlook(store, exerciseId)).status?.kind).toBe('unknown')
    expect(await reachedGoals(store, { sessionId })).toEqual([])
    await finishWorkout(store, sessionId)
    expect((await liftOutlook(store, exerciseId)).status).toEqual({ kind: 'reached', on: '2026-09-13', sessionId })
    expect(await reachedGoals(store, { sessionId })).toEqual([{ exerciseId, name: 'Bench Press', kg: 80, reps: 5, on: '2026-09-13' }])
    expect(await reachedGoals(store, { sessionId: 'tjetër' })).toEqual([])
    expect(await reachedGoals(store, { since: '2026-09-07', until: '2026-09-13' })).toHaveLength(1)
    expect(await reachedGoals(store, { since: '2026-09-14', until: '2026-09-20' })).toEqual([])
  })

  it('një ditë e përshtatur (V181) nuk hyn te ngecja', async () => {
    const { exerciseId } = await benchWeek(50, 14, { rir: 2 })
    for (const [kg, reps] of LADDER) await benchWeek(kg, reps)
    const light: string[] = []
    for (const [kg, reps] of LADDER.slice(0, 3)) light.push((await benchWeek(kg, reps)).sessionId)
    expect((await liftOutlook(store, exerciseId)).stall).not.toBeNull()
    await store.writeDevice('adapted-sessions', [{ sessionId: light[1], light: [exerciseId] }])
    expect((await liftOutlooks(store)).get(exerciseId)?.stall).toBeNull()
  })
})

describe('losingFat', () => {
  it('objektivat personale e thonë vetë; pa ta, qëllimi i stërvitjes', async () => {
    expect(await losingFat(store)).toBe(false)
    await saveTrainingProfile(store, { level: 'beginner', goal: 'fat_loss', place: 'gym' })
    expect(await losingFat(store)).toBe(true)
    const [row] = await store.all('user_settings')
    await store.put('user_settings', { id: row.id, targets_from: '2026-09-01', goal: 'gain' })
    expect(await losingFat(store)).toBe(false)
  })
})
