import { createFakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { deleteSession, deleteSet, historyOverview, pastSession } from './history'
import { completeOnboarding } from './profile'
import { deleteMeasurement, metricHistory, progressStart, saveMeasurement } from './progress'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { onTrainingSaved, type TrainingSaved } from './training-saved'
import { finishWorkout, restoreSkipped, saveSet, type Segment, startWorkout, trainingHistory, trainingSnapshot, workoutRecord } from './training'

// Fshirja e asaj që u shënua gabim (V222): seti, stërvitja dhe matja, me "Zhbëj".

const USER = '11111111-1111-4111-8111-111111111111'
const profile = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }

function setup() {
  const db = createDatabase(`delete-${crypto.randomUUID()}`)
  let clock = new Date(2026, 9, 24, 9, 0)
  const now = () => clock
  const store = createLocalStore(db, { userId: () => USER, now })
  return { db, store, now, set: (at: Date) => (clock = at) }
}

type Context = ReturnType<typeof setup>

/** Një stërvitje e mbyllur me setet e dhëna sipas emrit të ushtrimit (pa emra: një set te sloti i parë). */
async function workout(context: Context, day: number, sets?: Record<string, { reps: number; segments?: Segment[] }[]>) {
  const { store } = context
  context.set(new Date(2026, 9, day, 17, 15))
  const snapshot = (await trainingSnapshot(store))!
  const sessionId = await startWorkout(store)
  let minute = 0
  for (const [position, slot] of snapshot.plan.slots.entries()) {
    const logged = sets ? (sets[snapshot.exercises[slot.exerciseId].name] ?? []) : position === 0 ? [{ reps: 12 }] : []
    for (const [index, entry] of (logged as { reps: number; segments?: Segment[] }[]).entries()) {
      context.set(new Date(2026, 9, day, 17, 15 + ++minute))
      await saveSet(store, { sessionId, slot, setNumber: index + 1, weightKg: 50, reps: entry.reps, rir: 2, technique: entry.segments ? slot.technique.type : 'none', segments: entry.segments })
    }
  }
  context.set(new Date(2026, 9, day, 18, 15))
  await finishWorkout(store, sessionId)
  return sessionId
}

async function onboarded() {
  const context = setup()
  await completeOnboarding(context.store, profile, context.now)
  return context
}

const pointer = async (store: LocalStore) => {
  const [state] = await store.all('program_state')
  return [state.block_id, state.week, state.day_id, state.completed_at]
}

const place = async (store: LocalStore, sessionId: string) => {
  const row = (await store.get('workout_sessions', sessionId))!
  return { blockId: String(row.block_id), week: Number(row.week), dayId: String(row.day_id) }
}

describe('fshirja e një seti', () => {
  it('numrat ndjekin radhën, segmentet ikin me setin, baza nuk rinumërohet, "Zhbëj" e kthen', async () => {
    const context = await onboarded()
    const { store } = context
    const id = await workout(context, 25, { 'Bench Press': [{ reps: 12 }, { reps: 11, segments: [{ weightKg: 50, reps: 4 }] }, { reps: 10 }] })
    const second = (await pastSession(store, id))!.exercises[0].sets[1]
    expect(second.segments).toHaveLength(1)

    const undo = await deleteSet(store, second.id)
    const after = (await pastSession(store, id))!
    expect(after.workSets).toBe(2)
    expect(after.exercises[0].sets.map((set) => [set.setNumber, set.reps, set.segments.length])).toEqual([
      [1, 12, 0],
      [2, 10, 0],
    ])
    expect((await store.where('set_logs', 'session_id', id)).map((row) => row.set_number).sort()).toEqual([1, 3])

    await undo()
    expect((await pastSession(store, id))!.exercises[0].sets.map((set) => [set.reps, set.segments.length])).toEqual([
      [12, 0],
      [11, 1],
      [10, 0],
    ])
  })

  it('seti i vetëm i ushtrimit e nxjerr ushtrimin nga stërvitja', async () => {
    const context = await onboarded()
    const id = await workout(context, 25, { 'Bench Press': [{ reps: 12 }], 'Standing Calf Raise': [{ reps: 20 }] })
    const calf = (await pastSession(context.store, id))!.exercises.find((exercise) => exercise.name === 'Standing Calf Raise')!
    await deleteSet(context.store, calf.sets[0].id)
    expect((await pastSession(context.store, id))!.exercises.map((exercise) => exercise.name)).toEqual(['Bench Press'])
  })

  it('nga një stërvitje e hapur nuk fshihet', async () => {
    const context = await onboarded()
    const snapshot = (await trainingSnapshot(context.store))!
    const sessionId = await startWorkout(context.store)
    await saveSet(context.store, { sessionId, slot: snapshot.plan.slots[0], setNumber: 1, weightKg: 50, reps: 12, rir: 2, technique: 'none' })
    const [set] = await context.store.all('set_logs')
    await expect(deleteSet(context.store, set.id)).rejects.toThrow()
    await expect(deleteSession(context.store, sessionId)).rejects.toThrow()
    expect(await context.store.all('set_logs')).toHaveLength(1)
  })
})

