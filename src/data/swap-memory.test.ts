import 'fake-indexeddb/auto'
import { createDatabase, type LocalDatabase } from './db'
import { hiddenExercises, setExerciseHidden } from './hidden-exercises'
import { createFromTemplate, updateSlot } from './program-editor'
import { completeOnboarding } from './profile'
import { createLocalStore, type LocalStore } from './store'
import { keepQuestion, lastSwap, pastSwaps, rememberKeep } from './swap-memory'
import { exerciseFromLibrary, finishWorkout, replaceExerciseForBlock, saveSet, skipWorkout, startWorkout, swapExerciseToday, trainingSnapshot } from './training'
import { loadLibrary } from '@/program/library'
import type { SessionPlan } from '@/program/types'
import { workoutKey } from './lighter-day'

// Ndërrimi që mbahet mend (V243): ndërrimet e së shkuarës nga setet, pyetja "Mbaje për gjithë fazën?" një herë
// për slot, dhe "Mos e propozo" te `user_settings.reminders`.

let db: LocalDatabase
let store: LocalStore
let clock = 0

beforeEach(async () => {
  db = createDatabase(`swap-memory-${crypto.randomUUID()}`)
  // E hënë 07.12.2026, 18:00; ora ecën një sekondë me çdo lexim.
  clock = new Date(2026, 11, 7, 18, 0).getTime()
  store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((clock += 1000)) })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => store.now())
})
afterEach(async () => void (await db.delete()))

const libraryExercise = async (id: string) => exerciseFromLibrary(store, (await loadLibrary()).find((entry) => entry.id === id)!)

/** Një seancë e programit me slotin e parë të bërë me `exerciseId` si "Vetëm sot" (pa të, me ushtrimin e programit). */
async function session(exerciseId?: string, weightKg = 30) {
  const sessionId = await startWorkout(store)
  const snapshot = (await trainingSnapshot(store))!
  const slot = snapshot.plan.slots[0]
  if (exerciseId) await swapExerciseToday(store, { sessionId, workout: workoutKey(snapshot.pointer), slotId: slot.slotId, exerciseId })
  await saveSet(store, { sessionId, slot: { ...slot, exerciseId: exerciseId ?? slot.exerciseId }, setNumber: 1, weightKg, reps: 8 })
  return { sessionId, slot, workout: workoutKey(snapshot.pointer) }
}

/** Kalon te e njëjta ditë e programit (katër stërvitje në javë). */
async function toSameDay() {
  for (let day = 0; day < 3; day++) await skipWorkout(store)
}

describe('ndërrimet e së shkuarës', () => {
  it('lexohen nga setet e ruajtura, me peshën më të madhe, pa ushtrimin e programit', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const first = await session(dumbbell, 30)
    await saveSet(store, { sessionId: first.sessionId, slot: { ...first.slot, exerciseId: dumbbell }, setNumber: 2, weightKg: 32, reps: 6 })
    await finishWorkout(store, first.sessionId)
    await toSameDay()
    const second = await session()
    await finishWorkout(store, second.sessionId)

    expect(await pastSwaps(store, first.slot.slotId)).toEqual([{ exerciseId: dumbbell, sessionId: first.sessionId, weightKg: 32, at: expect.any(String) }])
    const last = await lastSwap(store, { slotId: first.slot.slotId, skip: [], hidden: new Set() })
    expect(last).toMatchObject({ exercise: { exerciseId: dumbbell, name: 'Dumbbell Bench Press' }, weightKg: 32 })
    expect(await lastSwap(store, { slotId: first.slot.slotId, skip: [dumbbell], hidden: new Set() })).toBeNull()
    expect(await lastSwap(store, { slotId: first.slot.slotId, skip: [], hidden: new Set(['Dumbbell_Bench_Press']) })).toBeNull()
  })

  it('setet e bëra para "Për gjithë fazën" nuk quhen ndërrim', async () => {
    const done = await session()
    await finishWorkout(store, done.sessionId)
    await toSameDay()
    const snapshot = (await trainingSnapshot(store))!
    await replaceExerciseForBlock(store, { plan: snapshot.plan, slotId: done.slot.slotId, exerciseId: await libraryExercise('Dumbbell_Bench_Press') })
    expect(await pastSwaps(store, done.slot.slotId)).toEqual([])
  })

  it('një ndryshim i programit për të gjitha fazat nuk e bën ushtrimin e vjetër ndërrim', async () => {
    const done = await session()
    await finishWorkout(store, done.sessionId)
    await updateSlot(store, done.slot.slotId, { exerciseId: await libraryExercise('Dumbbell_Bench_Press') })
    expect(await pastSwaps(store, done.slot.slotId)).toEqual([])
  })

  it('as një ndryshim i dytë i të njëjtës fazë', async () => {
    const { slotId } = (await trainingSnapshot(store))!.plan.slots[0]
    const change = async (plan: SessionPlan, id: string) => replaceExerciseForBlock(store, { plan, slotId, exerciseId: await libraryExercise(id) })
    await change((await trainingSnapshot(store))!.plan, 'Dumbbell_Bench_Press')
    const { plan } = (await trainingSnapshot(store))!
    const done = await session()
    await finishWorkout(store, done.sessionId)
    await change(plan, 'Incline_Dumbbell_Press')
    expect(await pastSwaps(store, slotId)).toEqual([])
  })

  // "Përshtate për sot" e shkruan ndërrimin vetëm në telefon; setet e saj sinkronizohen, shënimi i saj jo.
  it('setet e një ushtrimi tjetër pa "Vetëm sot" (përshtatja e një telefoni tjetër) nuk numërohen', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const sessionId = await startWorkout(store)
    const slot = (await trainingSnapshot(store))!.plan.slots[0]
    await saveSet(store, { sessionId, slot: { ...slot, exerciseId: dumbbell }, setNumber: 1, weightKg: 30, reps: 8 })
    await finishWorkout(store, sessionId)
    expect(await pastSwaps(store, slot.slotId)).toEqual([])
  })
})

