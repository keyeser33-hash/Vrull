import { i18nFor } from '@/i18n'
import { applyNotificationAction, notificationState, notificationSteps } from '@/lib/session-notification'
import { freeSlotId } from '@/program/free-workout'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { lastWeight } from '@/program/loads'
import { restAfterSet, sessionProgress } from '@/program/session-progress'
import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { widgetSnapshot } from '@/widget/widget-data'
import { createDatabase } from './db'
import { addTodayExercise, changeSets, removeTodayExercise } from './extra-work'
import { sessionSnapshot, sessionWeights } from './free-session'
import { pastSession } from './history'
import { completeOnboarding } from './profile'
import { startTemplate } from './program-start'
import { workoutKey } from './lighter-day'
import { dropToday } from './session-order'
import { swapToday } from './session-swap'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { todayView } from './today'
import { finishWorkout, saveSet, sessionForNext, sessionSummary, skipWorkout, startWorkout, trainingHistory, trainingSnapshot } from './training'
import { workoutWeights } from './week-weights'
import { saveWorkoutAfter, workoutAfter } from './workout-after'

// "Shto ushtrim" dhe "Edhe një set" te një stërvitje e programit (V241) mbi bazën. Shortcut to Size, nëntor 2026.

const USER = '11111111-1111-4111-8111-111111111111'
let clock = new Date(2026, 10, 2, 18, 0)
const pass = (minutes = 2) => (clock = new Date(clock.getTime() + minutes * 60_000))