describe('fshirja e një stërvitjeje', () => {
  it('heq setet dhe seancën, treguesi nuk lëviz, Health Connect njoftohet; "Zhbëj" i kthen të gjitha', async () => {
    const context = await onboarded()
    const { store } = context
    await workout(context, 25)
    const last = await workout(context, 26)
    const before = await pointer(store)
    const events: TrainingSaved[] = []
    const stop = onTrainingSaved((event) => void events.push(event))

    expect((await pastSession(store, last))!).toMatchObject({ completed: true, reopens: true })
    const undo = await deleteSession(store, last)
    expect(await pastSession(store, last)).toBeNull()
    expect((await historyOverview(store)).total).toBe(1)
    expect(await store.where('set_logs', 'session_id', last)).toEqual([])
    expect(await pointer(store)).toEqual(before)

    await undo()
    expect((await historyOverview(store)).total).toBe(2)
    expect((await pastSession(store, last))!.workSets).toBe(1)
    await vi.waitFor(() => expect(events.map((event) => event.kind)).toEqual(['removed', 'session']))
    stop()
  })

  it.each([
    ['të fundit', 2],
    ['të parën', 0],
  ])('te programi stërvitja %s kthehet me "Ktheje"', async (_name, index) => {
    const context = await onboarded()
    const { store } = context
    const ids = [await workout(context, 25), await workout(context, 26), await workout(context, 27)]
    const at = await place(store, ids[index])
    await deleteSession(store, ids[index])
    expect(await workoutRecord(store, at)).toMatchObject({ sessionId: null, status: 'skipped', canRestore: true })
    expect(await restoreSkipped(store, at)).toBe(true)
    expect((await pointer(store)).slice(0, 3)).toEqual([at.blockId, at.week, at.dayId])
  })

  it('me programin e mbaruar vendi kthehet po ashtu; me program jo aktiv fleta nuk e premton "Ktheje"', async () => {
    const context = await onboarded()
    const { store } = context
    const id = await workout(context, 25)
    const [state] = await store.all('program_state')
    await store.put('program_state', { id: state.id, completed_at: context.now().toISOString() })
    expect((await pastSession(store, id))!.reopens).toBe(true)

    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, active_program_id: null })
    expect((await pastSession(store, id))!.reopens).toBe(false)
    await deleteSession(store, id)
    expect((await historyOverview(store)).total).toBe(0)

    await store.put('user_settings', { id: settings.id, active_program_id: settings.active_program_id })
    const [day] = (await store.all('program_days')).sort((a, b) => Number(a.position) - Number(b.position))
    expect(await workoutRecord(store, { blockId: String(state.block_id), week: Number(state.week), dayId: day.id })).toMatchObject({ canRestore: true })
  })

  it('një set që një telefon tjetër e dërgon më vonë nuk shfaqet askund; fshirja dhe "Zhbëj" sinkronizohen', async () => {
    const context = await onboarded()
    const { db, store } = context
    const id = await workout(context, 25)
    const remote = createFakeRemote()
    const sync = createSync({ db, remote, userId: () => USER, now: context.now })
    await sync.run()
    const [set] = await store.where('set_logs', 'session_id', id)

    context.set(new Date(2026, 9, 26, 9, 0))
    const undo = await deleteSession(store, id)
    await sync.run()
    expect(remote.rows('workout_sessions').find((row) => row.id === id)!.deleted_at).not.toBeNull()
    expect(remote.rows('set_logs').find((row) => row.id === set.id)!.deleted_at).not.toBeNull()

    const late = await store.put('set_logs', { session_id: id, exercise_id: set.exercise_id, set_number: 2, weight_kg: 200, reps: 5, is_warmup: false, logged_at: context.now().toISOString() })
    expect((await trainingHistory(store)).sets).toEqual([])
    expect((await historyOverview(store)).weeks).toEqual([])
    expect((await progressStart(store)).empty).toBe(true)
    await store.remove('set_logs', late.id)

    context.set(new Date(2026, 9, 26, 9, 1))
    await undo()
    await sync.run()
    expect(remote.rows('workout_sessions').find((row) => row.id === id)!.deleted_at).toBeNull()
    expect(remote.rows('set_logs').find((row) => row.id === set.id)!.deleted_at).toBeNull()
  })
})