describe('"Mbaje për gjithë fazën?"', () => {
  it('pyet te ndërrimi i dytë i njëjtë, një herë për slot dhe zëvendësues', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const first = await session(dumbbell)
    const key = (sessionId: string, workout: string) => ({ sessionId, workout, slotId: first.slot.slotId, exerciseId: dumbbell })
    expect(await keepQuestion(store, key(first.sessionId, first.workout))).toBe(false)
    await finishWorkout(store, first.sessionId)
    await toSameDay()

    const second = await session(dumbbell)
    expect(await keepQuestion(store, key(second.sessionId, second.workout))).toBe(true)
    // Një ushtrim tjetër nuk është "i njëjti ndërrim".
    expect(await keepQuestion(store, { ...key(second.sessionId, second.workout), exerciseId: 'tjeter' })).toBe(false)
    await rememberKeep(store, first.slot.slotId, dumbbell, second.sessionId)
    expect(await keepQuestion(store, key(second.sessionId, second.workout))).toBe(true)
    await finishWorkout(store, second.sessionId)
    await toSameDay()

    const third = await session(dumbbell)
    expect(await keepQuestion(store, key(third.sessionId, third.workout))).toBe(false)
  })

  it('një "Jo" mbahet mend', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const first = await session(dumbbell)
    await finishWorkout(store, first.sessionId)
    await toSameDay()
    const second = await session(dumbbell)
    await rememberKeep(store, first.slot.slotId, dumbbell, 'no')
    expect(await keepQuestion(store, { sessionId: second.sessionId, workout: second.workout, slotId: first.slot.slotId, exerciseId: dumbbell })).toBe(false)
  })
})

describe('pyetja për një zëvendësues tjetër', () => {
  it('një "Jo" për njërin nuk e harxhon pyetjen e slotit për tjetrin', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const incline = await libraryExercise('Incline_Dumbbell_Press')
    const first = await session(incline)
    await finishWorkout(store, first.sessionId)
    await toSameDay()
    await rememberKeep(store, first.slot.slotId, dumbbell, 'no')
    const second = await session(incline)
    expect(await keepQuestion(store, { sessionId: second.sessionId, workout: second.workout, slotId: first.slot.slotId, exerciseId: incline })).toBe(true)
  })
})

describe('"Mos e propozo"', () => {
  it('ruhet si ID → ditë, pa humbur çelësat e tjerë, dhe kthehet', async () => {
    const row = (await store.all('user_settings'))[0]
    await store.patchKeys('user_settings', row.id, 'reminders', { tjeter: 1 })
    await setExerciseHidden(store, 'Dumbbell_Flyes', true)
    await setExerciseHidden(store, 'Pushups', true)
    expect(await hiddenExercises(store)).toEqual({ Dumbbell_Flyes: '2026-12-07', Pushups: '2026-12-07' })
    await setExerciseHidden(store, 'Dumbbell_Flyes', false)
    expect(Object.keys(await hiddenExercises(store))).toEqual(['Pushups'])
    expect((await store.all('user_settings'))[0].reminders).toMatchObject({ tjeter: 1 })
  })

  it('programi i ri nga një shabllon s’e ka ushtrimin e hequr', async () => {
    const names = { program: { full_body_3: 'Full body' }, block: {}, day: {} } as never
    await setExerciseHidden(store, 'Barbell_Squat', true)
    const programId = await createFromTemplate(store, 'full_body_3', names)
    const slots = await store.where('program_slots', 'program_id', programId)
    const used = await Promise.all(slots.map(async (slot) => (await store.get('exercises', String(slot.exercise_id)))!.library_id))
    expect(used).not.toContain('Barbell_Squat')
  })
})

describe('faza pa javë tjetër (V261f)', () => {
  it('te java e fundit e fazës nuk pyetet; te një javë më parë pyetet', async () => {
    const dumbbell = await libraryExercise('Dumbbell_Bench_Press')
    const first = await session(dumbbell)
    await finishWorkout(store, first.sessionId)
    await toSameDay()
    const second = await session(dumbbell)
    const [blockId, , dayId] = second.workout.split('|')
    const weeks = Number((await store.get('program_blocks', blockId))!.weeks)
    const key = (week: number) => ({ sessionId: second.sessionId, workout: `${blockId}|${week}|${dayId}`, slotId: second.slot.slotId, exerciseId: dumbbell })
    expect(await keepQuestion(store, key(weeks - 1))).toBe(true)
    expect(await keepQuestion(store, key(weeks))).toBe(false)
  })
})
