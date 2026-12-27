import { filterCatalog } from '@/program/exercise-catalog'
import { manualOneRmKg } from '@/program/one-rm'
import { trackingLock } from '@/program/own-exercise'
import { currentOneRm } from '@/program/loads'
import { sampleWeek, type TestClock } from '@/routes/programme-test-setup'
import { createDatabase } from './db'
import { createExercise, exerciseCatalog, exerciseChoices, exerciseDetail, type NewExercise } from './exercises'
import { manualOneRm, removeManualOneRm, setManualOneRm } from './one-rm'
import { exerciseUse, removedExercises, setExerciseRemoved, updateExercise } from './own-exercises'
import { createLocalStore, type LocalStore } from './store'
import { saveSet, startWorkout, trainingHistory, trainingSnapshot } from './training'

// V254: 1RM-ja me dorë dhe ushtrimet e mia (ndryshimi, heqja, përdorimi).

const clock: TestClock = { date: new Date(2026, 10, 8, 9, 0) }
let store: LocalStore

const INPUT: NewExercise = { name: 'Zercher Sqat', equipment: 'barbell', tracking: 'weight_reps', primaryGroups: ['kuadricepsi'], secondaryGroups: ['vithet'], videoUrl: null }

beforeAll(async () => {
  store = createLocalStore(createDatabase(`own-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock.date })
  await sampleWeek(store, clock)
})

const benchId = async () => (await exerciseCatalog(store)).items.find((item) => item.name === 'Bench Press')!.exerciseId!

describe('1RM-ja me dorë', () => {
  it('nga përsëritjet me formulën e app-it; një përsëritje është vetë pesha', () => {
    expect(manualOneRmKg(100, 1)).toBe(100)
    expect(manualOneRmKg(90, 5)).toBe(105)
    expect(manualOneRmKg(90, 16)).toBeNull()
    expect(manualOneRmKg(0, 1)).toBeNull()
    expect(manualOneRmKg(900, 1)).toBeNull()
  })

  it('një rresht për ushtrim: ruhet, zëvendësohet, hiqet; fiton derisa një set pas saj të japë më shumë', async () => {
    const id = await benchId()
    await setManualOneRm(store, id, 70, '2026-11-08')
    expect(await manualOneRm(store, id)).toEqual({ kg: 70, setAt: clock.date.toISOString() })
    let history = await trainingHistory(store)
    // Setet e vjetra japin 86 kg; vlera me dorë 70 i zë vendin.
    expect(currentOneRm(history.sets, id, clock.date, history.overrides[id])).toBe(70)

    await setManualOneRm(store, id, 120, '2026-10-01')
    expect((await store.where('one_rm_overrides', 'exercise_id', id)).length).toBe(1)
    expect((await manualOneRm(store, id))!.kg).toBe(120)
    history = await trainingHistory(store)
    expect(currentOneRm(history.sets, id, clock.date, history.overrides[id])).toBe(120)

    // Data para seteve, vlera më e ulët se ato: setet e reja fitojnë.
    await setManualOneRm(store, id, 80, '2026-10-01')
    history = await trainingHistory(store)
    expect(currentOneRm(history.sets, id, clock.date, history.overrides[id])).toBeCloseTo(86, 5)

    await expect(setManualOneRm(store, id, 80, '2026-11-09')).rejects.toThrow()
    await removeManualOneRm(store, id)
    expect(await manualOneRm(store, id)).toBeNull()
  })
})

describe('ushtrimet e mia', () => {
  it('mënyra e matjes: e mbyllur me sete; me program vetëm te ose nga koha', () => {
    expect(trackingLock('weight_reps', 'weight_reps', { sets: 3, planned: true })).toBeNull()
    expect(trackingLock('weight_reps', 'bodyweight_reps', { sets: 1, planned: false })).toBe('sets')
    expect(trackingLock('weight_reps', 'bodyweight_reps', { sets: 0, planned: true })).toBeNull()
    expect(trackingLock('weight_reps', 'timed', { sets: 0, planned: true })).toBe('programme')
    expect(trackingLock('timed', 'weight_reps', { sets: 0, planned: false })).toBeNull()
  })

  it('ndryshohet emri, pajisja dhe muskujt; emri i zënë refuzohet; bibliotekës nuk i preket', async () => {
    const id = await createExercise(store, INPUT)
    await updateExercise(store, id, { ...INPUT, name: ' Zercher  Squat ', equipment: 'ez_bar', primaryGroups: ['vithet'], secondaryGroups: [] })
    const detail = (await exerciseDetail(store, id))!
    expect(detail).toMatchObject({ name: 'Zercher Squat', equipment: 'ez_bar', own: true })
    expect(detail.primary).toContain('gluteus_maximus')
    expect(detail.secondary).toEqual([])
    await expect(updateExercise(store, id, { ...INPUT, name: 'Zercher Squats' })).rejects.toThrow('taken')
    await expect(updateExercise(store, await benchId(), INPUT)).rejects.toThrow()
  })

  it('çelësat e saktë të muskujve mbeten kur grupet s’ndryshojnë', async () => {
    const id = await createExercise(store, { ...INPUT, name: 'Hollow Carry' })
    await store.put('exercises', { id, primary_muscles: ['rectus_femoris'], secondary_muscles: [] })
    await updateExercise(store, id, { ...INPUT, name: 'Hollow Carry 2', secondaryGroups: [] })
    expect((await exerciseDetail(store, id))!.primary).toEqual(['rectus_femoris'])
  })

  it('hiqet nga biblioteka dhe zgjedhjet, faqja dhe emri mbeten; kthehet', async () => {
    const id = await createExercise(store, { ...INPUT, name: 'Sled Curl X' })
    await setExerciseRemoved(store, id, true)
    expect(await removedExercises(store)).toEqual({ [id]: '2026-11-08' })
    const { items, taken } = await exerciseCatalog(store)
    expect(filterCatalog(items, {}).some((item) => item.key === id)).toBe(false)
    expect(filterCatalog(items, { query: 'sled curl x' })).toEqual([])
    expect(filterCatalog((await exerciseChoices(store)).map((choice) => choice.item), {}).some((item) => item.key === id)).toBe(false)
    expect(await exerciseDetail(store, id)).toMatchObject({ name: 'Sled Curl X', removed: true })
    expect(taken.has('sled curl x')).toBe(true)
    await setExerciseRemoved(store, id, false)
    expect(filterCatalog((await exerciseCatalog(store)).items, {}).some((item) => item.key === id)).toBe(true)
  })

  it('përdorimi: programet me ditët dhe setet, që e mbyllin mënyrën e matjes', async () => {
    const bench = await benchId()
    const use = await exerciseUse(store, bench)
    expect(use.sets).toBeGreaterThan(0)
    expect(use.programs).toHaveLength(1)
    expect(use.programs[0].days.length).toBeGreaterThan(0)

    const id = await createExercise(store, { ...INPUT, name: 'My Press' })
    const slot = (await store.all('program_slots'))[0]
    await store.put('program_slots', { id: slot.id, exercise_id: id })
    await expect(updateExercise(store, id, { ...INPUT, name: 'My Press', tracking: 'timed' })).rejects.toThrow()
    expect((await exerciseUse(store, id)).programs).toHaveLength(1)

    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 40, reps: 8, rir: null })
    await expect(updateExercise(store, first.exerciseId, { ...INPUT, name: 'My Press', tracking: 'bodyweight_reps' })).rejects.toThrow()
  })
})
