import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { postponeWorkout, undoPostpone } from './day-choice'
import { readDailyChoice } from './daily-state'
import { liveSessions } from './session-days'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { dropToday } from './session-order'
import { swapToday } from './session-swap'
import { onTrainingSaved, type TrainingSaved } from './training-saved'
import { completeOnboarding } from './profile'
import { todayView } from './today'
import { cancelWorkout, closeForgottenSessions, finishWorkout, programView, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { saveWorkoutAfter, workoutAfter } from './workout-after'

// "Seanca nuk humb dhe nuk numëron gabim" (V251), me dy telefona pa internet. Shortcut to Size; nëntor 2026: e hënë 2.

const USER = '11111111-1111-4111-8111-111111111111'
const local = (day: number, hours: number, minutes = 0) => new Date(2026, 10, day, hours, minutes)

function phone(remote: FakeRemote) {
  const db = createDatabase(`truth-${crypto.randomUUID()}`)
  const it = { clock: local(2, 9), db } as { clock: Date; db: typeof db; store: LocalStore; sync: ReturnType<typeof createSync> }
  const now = () => it.clock
  it.store = createLocalStore(db, { userId: () => USER, now })
  it.sync = createSync({ db, remote, userId: () => USER, now })
  return it
}
type Phone = ReturnType<typeof phone>

async function setup() {
  const remote = createFakeRemote()
  const [a, b] = [phone(remote), phone(remote)]
  await completeOnboarding(a.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => a.clock)
  await a.sync.run()
  await b.sync.run()
  return { remote, a, b }
}

async function logSet(at: Phone, sessionId: string, over: Partial<Parameters<typeof saveSet>[1]> = {}, slotIndex = 0) {
  const slot = (await trainingSnapshot(at.store))!.plan.slots[slotIndex]
  return saveSet(at.store, { sessionId, slot, setNumber: 1, weightKg: 50, reps: 10, ...over })
}

async function workout(at: Phone) {
  const id = await startWorkout(at.store)
  await logSet(at, id)
  await finishWorkout(at.store, id)
  return id
}

const dayNumber = async (at: Phone) => (await trainingSnapshot(at.store))!.plan.dayNumber
const statuses = async (at: Phone) => (await programView(at.store))!.overview.weeks[0].days.map((day) => day.status)
const sessionsOf = async (at: Phone) => at.store.all('workout_sessions')
/** Sinkronizimi në të dy radhët: kush dërgon i pari nuk e ndryshon përfundimin. */
const ORDERS = ['A, pastaj B', 'B, pastaj A'] as const
async function syncBoth(order: (typeof ORDERS)[number], a: Phone, b: Phone) {
  const [first, second] = order === 'A, pastaj B' ? [a, b] : [b, a]
  await first.sync.run()
  await second.sync.run()
  await first.sync.run()
}

describe('"E bëra, po e shënoj" mbi një seancë të hapur (V251a)', () => {
  async function openWithSets() {
    const { a } = await setup()
    a.clock = local(2, 18)
    const id = await startWorkout(a.store)
    await logSet(a, id, { setNumber: 1, weightKg: 57.5, reps: 6, rir: 3, notes: 'e rëndë' })
    await logSet(a, id, { setNumber: 2, weightKg: 57.5, reps: 4, rir: 3, technique: 'drop_set', segments: [{ weightKg: 45, reps: 3 }] })
    return { a, id }
  }
  const rowsOf = async (a: Phone, id: string) => (await a.store.where('set_logs', 'session_id', id)).sort((x, y) => Number(x.position) - Number(y.position) || Number(x.set_number) - Number(y.set_number))

  it('setet e pandryshuara mbeten siç ishin; ato të ndryshuara mbajnë RIR-in, teknikën dhe shënimin', async () => {
    const { a, id } = await openWithSets()
    const before = await rowsOf(a, id)
    a.clock = local(2, 20)
    const view = (await workoutAfter(a.store))!
    const rows = view.rows.slice(0, 1).map((row) => ({ ...row, sets: row.sets.map((set, index) => (index === 0 ? set : { ...set, weightKg: 57.5, reps: index === 1 ? 5 : 8 })) }))
    await saveWorkoutAfter(a.store, '2026-11-02', rows)
    const after = await rowsOf(a, id)
    expect(after[0]).toEqual(before[0])
    expect(after[1]).toMatchObject({ reps: 5, rir: 3, technique: 'drop_set', segments: [{ weight_kg: 45, reps: 3 }], logged_at: before[1].logged_at })
  })

  it('"Dje" e çon gjithë seancën te dje, edhe setet e ruajtura', async () => {
    const { a, id } = await openWithSets()
    a.clock = local(3, 9)
    const view = (await workoutAfter(a.store))!
    const rows = view.rows.slice(0, 2).map((row) => ({ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: set.weightKg ?? 40, reps: set.reps ?? 8 })) }))
    // Sot (e martë) seanca e së hënës ka tashmë datën e së hënës; fillojmë një të sotme për ta çuar te dje.
    await a.store.put('workout_sessions', { id, date: '2026-11-03' })
    await saveWorkoutAfter(a.store, '2026-11-02', rows)
    const session = (await a.store.get('workout_sessions', id))!
    expect(session).toMatchObject({ date: '2026-11-02', status: 'completed' })
    const sets = await rowsOf(a, id)
    for (const set of sets) expect(new Date(String(set.logged_at)).getDate()).toBe(2)
    const inOrder = [...sets].sort((x, y) => String(x.logged_at).localeCompare(String(y.logged_at))).map((set) => set.id)
    expect(inOrder).toEqual(sets.map((set) => set.id))
  })
})

