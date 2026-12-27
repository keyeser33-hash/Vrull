import { applyNotificationAction, notificationSteps } from '@/lib/session-notification'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { applyAdaptation } from './adapt'
import { createDatabase } from './db'
import { addTodayExercise, changeSets, removeTodayExercise } from './extra-work'
import { sessionSnapshot, sessionWeights } from './free-session'
import { workoutKey } from './lighter-day'
import { chooseLightWeek } from './light-week'
import { completeOnboarding } from './profile'
import { dropToday } from './session-order'
import { swapToday } from './session-swap'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { ensureShortcutToSize, exerciseFromLibrary, finishWorkout, saveSet, startWorkout, switchProgram, trainingHistory, trainingSnapshot } from './training'
import { afterTracking, saveWorkoutAfter, validAfterSet, workoutAfter } from './workout-after'

// Seanca kur ndryshon në mes (V270): ndërrim dhe shtim i të njëjtit ushtrim, tabela pas faktit, dhe ushtrimi i shtuar te
// një ditë e lehtë. Shortcut to Size, nëntor 2026.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '18:00') => new Date(`${date}T${time}:00`)
let clock = at('2026-11-02')
const pass = (minutes = 2) => (clock = new Date(clock.getTime() + minutes * 60_000))

let library: LibraryExercise[]
const pick = (name: string) => library.find((exercise) => exercise.name === name)!
beforeAll(async () => {
  library = await loadLibrary()
})

function phone(remote: FakeRemote = createFakeRemote(), name = `change-${crypto.randomUUID()}`) {
  const db = createDatabase(name)
  const store = createLocalStore(db, { userId: () => USER, now: () => clock })
  return { name, store, sync: createSync({ db, remote, userId: () => USER, now: () => clock }) }
}
const reopen = (name: string) => createLocalStore(createDatabase(name), { userId: () => USER, now: () => clock })

let store: LocalStore
let dbName: string
beforeEach(async () => {
  clock = at('2026-11-02')
  ;({ store, name: dbName } = phone())
  await onboard(store)
})

const onboard = (target: LocalStore) => completeOnboarding(target, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)

const snap = async (from = store) => (await trainingSnapshot(from))!
const keyOf = async (from = store) => {
  const { session, pointer } = await snap(from)
  return { sessionId: session!.id, workout: workoutKey(pointer) }
}
async function log(slotId: string, values: { weightKg?: number; reps?: number } = {}, from = store) {
  const { plan, session } = await snap(from)
  const slot = plan.slots.find((entry) => entry.slotId === slotId)!
  const done = session!.sets.filter((set) => set.slotId === slotId).length
  pass()
  return saveSet(from, { sessionId: session!.id, slot, setNumber: done + 1, weightKg: 60, reps: 10, ...values })
}
const rowsOf = async (from = store) => (await from.where('set_logs', 'session_id', (await snap(from)).session!.id)).map((row) => `${row.exercise_id}:${row.weight_kg}×${row.reps}`).sort()
const onSlot = async (slotId: string, from = store) => {
  const { session, exercises } = await snap(from)
  return session!.sets.filter((set) => set.slotId === slotId).map((set) => `${exercises[set.exerciseId].name} ${set.weightKg}×${set.reps}`)
}

/** Ndërron ushtrimin e parë "Vetëm sot" pas setit të parë dhe e shton përsëri me "Shto ushtrim". */
async function swapAndAddBack(before: { extra?: boolean } = {}) {
  await startWorkout(store)
  const [first] = (await snap()).plan.slots
  const original = (await snap()).exercises[first.exerciseId]
  await log(first.slotId, { weightKg: 22, reps: 6 })
  if (before.extra) {
    // Setet e planit, pastaj "Edhe një set": ai ruhet pa slot.
    for (let set = 1; set < first.sets; set++) await log(first.slotId, { weightKg: 22, reps: 6 })
    await changeSets(store, await keyOf(), first, first.sets, 1)
    await log(first.slotId, { weightKg: 22, reps: 6 })
  }
  const cable = await exerciseFromLibrary(store, pick('Cable Crossover'))
  await swapToday(store, { ...(await keyOf()), slotId: first.slotId, exerciseId: cable })
  const added = await addTodayExercise(store, await keyOf(), library.find((exercise) => exercise.id === original.libraryId)!)
  return { first, original, added }
}