function phone(remote: FakeRemote = createFakeRemote()) {
  const db = createDatabase(`extra-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => clock })
  return { store, sync: createSync({ db, remote, userId: () => USER, now: () => clock }) }
}

let library: LibraryExercise[]
const pick = (name: string) => library.find((exercise) => exercise.name === name)!
beforeAll(async () => {
  library = await loadLibrary()
})

let store: LocalStore
beforeEach(async () => {
  clock = new Date(2026, 10, 2, 18, 0)
  ;({ store } = phone())
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

const snap = async (from = store) => (await trainingSnapshot(from))!
const keyOf = async (from = store) => {
  const { session, pointer } = await snap(from)
  return { sessionId: session!.id, workout: workoutKey(pointer) }
}

/** Ruan setin tjetër të një vendi, si ekrani i seancës. */
async function log(slotId: string, values: { weightKg?: number; reps?: number } = {}, from = store) {
  const { plan, session } = await snap(from)
  const slot = plan.slots.find((entry) => entry.slotId === slotId)!
  const done = session!.sets.filter((set) => set.slotId === slotId).length
  pass()
  return saveSet(from, { sessionId: session!.id, slot, setNumber: done + 1, weightKg: 60, reps: 10, ...values })
}

/** I bën të gjitha setet e një vendi. */
async function finishSlot(slotId: string) {
  const { plan, session } = await snap()
  const slot = plan.slots.find((entry) => entry.slotId === slotId)!
  for (let done = session!.sets.filter((set) => set.slotId === slotId).length; done < slot.sets; done++) await log(slotId)
  return slot
}

/** "Edhe një set" te një vend, si seanca. */
async function another(slotId: string, change: 1 | -1 = 1) {
  const { plan, session } = await snap()
  const slot = plan.slots.find((entry) => entry.slotId === slotId)!
  await changeSets(store, await keyOf(), slot, session!.sets.filter((set) => set.slotId === slotId).length, change)
}

describe('"Shto ushtrim" te stërvitja e sotme', () => {
  it('vjen në fund me 3 sete dhe peshën e herës së fundit; programi nuk ndryshon', async () => {
    await startWorkout(store)
    const before = await snap()
    const slotId = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    const { plan } = await snap()
    expect(plan.slots).toHaveLength(before.plan.slots.length + 1)
    expect(plan.slots.at(-1)).toMatchObject({ slotId, sets: 3, technique: { type: 'none' } })
    expect((await sessionWeights(store, await snap())).get(slotId)).toMatchObject({ weightKg: null, proposal: { basis: { kind: 'choose' } } })
    // Setet e tij: pa slot te baza, me vendin e vet te seanca.
    await log(slotId, { weightKg: 14 })
    const { session } = await snap()
    expect(session!.sets).toMatchObject([{ slotId, setNumber: 1, weightKg: 14 }])
    expect(await store.where('set_logs', 'session_id', session!.id)).toMatchObject([{ slot_id: null, set_number: 1 }])
    await finishWorkout(store, session!.id)
    // Herën tjetër, te një stërvitje tjetër, me peshën e fundit; plani i asaj dite është i programit.
    pass(60 * 24)
    await startWorkout(store)
    expect((await snap()).plan.slots.some((slot) => slot.slotId.startsWith('free-'))).toBe(false)
    const again = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    expect((await sessionWeights(store, await snap())).get(again)?.weightKg).toBe(14)
  })

  it('një ushtrim që dita e ka hapet, dhe ai i "Jo sot" kthehet', async () => {
    await startWorkout(store)
    const { plan, exercises } = await snap()
    const [first] = plan.slots
    const same = library.find((exercise) => exercise.id === exercises[first.exerciseId].libraryId)!
    expect(await addTodayExercise(store, await keyOf(), same)).toBe(first.slotId)
    await dropToday(store, { ...(await keyOf()), slotId: first.slotId })
    expect((await snap()).plan.slots).toHaveLength(plan.slots.length - 1)
    expect(await addTodayExercise(store, await keyOf(), same)).toBe(first.slotId)
    expect((await snap()).plan.slots.map((slot) => slot.slotId).sort()).toEqual(plan.slots.map((slot) => slot.slotId).sort())
  })

  it('hiqet me setet e tij', async () => {
    await startWorkout(store)
    const slotId = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await log(slotId)
    const slot = (await snap()).plan.slots.at(-1)!
    await removeTodayExercise(store, await keyOf(), slot.exerciseId)
    const { plan, session } = await snap()
    expect(plan.slots.some((entry) => entry.slotId === slotId)).toBe(false)
    expect(session!.sets).toEqual([])
  })
})

describe('"Edhe një set"', () => {
  it('shton një rresht pas setit të fundit; teknika mbetet te seti i planit', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    const { plan, session } = await snap()
    expect(plan.slots[0]).toMatchObject({ sets: first.sets + 1, planSets: first.sets })
    expect(sessionProgress(plan, session!.sets).current).toBe(0)
    await log(first.slotId, { weightKg: 40, reps: 20 })
    const rows = (await store.where('set_logs', 'session_id', session!.id)).sort((a, b) => Number(a.set_number) - Number(b.set_number))
    expect(rows.map((row) => row.slot_id)).toEqual([...Array<string>(first.sets).fill(first.slotId), null])
    expect((await snap()).session!.sets.at(-1)).toMatchObject({ slotId: first.slotId, setNumber: first.sets + 1 })
    // Një prekje e dytë me të njëjtin numër nuk e dyfishon.
    await saveSet(store, { sessionId: session!.id, slot: (await snap()).plan.slots[0], setNumber: first.sets + 1, weightKg: 40, reps: 20 })
    expect(await store.where('set_logs', 'session_id', session!.id)).toHaveLength(first.sets + 1)
  })

  it('një rresht bosh hiqet, një set i bërë jo', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    await another(first.slotId, -1)
    expect((await snap()).plan.slots[0]).not.toHaveProperty('planSets')
    await another(first.slotId)
    await log(first.slotId)
    await another(first.slotId, -1)
    expect((await snap()).plan.slots[0].sets).toBe(first.sets + 1)
  })

  it('nuk hyn te setet e planit: as te progresi, as te Sot, as te widget-i', async () => {
    await startWorkout(store)
    const { plan } = await snap()
    const total = plan.slots.reduce((sum, slot) => sum + slot.sets, 0)
    const [first] = plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    await log(first.slotId)
    const curl = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await log(curl)
    const now = await snap()
    expect(sessionProgress(now.plan, now.session!.sets)).toMatchObject({ doneSets: first.sets, totalSets: total, extraSets: 2 })
    expect((await todayView(store)).workout).toMatchObject({ sets: total, loggedSets: first.sets + 2, extraSets: 2 })
    expect(await widgetSnapshot(store, i18nFor('sq'))).toMatchObject({ frames: expect.arrayContaining([expect.objectContaining({ title: expect.stringContaining(`${first.sets} nga ${total} sete`) })]) })
  })

  it('hyn te volumi dhe rekordet, por propozimi i peshës lexon vetëm setet e planit', async () => {
    const sessionId = await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    await log(first.slotId, { weightKg: 90, reps: 3 })
    pass()
    await finishWorkout(store, sessionId)
    const { sets } = await trainingHistory(store)
    expect(sets.filter((set) => set.extra)).toMatchObject([{ weightKg: 90, slotId: null }])
    expect(lastWeight(sets, first.exerciseId)).toBe(60)
    const summary = (await sessionSummary(store, sessionId))!
    expect(summary.workSets).toBe(first.sets + 1)
    const past = (await pastSession(store, sessionId))!
    expect(past.exercises[0].sets.map((set) => set.setNumber)).toEqual(Array.from({ length: first.sets + 1 }, (_, index) => index + 1))
    expect(past.exercises[0].target).toEqual(first.target)
    expect(past.exercises[0].bestE1rmKg).toBeGreaterThan(90)
  })

  it('hyn te volumi i mbylljes, por i njëjti plan nuk del si rënie herën tjetër', async () => {
    // Një program me të njëjtin plan çdo javë.
    await startTemplate(store, 'upper_lower_4', { program: { upper_lower_4: 'Sipër dhe poshtë' } as never, block: {}, day: {} })
    const week = async (extra: boolean) => {
      pass(60 * 24 * 7)
      const sessionId = await startWorkout(store)
      for (const slot of (await snap()).plan.slots) await finishSlot(slot.slotId)
      if (extra) await finishSlot(await addTodayExercise(store, await keyOf(), pick('Hammer Curls')))
      pass()
      await finishWorkout(store, sessionId)
      for (let day = 0; day < 3; day++) await skipWorkout(store)
      return (await sessionSummary(store, sessionId))!.load!
    }
    const more = await week(true)
    const next = await week(false)
    expect(more.volumeKg - next.volumeKg).toBe(3 * 600)
    expect(next).toMatchObject({ deltaKg: 0, planOnly: true, lastTime: true })
    expect(await week(false)).toMatchObject({ deltaKg: 0, planOnly: false })
  })

  it('pushimi pas setit të fundit të fundit të stërvitjes nuk nis, edhe kur ushtrimi i fundit është i shtuar', async () => {
    await startWorkout(store)
    const { plan } = await snap()
    for (const slot of plan.slots) await finishSlot(slot.slotId)
    const curl = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await finishSlot(curl)
    const now = await snap()
    expect(sessionProgress(now.plan, now.session!.sets).current).toBeNull()
    expect(restAfterSet(now.plan, now.session!.sets, now.plan.slots.at(-1)!)).toBe(0)
  })

  it('mbetet te vendi i vet pas "Vetëm sot"', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    await log(first.slotId)
    await another(first.slotId)
    const { pointer, plan } = await snap()
    const other = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    const curl = (await snap()).plan.slots.find((slot) => slot.slotId === other)!.exerciseId
    await removeTodayExercise(store, await keyOf(), curl)
    await swapToday(store, { sessionId: (await keyOf()).sessionId, workout: workoutKey(pointer), slotId: first.slotId, exerciseId: curl })
    const now = await snap()
    expect(now.plan.slots).toHaveLength(plan.slots.length)
    expect(now.plan.slots[0]).toMatchObject({ exerciseId: curl, sets: first.sets + 2 })
    expect(now.session!.sets.every((set) => set.slotId === first.slotId)).toBe(true)
  })
})

describe('puna shtesë vetëm për sot', () => {
  it('një seancë bosh që rinis të nesërmen harron ushtrimin dhe setet e shtuara dje', async () => {
    const sessionId = await startWorkout(store)
    const { plan } = await snap()
    await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await changeSets(store, await keyOf(), plan.slots[0], 0, 1)
    expect((await snap()).plan.slots).toHaveLength(plan.slots.length + 1)
    clock = new Date(2026, 10, 3, 18, 0)
    expect(await startWorkout(store)).toBe(sessionId)
    expect(await store.get('workout_sessions', sessionId)).toMatchObject({ date: '2026-11-03' })
    expect((await snap()).plan.slots).toEqual(plan.slots)
  })

  it('njësoj kur seanca bosh merr një datë tjetër nga kutia ose nga tabela pas faktit', async () => {
    const sessionId = await startWorkout(store)
    const { plan } = await snap()
    await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    expect(await sessionForNext(store, '2026-11-01')).toBe(sessionId)
    expect((await snap()).plan.slots).toEqual(plan.slots)
  })
})

describe('"E bëra, po e shënoj" me sete mbi planin', () => {
  /** Tabela e hapur, me përsëritjet e çdo seti të ruajtur +1, dhe setet e ushtrimit pas ruajtjes. */
  async function rewrite(slotId: string, sessionId: string) {
    const row = (await workoutAfter(store))!.rows.find((entry) => entry.slot.slotId === slotId)!
    await saveWorkoutAfter(store, '2026-11-02', [{ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: 60, reps: (set.reps ?? 0) + 1 })) }])
    return (await store.where('set_logs', 'session_id', sessionId)).filter((set) => set.exercise_id === row.exercise.id).sort((a, b) => Number(a.set_number) - Number(b.set_number))
  }

  it('një set i ruajtur me vendin e planit mbi setet e tij nuk dyfishohet', async () => {
    const sessionId = await startWorkout(store)
    const [first] = (await snap()).plan.slots
    // Kutia e AI-së: të gjitha setet me `slot_id`.
    for (let setNumber = 1; setNumber <= first.sets + 1; setNumber++) await saveSet(store, { sessionId, slot: first, setNumber, weightKg: 60, reps: 10 })
    const rows = await rewrite(first.slotId, sessionId)
    expect(rows.map((row) => [row.set_number, row.reps])).toEqual(Array.from({ length: first.sets + 1 }, (_, index) => [index + 1, 11]))
  })

  it('as një set pa vend që ekrani e tregon me një numër tjetër', async () => {
    const sessionId = await startWorkout(store)
    const curl = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await log(curl)
    await log(curl)
    const { plan, pointer } = await snap()
    const [first] = plan.slots
    await log(first.slotId)
    const exerciseId = plan.slots.at(-1)!.exerciseId
    // I shtuari bëhet ushtrimi i një vendi të planit: setet e tij dalin aty, pas atij të bërë.
    await swapToday(store, { sessionId, workout: workoutKey(pointer), slotId: first.slotId, exerciseId })
    const before = (await snap()).session!.sets.filter((set) => set.slotId === first.slotId)
    expect(before).toHaveLength(3)
    await rewrite(first.slotId, sessionId)
    expect((await store.where('set_logs', 'session_id', sessionId)).length).toBe(Math.max(3, first.sets))
  })
})

describe('telefoni i dytë, njoftimi dhe ora', () => {
  it('telefoni i dytë i sheh setet shtesë te i njëjti ushtrim', async () => {
    const remote = createFakeRemote()
    const one = phone(remote)
    const two = phone(remote)
    store = one.store
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    await log(first.slotId)
    const curl = await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    await log(curl)
    await one.sync.run()
    await two.sync.run()
    const there = await snap(two.store)
    expect(there.plan.slots[0]).toMatchObject({ sets: first.sets + 1, planSets: first.sets })
    expect(there.plan.slots.at(-1)).toMatchObject({ slotId: curl, sets: 1 })
    expect(there.session!.sets.map((set) => set.slotId)).toEqual([...Array<string>(first.sets + 1).fill(first.slotId), curl])
  })

  it('seti shtesë i ruajtur nga njoftimi del pa slot, një herë', async () => {
    await startWorkout(store)
    const [first] = (await snap()).plan.slots
    await finishSlot(first.slotId)
    await another(first.slotId)
    const snapshot = (await sessionSnapshot(store))!
    const [weights, history] = [await sessionWeights(store, snapshot), await trainingHistory(store)]
    const open = { ...snapshot, session: snapshot.session! }
    const result = notificationSteps({ snapshot: open, history, weights, view: { sessionId: open.session.id, selected: first.slotId, dismissedSegment: null } })
    const [step] = result.steps
    expect(step).toMatchObject({ slotId: freeSlotId(first.exerciseId), setNumber: first.sets + 1, sets: first.sets + 1 })
    expect(notificationState(open, result, i18nFor('sq')).steps[0].target).not.toBeNull()
    const action = { ...step, id: 'a', type: 'save' as const, at: pass().getTime(), sessionId: open.session.id, weightKg: 60, reps: 10, restEndsAt: null, restSeconds: null }
    expect(await applyNotificationAction(store, action)).toBe('applied')
    expect(await applyNotificationAction(store, action)).toBe('duplicate')
    const rows = await store.where('set_logs', 'session_id', open.session.id)
    expect(rows.filter((row) => row.slot_id === null)).toHaveLength(1)
    expect((await snap()).session!.sets.at(-1)).toMatchObject({ slotId: first.slotId, setNumber: first.sets + 1 })
  })

  it('pesha e ditës së ardhshme nuk ndryshon nga ushtrimi i shtuar', async () => {
    await startWorkout(store)
    const { plan } = await snap()
    const before = await workoutWeights(store, plan)
    await addTodayExercise(store, await keyOf(), pick('Hammer Curls'))
    expect([...(await workoutWeights(store, (await snap()).plan)).keys()]).toEqual([...before.keys()])
  })
})