describe('seanca pa asnjë set (V251b)', () => {
  async function emptyOpen() {
    const phones = await setup()
    phones.a.clock = local(2, 18)
    const id = await startWorkout(phones.a.store)
    return { ...phones, id }
  }

  it('nuk mbyllet si e bërë', async () => {
    const { a, id } = await emptyOpen()
    await finishWorkout(a.store, id)
    expect((await a.store.get('workout_sessions', id))!.status).toBe('in_progress')
    expect(await dayNumber(a)).toBe(1)
  })

  it('"Anulo stërvitjen" e lë treguesin në vend, pa kapërcim dhe pa e fshirë rreshtin', async () => {
    const { a, id } = await emptyOpen()
    a.clock = local(2, 18, 5)
    await cancelWorkout(a.store, id)
    expect((await trainingSnapshot(a.store))!.session).toBeNull()
    expect(await dayNumber(a)).toBe(1)
    expect((await a.store.get('workout_sessions', id))!.status).toBe('in_progress')
    expect(await liveSessions(a.store, await sessionsOf(a))).toEqual([])
    expect((await todayView(a.store)).mode).toBe('train')
    expect((await statuses(a))[0]).toBe('next')
    // Nisja tjetër merr të njëjtin rresht, me orë të re.
    a.clock = local(2, 19)
    expect(await startWorkout(a.store)).toBe(id)
    expect((await trainingSnapshot(a.store))!.session).toMatchObject({ id, startedAt: local(2, 19).toISOString() })
    expect((await a.store.get('workout_sessions', id))!.ended_at).toBeNull()
  })

  it('me një set nuk anulohet', async () => {
    const { a, id } = await emptyOpen()
    await logSet(a, id)
    await cancelWorkout(a.store, id)
    expect((await trainingSnapshot(a.store))!.session?.id).toBe(id)
  })

  describe.each(ORDERS)('dy telefona, sinkronizimi %s', (order) => {
    it('e anuluara nuk rishfaqet nga telefoni tjetër dhe nuk bëhet e kapërcyer', async () => {
      const { a, b, id } = await emptyOpen()
      await a.sync.run()
      b.clock = local(2, 18, 1)
      await b.sync.run()
      a.clock = local(2, 18, 5)
      await cancelWorkout(a.store, id)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        expect((await trainingSnapshot(at.store))!.session).toBeNull()
        expect((await statuses(at))[0]).toBe('next')
        expect((await sessionsOf(at)).map((row) => row.status)).toEqual(['in_progress'])
      }
    })

    it('edhe kur secili e nisi të veten pa internet', async () => {
      const { a, b, id } = await emptyOpen()
      b.clock = local(2, 18, 1)
      await startWorkout(b.store)
      a.clock = local(2, 18, 5)
      await cancelWorkout(a.store, id)
      await syncBoth(order, a, b)
      for (const at of [a, b]) expect((await trainingSnapshot(at.store))!.session).toBeNull()
    })

    it('setet që vijnë nga telefoni tjetër e hapin sërish', async () => {
      const { a, b, id } = await emptyOpen()
      await a.sync.run()
      b.clock = local(2, 18, 1)
      await b.sync.run()
      b.clock = local(2, 18, 3)
      await logSet(b, id)
      a.clock = local(2, 18, 5)
      await cancelWorkout(a.store, id)
      await syncBoth(order, a, b)
      for (const at of [a, b]) expect((await trainingSnapshot(at.store))!.session?.sets).toHaveLength(1)
    })

    it('rinisja e orës në telefonin që s\'e di anulimin nuk e ndal sinkronizimin', async () => {
      const { a, b, id } = await emptyOpen()
      await a.sync.run()
      b.clock = local(2, 18, 1)
      await b.sync.run()
      a.clock = local(2, 18, 5)
      await cancelWorkout(a.store, id)
      b.clock = local(3, 9)
      expect(await startWorkout(b.store)).toBe(id)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        const row = (await at.store.get('workout_sessions', id))!
        expect(row.ended_at).toBeNull()
        expect(row._dirty).toBe(0)
      }
    })
  })
})