describe('ushtrimi i ndërruar dhe i shtuar përsëri (V270a)', () => {
  it('setet e tij shkojnë te rreshti i vet, mbeten pas rihapjes, dhe asnjë set nuk mbishkruhet', async () => {
    const { first, original, added } = await swapAndAddBack()
    expect(added).not.toBe(first.slotId)
    await log(added, { weightKg: 20, reps: 12 })
    await log(added, { weightKg: 20, reps: 12 })
    expect(await onSlot(added)).toEqual([`${original.name} 20×12`, `${original.name} 20×12`])
    expect(await onSlot(first.slotId)).toEqual([`${original.name} 22×6`])
    store = reopen(dbName)
    expect(await onSlot(added)).toHaveLength(2)
    await log(added, { weightKg: 18, reps: 10 })
    expect(await rowsOf()).toEqual([`${original.id}:18×10`, `${original.id}:20×12`, `${original.id}:20×12`, `${original.id}:22×6`])
  })

  it('edhe kur para ndërrimit kishte një set shtesë me të njëjtin numër', async () => {
    const { added } = await swapAndAddBack({ extra: true })
    const before = await rowsOf()
    for (let set = 0; set < 3; set++) await log(added, { weightKg: 20, reps: 12 })
    for (let set = 0; set < 2; set++) await log(added, { weightKg: 18, reps: 10 })
    expect((await rowsOf()).length).toBe(before.length + 5)
  })

  it('njësoj kur ndërrimi është i "Përshtate për sot"', async () => {
    await switchProgram(store, (await ensureShortcutToSize(store)).id)
    await startWorkout(store)
    const before = await snap()
    await applyAdaptation(store, library, { minutes: null, place: 'home', avoid: [] })
    const adapted = await snap()
    const [slotId] = Object.keys(adapted.swaps)
    expect(slotId).toBeDefined()
    const original = before.exercises[before.plan.slots.find((slot) => slot.slotId === slotId)!.exerciseId]
    await log(slotId, { weightKg: 10, reps: 12 })
    const added = await addTodayExercise(store, await keyOf(), library.find((exercise) => exercise.id === original.libraryId)!)
    await log(added, { weightKg: 20, reps: 12 })
    await log(added, { weightKg: 20, reps: 12 })
    expect(await onSlot(added)).toHaveLength(2)
    expect(await onSlot(slotId)).toHaveLength(1)
    expect((await rowsOf()).length).toBe(3)
  })

  it('njësoj te telefoni i dytë', async () => {
    const remote = createFakeRemote()
    const one = phone(remote)
    const two = phone(remote)
    store = one.store
    await onboard(store)
    const { first, original, added } = await swapAndAddBack()
    await log(first.slotId, { weightKg: 15, reps: 15 })
    await log(added, { weightKg: 20, reps: 12 })
    await log(added, { weightKg: 20, reps: 12 })
    await one.sync.run()
    await two.sync.run()
    expect(await onSlot(added, two.store)).toEqual([`${original.name} 20×12`, `${original.name} 20×12`])
    expect(await onSlot(first.slotId, two.store)).toEqual([`${original.name} 22×6`, 'Cable Crossover 15×15'])
    await log(added, { weightKg: 18, reps: 10 }, two.store)
    expect((await rowsOf(two.store)).length).toBe(5)
  })

  it('seti i njoftimit te rreshti i shtuar nuk quhet dyfishim i një seti të mëparshëm', async () => {
    const { added } = await swapAndAddBack({ extra: true })
    const before = (await rowsOf()).length
    const snapshot = (await sessionSnapshot(store))!
    const open = { ...snapshot, session: snapshot.session! }
    const [weights, history] = [await sessionWeights(store, snapshot), await trainingHistory(store)]
    const { steps } = notificationSteps({ snapshot: open, history, weights, view: { sessionId: open.session.id, selected: added, dismissedSegment: null } })
    const mine = steps.filter((entry) => entry.slotId === added)
    expect(mine.length).toBeGreaterThan(0)
    for (const [index, step] of mine.entries()) {
      const action = { ...step, id: `a${index}`, type: 'save' as const, at: pass().getTime(), sessionId: open.session.id, weightKg: 20, reps: 10, restEndsAt: null, restSeconds: null }
      expect(await applyNotificationAction(store, action)).toBe('applied')
    }
    expect((await rowsOf()).length).toBe(before + mine.length)
  })
})

