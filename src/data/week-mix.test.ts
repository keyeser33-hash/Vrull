import { loadLibrary, type LibraryExercise } from '@/program/library'
import { lightSets } from '@/program/light-week'
import { lighterWeight } from '@/progress/weekly-goals'
import { applyAdaptation } from './adapt'
import { bodyScrubView } from './body'
import { createDatabase } from './db'
import { addFreeExercise, sessionSnapshot, sessionWeights, startFreeSession } from './free-session'
import { saveGym } from './gym'
import { chooseLightWeek } from './light-week'
import { endPause, pauseNotice, startPause } from './pause'
import { completeOnboarding } from './profile'
import { createLocalStore, type LocalStore } from './store'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from './training'
import { weekGoalsView } from './weekly-goals'
import { setLighterFirstSession, welcomeBack } from './welcome-back'
import { workoutWeights } from './week-weights'

// Java e lehtë, pauza dhe stërvitja e lirë bashkë (V261). Shortcut to Size, stërvitje të hënën, të martën, të enjten dhe
// të premten në 18:00; Java 0 nis të hënën 2 nëntor 2026.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '18:00') => new Date(`${date}T${time}:00`)

let clock: Date
let store: LocalStore
let library: LibraryExercise[]

beforeAll(async () => {
  library = await loadLibrary()
})
beforeEach(async () => {
  clock = at('2026-11-01', '09:00')
  store = createLocalStore(createDatabase(`week-mix-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

const pass = (minutes = 1) => (clock = new Date(clock.getTime() + minutes * 60_000))

async function train(date: string, kg = 50) {
  clock = at(date)
  const sessionId = await startWorkout(store)
  const { plan } = (await trainingSnapshot(store))!
  for (const slot of plan.slots.slice(0, 2)) await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: kg, reps: slot.target.kind === 'reps' ? slot.target.min : 10 })
  pass(45)
  await finishWorkout(store, sessionId)
  return { sessionId, plan }
}

/** Java 0 dhe java 1 e Fazës 1; e diela 15 nëntor. */
async function beforeWeekTwo() {
  for (const date of ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13']) await train(date)
  clock = at('2026-11-15', '10:00')
}

async function placeNow() {
  const { programId, pointer } = (await trainingSnapshot(store))!
  return { programId, run: pointer.run, blockId: pointer.blockId, week: pointer.week }
}

/** Stërvitje e lirë me nga një set për ushtrim, e mbyllur. */
async function freeWorkout(sets: Record<string, number>) {
  const sessionId = await startFreeSession(store, Object.keys(sets).map((exerciseId) => ({ exerciseId, sets: 1 })))
  const { plan } = (await sessionSnapshot(store))!
  for (const slot of plan.slots) {
    pass()
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: sets[slot.exerciseId], reps: 10 })
  }
  pass()
  await finishWorkout(store, sessionId)
}

/** Id-të e ushtrimeve të bibliotekës, pa lënë stërvitje pas. */
async function exerciseIds(...names: string[]) {
  const sessionId = await startFreeSession(store)
  const ids: string[] = []
  for (const name of names) ids.push(await addFreeExercise(store, sessionId, library.find((entry) => entry.name === name)!))
  await store.remove('workout_sessions', sessionId)
  return ids
}

async function freeProposal(exerciseId: string) {
  await startFreeSession(store, [{ exerciseId, sets: 3 }])
  const snapshot = (await sessionSnapshot(store))!
  return (await sessionWeights(store, snapshot)).get(snapshot.plan.slots[0].slotId)!
}

describe('java e lehtë me "Përshtate për sot" (V261a)', () => {
  it.each([
    ['në shtëpi', { minutes: null, place: 'home', avoid: [] }],
    ['pa pajisje', { minutes: null, place: 'none', avoid: [] }],
    ['me një vend që dhemb', { minutes: null, place: 'plan', avoid: ['shoulder'] }],
  ] as const)('%s: çdo zëvendësues mban RIR 3, pa dështim, me 90%% të peshës dhe setet e prera një herë', async (_, options) => {
    await beforeWeekTwo()
    await startWorkout(store)
    const planned = (await trainingSnapshot(store))!.plan
    expect(await applyAdaptation(store, library, { ...options, avoid: [...options.avoid] })).toBe(true)
    const adapted = (await trainingSnapshot(store))!.plan
    const swapped = adapted.slots.filter((slot) => slot.exerciseId !== planned.slots.find((entry) => entry.slotId === slot.slotId)!.exerciseId)
    expect(swapped.length).toBeGreaterThan(0)
    // Një peshë e njohur për çdo zëvendësues, që krahasimi me 90% të ketë numër.
    for (const slot of swapped) await store.put('set_logs', { session_id: (await oldSession()), exercise_id: slot.exerciseId, slot_id: null, position: 0, set_number: 1, weight_kg: 20, reps: 12, is_warmup: false, logged_at: at('2026-11-13').toISOString() })
    const full = await workoutWeights(store, (await trainingSnapshot(store))!.plan)

    await chooseLightWeek(store, await placeNow())
    const light = (await trainingSnapshot(store))!.plan
    const weights = await workoutWeights(store, light)
    for (const { slotId, sets } of swapped) {
      const slot = light.slots.find((entry) => entry.slotId === slotId)!
      if (slot.target.kind === 'timed') continue
      expect(slot.target).toMatchObject({ rir: { min: 3, max: 3 } })
      expect(slot.target.kind === 'reps' && slot.target.beyond).toBeFalsy()
      expect(slot.sets).toBe(lightSets(sets))
      const before = full.get(slotId)?.weightKg
      if (before == null) continue
      expect(weights.get(slotId)!.weightKg).toBe(lighterWeight(before, 2))
      expect(weights.get(slotId)!.sets).toBe(lightSets(sets))
    }
    expect(swapped.some((slot) => full.get(slot.slotId)?.weightKg != null) || options.place === 'none').toBe(true)
  })
})

let old: string | null = null
beforeEach(() => void (old = null))
async function oldSession() {
  old ??= (await store.put('workout_sessions', { program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed', date: '2026-11-13', started_at: at('2026-11-13').toISOString(), ended_at: at('2026-11-13', '19:00').toISOString() })).id
  return old
}

describe('pesha e stërvitjes së lirë (V261b)', () => {
  it('është gjithmonë një peshë që palestra ngarkon', async () => {
    const [shrug, squat] = await exerciseIds('Dumbbell Shrug', 'Front Barbell Squat')
    await freeWorkout({ [shrug]: 38, [squat]: 57.5 })
    await saveGym(store, { plates: [25, 20, 15, 10, 5, 2.5], maxDumbbellKg: 20 })
    clock = at('2026-11-03')
    expect(await freeProposal(shrug)).toMatchObject({ weightKg: 20, previousKg: 38, proposal: { weightKg: 20, basis: { kind: 'gym_max' } } })
    expect(await freeProposal(squat)).toMatchObject({ weightKg: 55, previousKg: 57.5, proposal: { weightKg: 55, basis: { kind: 'gym_step' } } })
  })

  it('nuk nis nga peshat e javës së lehtë', async () => {
    await beforeWeekTwo()
    await chooseLightWeek(store, await placeNow())
    const { plan } = await train('2026-11-16', 45)
    clock = at('2026-11-17', '10:00')
    expect((await freeProposal(plan.slots[0].exerciseId)).weightKg).toBe(50)
  })

  it('nuk nis nga seanca e parë më e lehtë pas pushimit', async () => {
    await beforeWeekTwo()
    const { plan } = await train('2026-11-26', 45)
    clock = at('2026-11-27', '10:00')
    expect((await freeProposal(plan.slots[0].exerciseId)).weightKg).toBe(50)
  })

  it('pas pushimit, me "Seanca e parë më e lehtë" të fikur, pesha e ulur me dorë vlen', async () => {
    await beforeWeekTwo()
    clock = at('2026-11-26', '10:00')
    await setLighterFirstSession(store, false)
    const { plan } = await train('2026-11-26', 45)
    clock = at('2026-11-27', '10:00')
    expect((await freeProposal(plan.slots[0].exerciseId)).weightKg).toBe(45)
  })

  it('pas pushimit, një peshë që nuk u ul mbetet "hera e fundit"', async () => {
    await beforeWeekTwo()
    const { plan } = await train('2026-11-26', 52)
    clock = at('2026-11-27', '10:00')
    expect((await freeProposal(plan.slots[0].exerciseId)).weightKg).toBe(52)
  })

  it('kur vetëm seanca e lehtë ekziston, merret ajo', async () => {
    await beforeWeekTwo()
    await chooseLightWeek(store, await placeNow())
    const sessionId = await startWorkout(store)
    const [press] = await exerciseIds('Arnold Dumbbell Press')
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: { ...slot, exerciseId: press }, setNumber: 1, weightKg: 14, reps: 10 })
    await finishWorkout(store, sessionId)
    expect((await freeProposal(press)).weightKg).toBe(14)
  })
})

describe('kthimi pas pauzës (V261c)', () => {
  it('një stërvitje e lirë brenda pauzës nuk e heq kthimin më të lehtë', async () => {
    await train('2026-11-10')
    clock = at('2026-11-12', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: null })
    const [curl] = await exerciseIds('Dumbbell Bicep Curl')
    clock = at('2026-11-17')
    await freeWorkout({ [curl]: 10 })
    clock = at('2026-11-23', '10:00')
    await endPause(store)
    expect(await welcomeBack(store)).toMatchObject({ days: 13, lighter: true, programmeOnly: true })
  })

  it('as ajo e ditës së kthimit, para "Kthehu tani"', async () => {
    await train('2026-11-10')
    clock = at('2026-11-12', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: null })
    const [curl] = await exerciseIds('Dumbbell Bicep Curl')
    clock = at('2026-11-23', '09:00')
    await freeWorkout({ [curl]: 10 })
    await endPause(store)
    expect(await welcomeBack(store)).toMatchObject({ days: 13, lighter: true })
  })

  it('pasi bëhet një stërvitje e programit, e lira numërohet përsëri', async () => {
    await train('2026-11-02')
    clock = at('2026-11-03', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: '2026-11-05' })
    await train('2026-11-05')
    const [curl] = await exerciseIds('Dumbbell Bicep Curl')
    clock = at('2026-11-12')
    await freeWorkout({ [curl]: 10 })
    clock = at('2026-11-14', '10:00')
    expect(await welcomeBack(store)).toBeNull()
  })

  it('jashtë pauzës stërvitja e lirë numërohet si çdo seancë', async () => {
    await train('2026-11-02')
    const [curl] = await exerciseIds('Dumbbell Bicep Curl')
    clock = at('2026-11-12')
    await freeWorkout({ [curl]: 10 })
    clock = at('2026-11-20', '10:00')
    const back = await welcomeBack(store)
    expect(back).toMatchObject({ days: 8 })
    expect(back!.programmeOnly).toBeUndefined()
  })
})

describe('shënimi "Pauza u mbyll" (V261e)', () => {
  it('hiqet kur nis një pauzë e re', async () => {
    clock = at('2026-11-02', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: null })
    await train('2026-11-09')
    clock = at('2026-11-10', '10:00')
    expect(await pauseNotice(store)).not.toBeNull()
    await startPause(store, { reason: 'illness', returnsOn: null })
    expect(await pauseNotice(store)).toBeNull()
  })
})

describe('"Gati për nesër" gjatë pauzës (V261g)', () => {
  it('ndalesa e fundit është dita kur programi vazhdon, pa qindra ndalesa', async () => {
    await train('2026-11-02')
    clock = at('2026-11-03', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: '2026-12-01' })
    const { ready } = await bodyScrubView(store, clock)
    expect(ready.stops.at(-1)!.at).toEqual(at('2026-12-01'))
    expect(ready.stops.length).toBeLessThanOrEqual(14)
  })

  it('pa datë kthimi mbeten 72 orë', async () => {
    await train('2026-11-02')
    clock = at('2026-11-03', '10:00')
    await startPause(store, { reason: 'travel', returnsOn: null })
    const { ready } = await bodyScrubView(store, clock)
    expect(ready.stops.at(-1)!.at).toEqual(at('2026-11-06', '10:00'))
  })
})

describe('java e quan të lirën "e lirë" (V261e)', () => {
  it('shënon ditën që u bë vetëm me stërvitje të lirë', async () => {
    await train('2026-11-02')
    const [curl] = await exerciseIds('Dumbbell Bicep Curl')
    clock = at('2026-11-04')
    await freeWorkout({ [curl]: 10 })
    const { training } = await weekGoalsView(store)
    expect(training.days.map((day) => day.free ?? false)).toEqual([false, false, true, false, false, false, false])
  })
})