describe('"Shtyje për nesër" nuk e fshin seancën e hapur (V251g)', () => {
  it('rreshti mbetet, Sot tregon pushim, dhe "Ktheje për sot" ose nisja e sotme vazhdojnë me të', async () => {
    const { a } = await setup()
    a.clock = local(2, 17)
    const id = await startWorkout(a.store)
    expect(await postponeWorkout(a.store)).toBe(true)
    expect((await a.store.get('workout_sessions', id))!.status).toBe('in_progress')
    expect(await todayView(a.store)).toMatchObject({ mode: 'rest', postponed: true })
    expect(await undoPostpone(a.store)).toBe(true)
    expect((await todayView(a.store)).mode).toBe('train')
    await postponeWorkout(a.store)
    a.clock = local(2, 18)
    expect(await startWorkout(a.store)).toBe(id)
    expect((await readDailyChoice(a.store, '2026-11-02'))?.choice ?? null).toBeNull()
  })

  describe.each(ORDERS)('dy telefona, sinkronizimi %s', (order) => {
    it('setet e shënuara te telefoni tjetër mbeten në një seancë të hapur', async () => {
      const { a, b } = await setup()
      a.clock = local(2, 17)
      const id = await startWorkout(a.store)
      await a.sync.run()
      b.clock = local(2, 17, 5)
      await b.sync.run()
      a.clock = local(2, 17, 30)
      await logSet(a, id)
      b.clock = local(2, 17, 40)
      expect(await postponeWorkout(b.store)).toBe(true)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        const { session } = (await trainingSnapshot(at.store))!
        expect(session?.id).toBe(id)
        expect(session?.sets).toHaveLength(1)
      }
    })
  })
})