describe('numrat e seteve të rreshtit të shtuar (V270a)', () => {
  const stored = async (exerciseId: string, sessionId?: string) =>
    (await store.where('set_logs', 'session_id', sessionId ?? (await snap()).session!.id))
      .filter((row) => row.exercise_id === exerciseId)
      .map((row) => Number(row.set_number))
      .sort((a, b) => a - b)

  it('vazhdojnë ato të ushtrimit te seanca, që videoja ta njohë setin e vet', async () => {
    const { original, added } = await swapAndAddBack()
    await log(added, { weightKg: 20, reps: 12 })
    await log(added, { weightKg: 20, reps: 12 })
    expect(await stored(original.id)).toEqual([1, 2, 3])
    // Një prekje e dytë për të njëjtin set e ndryshon, nuk e dyfishon.
    const { plan, session } = await snap()
    const slot = plan.slots.find((entry) => entry.slotId === added)!
    await saveSet(store, { sessionId: session!.id, slot, setNumber: 2, weightKg: 25, reps: 8 })
    expect(await stored(original.id)).toEqual([1, 2, 3])
    expect(await onSlot(added)).toEqual([`${original.name} 20×12`, `${original.name} 25×8`])
  })

  it('njësoj pas ruajtjes nga "E bëra, po e shënoj"', async () => {
    const { original, added } = await swapAndAddBack()
    await log(added, { weightKg: 20, reps: 12 })
    const sessionId = (await snap()).session!.id
    pass()
    await saveWorkoutAfter(store, '2026-11-02', (await workoutAfter(store))!.rows)
    const numbers = await stored(original.id, sessionId)
    expect(new Set(numbers).size).toBe(numbers.length)
  })

  it('heqja e rreshtit të shtuar e lë setin shtesë të bërë para ndërrimit', async () => {
    const { original, first, added } = await swapAndAddBack({ extra: true })
    await log(added, { weightKg: 20, reps: 12 })
    expect((await store.where('set_logs', 'session_id', (await snap()).session!.id)).filter((row) => !row.slot_id && row.exercise_id === original.id)).toHaveLength(2)
    await removeTodayExercise(store, await keyOf(), original.id)
    expect(await stored(original.id)).toHaveLength(first.sets + 1)
    expect(await onSlot(first.slotId)).toHaveLength(first.sets + 1)
    expect((await snap()).plan.slots.some((entry) => entry.slotId === added)).toBe(false)
  })
})

describe('"E bëra, po e shënoj" pas një ndërrimi në mes të ushtrimit (V270b)', () => {
  it('një rresht për ushtrim të bërë, dhe "të gjitha njësoj" prek vetëm setet e veta', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    const original = (await snap()).exercises[first.exerciseId]
    await log(first.slotId, { weightKg: 22, reps: 6 })
    const cable = await exerciseFromLibrary(store, pick('Cable Crossover'))
    await swapToday(store, { ...(await keyOf()), slotId: first.slotId, exerciseId: cable })
    await log(first.slotId, { weightKg: 15, reps: 15 })
    const rows = (await workoutAfter(store))!.rows.filter((row) => row.slot.slotId === first.slotId)
    expect(rows.map((row) => [row.exercise.name, row.sets.length])).toEqual([[original.name, 1], ['Cable Crossover', first.sets - 1]])
    const changed = rows.map((row, index) => (index === 0 ? row : { ...row, sets: row.sets.map((set) => ({ ...set, weightKg: 30, reps: 10 })) }))
    const sessionId = (await snap()).session!.id
    pass()
    await saveWorkoutAfter(store, '2026-11-02', changed)
    const saved = (await store.where('set_logs', 'session_id', sessionId)).sort((a, b) => Number(a.set_number) - Number(b.set_number))
    expect(saved.map((set) => [set.exercise_id, set.set_number, set.weight_kg, set.reps])).toEqual([
      [original.id, 1, 22, 6],
      ...Array.from({ length: first.sets - 1 }, (_, index) => [cable, index + 2, 30, 10]),
    ])
  })

  it('pas ndërrimit me një ushtrim me kohë, seti i bërë mban përsëritjet', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await log(first.slotId, { weightKg: 22, reps: 6 })
    const plank = await exerciseFromLibrary(store, pick('Plank'))
    await swapToday(store, { ...(await keyOf()), slotId: first.slotId, exerciseId: plank })
    const [earlier] = (await workoutAfter(store))!.rows.filter((row) => row.slot.slotId === first.slotId)
    expect(afterTracking(earlier)).toBe('weight_reps')
    expect(validAfterSet(earlier.sets[0], afterTracking(earlier))).toBe(true)
  })

  it('kur të gjitha setet u bënë para ndërrimit, ushtrimi i ri s\'ka rresht', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    for (let set = 0; set < first.sets; set++) await log(first.slotId)
    const cable = await exerciseFromLibrary(store, pick('Cable Crossover'))
    await swapToday(store, { ...(await keyOf()), slotId: first.slotId, exerciseId: cable })
    const rows = (await workoutAfter(store))!.rows.filter((row) => row.slot.slotId === first.slotId)
    expect(rows.map((row) => row.sets.length)).toEqual([first.sets])
    expect(rows[0].exercise.id).toBe(first.exerciseId)
  })
})