describe('fshirja e një matjeje', () => {
  it('lexuesit marrin të fundit që mbetet; "Zhbëj" dhe një matje e re te e njëjta datë', async () => {
    const context = setup()
    const { store } = context
    await saveMeasurement(store, '2026-10-20', { weight_kg: 80 })
    await saveMeasurement(store, '2026-10-24', { weight_kg: 90, waist_cm: 84 })
    const undo = await deleteMeasurement(store, '2026-10-24')
    expect((await metricHistory(store, 'weight_kg')).map((point) => point.value)).toEqual([80])
    expect(await metricHistory(store, 'waist_cm')).toEqual([])
    await undo()
    expect((await metricHistory(store, 'weight_kg')).map((point) => point.value)).toEqual([80, 90])

    await deleteMeasurement(store, '2026-10-24')
    await saveMeasurement(store, '2026-10-24', { weight_kg: 81 })
    const [row] = await store.where('body_measurements', 'date', '2026-10-24')
    expect(row).toMatchObject({ weight_kg: 81 })
    expect(row.waist_cm ?? null).toBeNull()
  })
})

// V222d: fshirja dhe kthimi janë një shkrim i vetëm (gjithçka ose asgjë).
describe('fshirja dhe "Zhbëj" me një transaksion', () => {
  async function three() {
    const context = await onboarded()
    const id = await workout(context, 25, { 'Bench Press': [{ reps: 12 }, { reps: 11 }, { reps: 10 }] })
    return { ...context, id }
  }
  const sets = async (store: LocalStore, id: string) => (await store.where('set_logs', 'session_id', id)).length
  /** Shkrimi i seancës dështon në mes të veprimit, pasi setet janë shkruar. */
  function breakSessionWrite(db: Context['db']) {
    const fail = () => {
      throw new Error('ndërprerje')
    }
    db.workout_sessions.hook('updating', fail)
    return () => db.workout_sessions.hook('updating').unsubscribe(fail)
  }

  it('një gabim në mes nuk lë asnjë ndryshim, as te fshirja, as te "Zhbëj"', async () => {
    const { db, store, id } = await three()
    const before = await db.set_logs.toArray()
    const heal = breakSessionWrite(db)
    await expect(deleteSession(store, id)).rejects.toThrow()
    heal()
    expect(await db.set_logs.toArray()).toEqual(before)
    expect(await sets(store, id)).toBe(3)

    const undo = await deleteSession(store, id)
    const healed = breakSessionWrite(db)
    await expect(undo()).rejects.toThrow()
    healed()
    expect(await sets(store, id)).toBe(0)
    await undo()
    expect(await sets(store, id)).toBe(3)
  })

  it('një njoftim për tabelë, dhe asnjë lexim nuk e sheh përgjysmë', async () => {
    const { store, id } = await three()
    const seen: string[] = []
    const reads: Promise<number[]>[] = []
    const stop = store.subscribe((table) => {
      seen.push(table)
      reads.push(Promise.all([sets(store, id), store.where('workout_sessions', 'id', id).then((rows) => rows.length)]))
    })
    const undo = await deleteSession(store, id)
    expect([...seen].sort()).toEqual(['set_logs', 'workout_sessions'])
    expect(await Promise.all(reads)).toEqual([[0, 0], [0, 0]])
    seen.length = reads.length = 0
    await undo()
    expect([...seen].sort()).toEqual(['set_logs', 'workout_sessions'])
    expect(await Promise.all(reads)).toEqual([[3, 1], [3, 1]])
    stop()
  })

  it('dy telefona: "Zhbëj" pasi fshirja ka mbërritur te tjetri e kthen edhe atje', async () => {
    const { db, store, now, set, id } = await three()
    const remote = createFakeRemote()
    const sync = createSync({ db, remote, userId: () => USER, now })
    const other = createDatabase(`delete-other-${crypto.randomUUID()}`)
    const second = createLocalStore(other, { userId: () => USER, now })
    const pull = createSync({ db: other, remote, userId: () => USER, now })
    await sync.run()
    await pull.run()
    expect(await sets(second, id)).toBe(3)

    set(new Date(2026, 9, 26, 9, 0))
    const undo = await deleteSession(store, id)
    const [deleted] = (await db.set_logs.toArray()).filter((row) => row.session_id === id)
    expect(deleted._changed).toEqual(['deleted_at'])
    await sync.run()
    await pull.run()
    expect(await sets(second, id)).toBe(0)
    expect(await second.get('workout_sessions', id)).toBeUndefined()

    set(new Date(2026, 9, 26, 9, 1))
    await undo()
    await sync.run()
    await pull.run()
    expect(await sets(second, id)).toBe(3)
    expect(await second.get('workout_sessions', id)).toMatchObject({ status: 'completed' })
  })
})