describe('treguesi me dy telefona (V251g)', () => {
  describe.each(ORDERS)('sinkronizimi %s', (order) => {
    it('nuk mbetet te një stërvitje e bërë', async () => {
      const { a, b } = await setup()
      a.clock = local(2, 18)
      await workout(a)
      a.clock = local(3, 18)
      await workout(a)
      b.clock = local(4, 18)
      await workout(b)
      a.clock = local(5, 9)
      b.clock = local(5, 9)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        expect((await statuses(at)).slice(0, 3)).toEqual(['done', 'done', 'next'])
        expect(await dayNumber(at)).toBe(3)
      }
      a.clock = local(5, 18)
      const id = await startWorkout(a.store)
      expect((await a.store.get('workout_sessions', id))!.day_id).toBe((await trainingSnapshot(a.store))!.plan.dayId)
      expect(await dayNumber(a)).toBe(3)
      // Treguesi i shkruar është ai i shëruar, që lexuesit e rreshtit të mos mbeten pas.
      const [state] = await a.store.all('program_state')
      expect(state.day_id).toBe((await trainingSnapshot(a.store))!.plan.dayId)
    })

    it('mbyllja e kopjes së vet nuk kapërcen stërvitjen tjetër', async () => {
      const { a, b } = await setup()
      a.clock = local(2, 18)
      const mine = await startWorkout(a.store)
      await logSet(a, mine)
      b.clock = local(2, 18, 5)
      await workout(b)
      await syncBoth(order, a, b)
      a.clock = local(2, 19)
      await finishWorkout(a.store, mine)
      expect(await dayNumber(a)).toBe(2)
      expect((await statuses(a)).slice(0, 3)).toEqual(['done', 'next', 'upcoming'])
    })
  })

  it('"Kapërce" me seancë bosh të hapur e shënon të kapërcyer dhe kalon përpara', async () => {
    const { a } = await setup()
    a.clock = local(2, 18)
    await startWorkout(a.store)
    await skipWorkout(a.store)
    expect(await dayNumber(a)).toBe(2)
  })
})

describe('stërvitja e mbyllur pas mesnatës (V251f)', () => {
  it('mbetet te Sot sa kohë dita e ushqimit është ajo', async () => {
    const { a } = await setup()
    a.clock = local(2, 23, 50)
    const id = await startWorkout(a.store)
    await logSet(a, id)
    a.clock = local(3, 0, 46)
    await finishWorkout(a.store, id)
    const view = await todayView(a.store)
    expect(view.date).toBe('2026-11-02')
    expect(view.doneBefore).toEqual({ sessionId: id, time: '23:50' })
    a.clock = local(3, 12)
    expect((await todayView(a.store)).doneBefore).toBeNull()
  })
})

describe('anulimi te njëri telefon nuk e zgjat stërvitjen që mbylli tjetri (V251b)', () => {
  describe.each(ORDERS)('sinkronizimi %s', (order) => {
    it.each([
      ['"Anulo stërvitjen"', cancelWorkout],
      ['"Shtyje për nesër"', (store: LocalStore) => postponeWorkout(store)],
    ] as const)('%s: mbeten orët e mbylljes', async (_, leave) => {
      const { a, b } = await setup()
      a.clock = local(2, 18)
      const id = await startWorkout(a.store)
      await a.sync.run()
      b.clock = local(2, 18, 1)
      await b.sync.run()
      await logSet(b, id)
      b.clock = local(2, 19)
      await finishWorkout(b.store, id)
      a.clock = local(2, 23)
      await leave(a.store, id)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        const row = (await at.store.get('workout_sessions', id))!
        expect(row.status).toBe('completed')
        expect(Date.parse(String(row.ended_at))).toBe(local(2, 19).getTime())
      }
    })
  })
})

describe('"Jo sot" dhe "Vetëm sot" nuk mbijetojnë anulimin dhe shtyrjen (V251b)', () => {
  const slotIds = async (a: Phone) => (await trainingSnapshot(a.store))!.plan.slots.map((slot) => [slot.slotId, slot.exerciseId])

  it.each([
    ['"Anulo stërvitjen"', cancelWorkout],
    ['"Shtyje për nesër"', (store: LocalStore) => postponeWorkout(store)],
  ] as const)('%s: nisja e nesërme ka planin e plotë', async (_, leave) => {
    const { a } = await setup()
    a.clock = local(2, 18)
    const planned = await slotIds(a)
    const id = await startWorkout(a.store)
    const snapshot = (await trainingSnapshot(a.store))!
    const workout = `${snapshot.plan.blockId}|${snapshot.plan.week}|${snapshot.plan.dayId}`
    await dropToday(a.store, { sessionId: id, workout, slotId: planned[0][0] })
    await swapToday(a.store, { sessionId: id, workout, slotId: planned[1][0], exerciseId: planned[2][1] })
    expect(await slotIds(a)).not.toEqual(planned)
    a.clock = local(2, 18, 5)
    await leave(a.store, id)
    a.clock = local(4, 18)
    expect(await startWorkout(a.store)).toBe(id)
    expect(await slotIds(a)).toEqual(planned)
  })

  it('edhe te telefoni tjetër, kur e anuluara i vjen me sinkronizim', async () => {
    const { a, b } = await setup()
    a.clock = local(2, 18)
    const planned = await slotIds(a)
    const id = await startWorkout(a.store)
    await a.sync.run()
    b.clock = local(2, 18, 1)
    await b.sync.run()
    const snapshot = (await trainingSnapshot(b.store))!
    await dropToday(b.store, { sessionId: id, workout: `${snapshot.plan.blockId}|${snapshot.plan.week}|${snapshot.plan.dayId}`, slotId: planned[0][0] })
    a.clock = local(2, 18, 5)
    await cancelWorkout(a.store, id)
    await a.sync.run()
    b.clock = local(4, 18)
    await b.sync.run()
    expect(await startWorkout(b.store)).toBe(id)
    expect(await slotIds(b)).toEqual(planned)
  })
})