describe('ushtrimi i shtuar ndjek ditën (V270c)', () => {
  /** Shton "Seated Cable Row" sot, me 60 kg herën e kaluar. */
  async function addRow() {
    const added = await addTodayExercise(store, await keyOf(), pick('Seated Cable Rows'))
    const slot = (await snap()).plan.slots.find((entry) => entry.slotId === added)!
    const weight = (await sessionWeights(store, await snap())).get(added)!
    return { slot, weight }
  }
  async function train(date: string) {
    clock = at(date)
    const sessionId = await startWorkout(store)
    const added = await addTodayExercise(store, await keyOf(), pick('Seated Cable Rows'))
    await log(added, { weightKg: 60, reps: 10 })
    const [first] = (await snap()).plan.slots
    await log(first.slotId, { weightKg: 80, reps: 10 })
    pass(45)
    await finishWorkout(store, sessionId)
  }

  it('te java e lehtë: 90% dhe RIR 3', async () => {
    for (const date of ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13']) await train(date)
    clock = at('2026-11-16')
    const { programId, pointer } = await snap()
    await chooseLightWeek(store, { programId, run: pointer.run, blockId: pointer.blockId, week: pointer.week })
    await startWorkout(store)
    const { slot, weight } = await addRow()
    expect(weight).toMatchObject({ weightKg: 50, weekKg: 60 })
    expect(slot.sets).toBe(3)
    expect(slot.target).toMatchObject({ kind: 'reps', rir: { min: 3, max: 3 }, beyond: false })
  })

  it('te kthimi nga pauza: 90%, pa RIR të ri', async () => {
    await train('2026-11-02')
    clock = at('2026-11-20')
    await startWorkout(store)
    const { slot, weight } = await addRow()
    expect(weight).toMatchObject({ weightKg: 50, weekKg: 60 })
    expect(slot.target.kind === 'reps' && slot.target.rir).toBeFalsy()
  })

  it('te një ditë e zakonshme mbetet pesha e herës së fundit', async () => {
    await train('2026-11-02')
    clock = at('2026-11-03')
    await startWorkout(store)
    expect((await addRow()).weight).toMatchObject({ weightKg: 60, weekKg: null })
  })
})

describe('drop set-i i një dite më të lehtë te njoftimi (V270d)', () => {
  it('pesha e javës 1 ulet me të njëjtën pjesë', async () => {
    await startWorkout(store)
    const snapshot = (await sessionSnapshot(store))!
    const [first] = snapshot.plan.slots
    const plan = { ...snapshot.plan, slots: [{ ...first, sets: 1, technique: { type: 'drop_set' as const } }] }
    const open = { ...snapshot, plan, session: { ...snapshot.session!, sets: [] } }
    const past = { id: 'w1', sessionId: 's0', blockName: 'Faza 1', blockWeeks: 4, slotId: null, exerciseId: first.exerciseId, run: plan.run, blockPosition: plan.blockPosition, week: 1, setNumber: 1, weightKg: 67.5, reps: 6, rir: null, isWarmup: false, loggedAt: at('2026-10-26').toISOString() }
    const segment = (weekKg: number | null) =>
      notificationSteps({ snapshot: open, history: { sets: [past], weightSteps: {}, maxDumbbellKg: null }, weights: new Map([[first.slotId, { weightKg: 70, weekKg }]]) }).steps.find((step) => step.segment)?.weightKg
    // Një ditë e zakonshme: pesha e javës 1 (§4), edhe kur është afër.
    expect(segment(null)).toBe(67.5)
    expect(segment(80)).toBe(60)
  })
})

describe('"Shto ushtrim" për një ushtrim të hequr me "Jo sot" (V270e)', () => {
  it('e kthen edhe kur seti i parë u ruajt', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    const original = (await snap()).exercises[first.exerciseId]
    await log(first.slotId)
    await dropToday(store, { ...(await keyOf()), slotId: first.slotId })
    expect(await addTodayExercise(store, await keyOf(), library.find((exercise) => exercise.id === original.libraryId)!)).toBe(first.slotId)
    const { plan, dropped } = await snap()
    expect(dropped).toEqual([])
    expect(plan.slots[0]).toMatchObject({ slotId: first.slotId, sets: first.sets })
  })
})