describe('stërvitja e nisur pas mesnate (V251f, V207)', () => {
  it('i përket ditës së ushqimit', async () => {
    const { a } = await setup()
    a.clock = local(3, 0, 10)
    const id = await startWorkout(a.store)
    await logSet(a, id)
    // Mbyllja në të njëjtin çast me nisjen është "e shënuar pas palestrës" (`workoutTime`), pa orë të matur.
    a.clock = local(3, 0, 40)
    await finishWorkout(a.store, id)
    const view = await todayView(a.store)
    expect(view.date).toBe('2026-11-02')
    expect(view.doneBefore).toEqual({ sessionId: id, time: '00:10' })
  })
})

describe('programi i mbaruar me dy telefona (V251g)', () => {
  describe.each(ORDERS)('sinkronizimi %s', (order) => {
    it('hapja e Sot e shënon të mbaruar, një herë', async () => {
      const { a, b } = await setup()
      const [state] = await a.store.all('program_state')
      const byPosition = (x: Record<string, unknown>, y: Record<string, unknown>) => Number(x.position) - Number(y.position)
      const block = (await a.store.where('program_blocks', 'program_id', state.program_id)).sort(byPosition).at(-1)!
      const days = (await a.store.where('program_days', 'program_id', state.program_id)).sort(byPosition)
      await a.store.put('program_state', { id: state.id, block_id: block.id, week: Number(block.weeks), day_id: days.at(-2)!.id })
      await a.sync.run()
      await b.sync.run()
      a.clock = local(2, 18)
      await workout(a)
      a.clock = local(3, 18)
      await workout(a)
      b.clock = local(4, 18)
      await workout(b)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        at.clock = local(5, 9)
        expect((await trainingSnapshot(at.store))!.completed).toBe(true)
        await closeForgottenSessions(at.store)
        const [after] = await at.store.all('program_state')
        expect(after.completed_at).toBeTruthy()
        at.clock = local(6, 9)
        await closeForgottenSessions(at.store)
        expect((await at.store.all('program_state'))[0].completed_at).toBe(after.completed_at)
      }
    })
  })
})

describe('"Dje" te Health Connect (V251a)', () => {
  it('njoftimi i mbylljes mban ditën dhe orën e rreshtit', async () => {
    const { a } = await setup()
    a.clock = local(3, 9)
    const id = await startWorkout(a.store)
    a.clock = local(3, 10)
    const events: TrainingSaved[] = []
    const off = onTrainingSaved((event) => events.push(event))
    const view = (await workoutAfter(a.store))!
    const rows = view.rows.slice(0, 1).map((row) => ({ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: set.weightKg ?? 40, reps: set.reps ?? 8 })) }))
    await saveWorkoutAfter(a.store, '2026-11-02', rows)
    off()
    const row = (await a.store.get('workout_sessions', id))!
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ kind: 'session', startedAt: row.started_at, endedAt: row.ended_at })
    expect(new Date(String(row.ended_at)).getDate()).toBe(2)
    expect(row.date).toBe('2026-11-02')
  })
})
