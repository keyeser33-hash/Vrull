import { loadLibrary } from '@/program/library'
import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { applyNotificationAction } from '@/lib/session-notification'
import { createDatabase } from './db'
import { saveDish, readDish, cookAgain } from './dishes'
import { pickToday, postponeWorkout, unpickToday } from './day-choice'
import { buildExport } from './export'
import { createCustomFood } from './foods'
import { discardFreeSession, sessionSnapshot, startFreeSession } from './free-session'
import { pauseView, startPause } from './pause'
import { completeOnboarding } from './profile'
import { addSlot, createBlankProgram, deleteProgram, discardEmptyDrafts, duplicateProgram, programList, saveDraft } from './program-editor'
import { startProgramme } from './program-start'
import { daySessions } from './session-days'
import { restoreExport } from './restore'
import { settingsRow } from './settings-row'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { activeProgram, closeForgottenSessions, closeOpenSession, finishWorkout, openBeforeSwitch, openSessionStrip, programView, restartProgram, saveSet, skipWorkout, startWorkout, trainingHistory, trainingSnapshot } from './training'
import { freeAfterRow, saveFreeAfter } from './workout-after'
import { importWorkouts, importedSummary, matchNames, defaultChoices } from './workout-import'

// Dy telefona, pa humbje (V264, gjetjet KE1–KE10): çdo rast me të dyja radhët e sinkronizimit.

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
/** Nëntor 2026: e hënë është data 2. */
const local = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m)

function phone(remote: FakeRemote, user = USER) {
  const db = createDatabase(`v264-${crypto.randomUUID()}`)
  const it = { clock: local(2, 9), db } as { clock: Date; db: typeof db; store: LocalStore; sync: ReturnType<typeof createSync> }
  const now = () => it.clock
  it.store = createLocalStore(db, { userId: () => user, now })
  it.sync = createSync({ db, remote, userId: () => user, now })
  return it
}
type Phone = ReturnType<typeof phone>

const onboard = (at: Phone) =>
  completeOnboarding(at.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' } as never, () => at.clock)

async function setup() {
  const remote = createFakeRemote()
  const [a, b] = [phone(remote), phone(remote)]
  await onboard(a)
  // Si pas hapave të parë: `reminders` nuk është bosh, ndaj dy telefona bashkohen sipas çelësit.
  await a.store.put('user_settings', { id: (await settingsRow(a.store))!.id, reminders: { meals: true, supplements: true, training: true, measurements: true } })
  await a.sync.run()
  await b.sync.run()
  return { remote, a, b }
}

const ORDERS = ['AB', 'BA'] as const
async function syncBoth(order: string, a: Phone, b: Phone) {
  const [first, second] = order === 'AB' ? [a, b] : [b, a]
  for (const at of [first, second, first, second]) await at.sync.run()
}

async function logSet(at: Phone, sessionId: string, setNumber = 1, slotIndex = 0) {
  const slot = (await sessionSnapshot(at.store))!.plan.slots[slotIndex]
  return saveSet(at.store, { sessionId, slot, setNumber, weightKg: 50, reps: 10 })
}

const firstProgram = async (at: Phone) => String((await settingsRow(at.store))!.active_program_id)
const listed = async (at: Phone) => (await programList(at.store)).map((row) => row.id)
const names = { program: 'Im', block: 'Faza 1', day: 'Dita A' }

async function build(at: Phone, programId: string) {
  const [day] = await at.store.where('program_days', 'program_id', programId)
  const exercises = (await at.store.all('exercises')).filter((row) => row.tracking === 'weight_reps').slice(0, 3)
  for (const exercise of exercises) await addSlot(at.store, day.id, { exerciseId: exercise.id, sets: 3, restSeconds: 90 })
}

/** Stërvitja e javës në vendin `position` të programit aktiv. */
async function place(at: Phone, position: number) {
  const loaded = (await activeProgram(at.store))!
  const day = [...loaded.engine.days].sort((x, y) => x.position - y.position)[position]
  return { blockId: loaded.queue.blockId, week: loaded.queue.week, dayId: day.id }
}

describe.each(ORDERS)('radha %s', (order) => {
  describe('programi i hequr (KE1, KE4)', () => {
    it('drafti bosh i telefonit tjetër nuk fshihet; thjesht nuk del te lista', async () => {
      const { a, b } = await setup()
      a.clock = local(3, 9)
      const id = await createBlankProgram(a.store, names)
      await a.sync.run()
      b.clock = local(3, 9, 1)
      await b.sync.run()
      a.clock = local(3, 9, 5)
      await build(a, id)
      await saveDraft(a.store, id)
      await startProgramme(a.store, id)
      a.clock = local(3, 18)
      const session = await startWorkout(a.store)
      await logSet(a, session)
      a.clock = local(3, 19)
      await finishWorkout(a.store, session)
      b.clock = local(4, 8)
      await discardEmptyDrafts(b.store)
      expect(await listed(b)).not.toContain(id)
      a.clock = b.clock = local(4, 9)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        expect(await listed(at)).toContain(id)
        expect((await activeProgram(at.store))?.row.id).toBe(id)
        expect(await at.store.where('program_slots', 'program_id', id)).toHaveLength(3)
        expect((await trainingHistory(at.store)).worked).toHaveLength(1)
      }
    })

    it('drafti bosh pastrohet te telefoni që e krijoi', async () => {
      const { a } = await setup()
      const id = await createBlankProgram(a.store, names)
      await discardEmptyDrafts(a.store)
      expect(await a.store.get('programs', id)).toBeUndefined()
    })

    it('fshirja pa seanca këtu nuk prish programin që telefoni tjetër e nisi dhe e stërviti', async () => {
      const { a, b } = await setup()
      const first = await firstProgram(a)
      a.clock = local(3, 9)
      const second = await duplicateProgram(a.store, first, 'Imi')
      await a.sync.run()
      b.clock = local(3, 10)
      await b.sync.run()
      b.clock = local(4, 9)
      await startProgramme(b.store, second)
      b.clock = local(4, 18)
      const session = await startWorkout(b.store)
      await logSet(b, session)
      b.clock = local(4, 19)
      await finishWorkout(b.store, session)
      a.clock = local(5, 9)
      await deleteProgram(a.store, second)
      expect(await listed(a)).not.toContain(second)
      a.clock = b.clock = local(6, 9)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        expect((await activeProgram(at.store))?.row.id).toBe(second)
        expect(await listed(at)).toContain(second)
        expect(await at.store.get('program_days', String((await at.store.get('workout_sessions', session))!.day_id))).toBeDefined()
      }
      // Kur e lë, ai s'zhduket: është përdorur pas heqjes.
      b.clock = local(7, 9)
      await startProgramme(b.store, first)
      expect(await listed(b)).toContain(second)
    })

    it('nisja e heq shenjën', async () => {
      const { a, b } = await setup()
      const first = await firstProgram(a)
      a.clock = local(3, 9)
      const second = await duplicateProgram(a.store, first, 'Imi')
      await a.sync.run()
      await b.sync.run()
      a.clock = local(4, 9)
      await deleteProgram(a.store, second)
      b.clock = local(5, 9)
      await startProgramme(b.store, second)
      a.clock = b.clock = local(6, 9)
      await syncBoth(order, a, b)
      for (const at of [a, b]) expect((await programList(at.store)).find((row) => row.active)?.id).toBe(second)
    })

    it('"Zhbëj" e kthen te lista', async () => {
      const { a } = await setup()
      const second = await duplicateProgram(a.store, await firstProgram(a), 'Imi')
      const undo = await deleteProgram(a.store, second)
      expect(await listed(a)).not.toContain(second)
      await undo()
      expect(await listed(a)).toContain(second)
    })
  })

  describe('stërvitja e lirë (KE2, KE6)', () => {
    async function free(at: Phone) {
      const exercise = (await at.store.all('exercises')).find((row) => row.tracking === 'weight_reps')!
      const id = await startFreeSession(at.store, [{ exerciseId: exercise.id, sets: 3 }])
      return { id, exercise }
    }
    const freeSet = (at: Phone, sessionId: string, exerciseId: string, setNumber: number) =>
      saveSet(at.store, { sessionId, slot: { slotId: null, exerciseId, position: 0 } as never, setNumber, weightKg: 40, reps: 8 })

    it.each([18, 19])('"Hiqe" te bosha e telefonit tjetër (në orën %i) nuk e fshin stërvitjen', async (hour) => {
      const { a, b } = await setup()
      a.clock = local(3, 17)
      const { id, exercise } = await free(a)
      await a.sync.run()
      b.clock = local(3, 17, 1)
      await b.sync.run()
      a.clock = local(3, 18, 10)
      for (let set = 1; set <= 6; set++) await freeSet(a, id, exercise.id, set)
      a.clock = local(3, 18, 30)
      await finishWorkout(a.store, id)
      b.clock = local(3, hour)
      await discardFreeSession(b.store, id)
      expect((await sessionSnapshot(b.store))?.session?.id).not.toBe(id)
      a.clock = b.clock = local(3, 20)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        expect((await at.store.get('workout_sessions', id))?.status).toBe('completed')
        expect(await at.store.where('set_logs', 'session_id', id)).toHaveLength(6)
        expect((await trainingHistory(at.store)).worked).toHaveLength(1)
      }
    })

    it('bosha e telefonit tjetër nuk ripërdoret: dy ditë mbeten dy stërvitje', async () => {
      const { a, b } = await setup()
      a.clock = local(3, 17)
      const first = await free(a)
      await a.sync.run()
      b.clock = local(3, 17, 1)
      await b.sync.run()
      a.clock = local(3, 18)
      await freeSet(a, first.id, first.exercise.id, 1)
      await finishWorkout(a.store, first.id)
      b.clock = local(5, 17)
      const second = await free(b)
      expect(second.id).not.toBe(first.id)
      await freeSet(b, second.id, second.exercise.id, 1)
      await finishWorkout(b.store, second.id)
      a.clock = b.clock = local(5, 20)
      await syncBoth(order, a, b)
      for (const at of [a, b]) {
        const done = (await at.store.all('workout_sessions')).filter((row) => row.status === 'completed')
        expect(done.map((row) => String(row.date).slice(0, 10)).sort()).toEqual(['2026-11-03', '2026-11-05'])
      }
    })

    it('bosha e vet, edhe e anuluar, ripërdoret', async () => {
      const { a } = await setup()
      a.clock = local(3, 17)
      const { id } = await free(a)
      await discardFreeSession(a.store, id)
      a.clock = local(3, 17, 30)
      expect((await free(a)).id).toBe(id)
      expect((await sessionSnapshot(a.store))?.session?.id).toBe(id)
      expect((await a.store.get('workout_sessions', id))?.ended_at ?? null).toBeNull()
    })
  })

  describe('e kapërcyera nga telefoni tjetër, me sete këtu (KE3)', () => {
    /** A e nis dhe sinkronizohet, B e kapërcen, A bën 2 sete: rreshti te A bëhet `skipped`. */
    async function skippedElsewhere() {
      const { a, b } = await setup()
      a.clock = local(3, 17)
      const id = await startWorkout(a.store)
      await a.sync.run()
      b.clock = local(3, 17, 1)
      await b.sync.run()
      await skipWorkout(b.store)
      a.clock = local(3, 18)
      await logSet(a, id, 1)
      await logSet(a, id, 2)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      expect((await a.store.get('workout_sessions', id))?.status).toBe('skipped')
      return { a, b, id }
    }

    it('seti i ruajtur nga njoftimi nuk humb', async () => {
      const { a, id } = await skippedElsewhere()
      const slot = (await sessionSnapshot(a.store))!.plan.slots[0]
      const result = await applyNotificationAction(a.store, {
        id: 'tap',
        type: 'save',
        sessionId: id,
        slotId: slot.slotId,
        exerciseId: slot.exerciseId,
        position: slot.position,
        setNumber: 3,
        weightKg: 50,
        reps: 10,
        seconds: null,
        rir: null,
        technique: 'none',
        at: local(3, 18, 12).getTime(),
      } as never)
      expect(result).toBe('applied')
      expect(await a.store.where('set_logs', 'session_id', id)).toHaveLength(3)
    })

    it('e harruar, mbyllet si e bërë', async () => {
      const { a, id } = await skippedElsewhere()
      a.clock = local(4, 12)
      await closeForgottenSessions(a.store)
      expect((await a.store.get('workout_sessions', id))?.status).toBe('completed')
      expect((await trainingHistory(a.store)).worked).toHaveLength(1)
    })

    it('"Mbylle dhe nis" e mbyll dhe hap të lirën', async () => {
      const { a, id } = await skippedElsewhere()
      await closeOpenSession(a.store, id)
      const exercise = (await a.store.all('exercises')).find((row) => row.tracking === 'weight_reps')!
      const free = await startFreeSession(a.store, [{ exerciseId: exercise.id, sets: 3 }])
      expect((await a.store.get('workout_sessions', id))?.status).toBe('completed')
      expect((await sessionSnapshot(a.store))?.session?.id).toBe(free)
    })

    it('nisja e një programi tjetër e mbyll dhe e ndërron ekranin', async () => {
      const { a, id } = await skippedElsewhere()
      const second = await duplicateProgram(a.store, await firstProgram(a), 'Imi')
      expect(await openBeforeSwitch(a.store, second)).toMatchObject({ sets: 2 })
      await startProgramme(a.store, second)
      expect((await a.store.get('workout_sessions', id))?.status).toBe('completed')
      expect((await activeProgram(a.store))?.row.id).toBe(second)
    })
  })

  it('dyfishi i telefonit tjetër nuk e rihap stërvitjen e bërë sot', async () => {
    const { a, b } = await setup()
    a.clock = local(3, 17)
    const mine = await startWorkout(a.store)
    await logSet(a, mine, 1)
    b.clock = local(3, 17, 45)
    const theirs = await startWorkout(b.store)
    b.clock = local(3, 17, 50)
    await logSet(b, theirs, 1)
    a.clock = local(3, 19)
    await finishWorkout(a.store, mine)
    a.clock = b.clock = local(3, 19, 30)
    await syncBoth(order, a, b)
    for (const at of [a, b]) {
      expect((await trainingSnapshot(at.store))?.session).toBeNull()
      expect((await sessionSnapshot(at.store))?.session).toBeNull()
    }
  })

  it('nisja e heq shenjën edhe kur telefoni s\'e ka parë ende', async () => {
    const { a, b } = await setup()
    const first = await firstProgram(a)
    a.clock = local(3, 8)
    const second = await duplicateProgram(a.store, first, 'Imi')
    await a.sync.run()
    await b.sync.run()
    a.clock = local(3, 9)
    await deleteProgram(a.store, second)
    b.clock = local(3, 18)
    await startProgramme(b.store, second)
    b.clock = local(4, 9)
    await startProgramme(b.store, first)
    a.clock = b.clock = local(4, 10)
    await syncBoth(order, a, b)
    for (const at of [a, b]) expect(await listed(at)).toContain(second)
  })

  it('"Hiqe" te e lira e telefonit tjetër nuk e mbyll timen pa sete', async () => {
    const { a, b } = await setup()
    const exercise = (await a.store.all('exercises')).find((row) => row.tracking === 'weight_reps')!
    a.clock = local(3, 17)
    const mine = await startFreeSession(a.store, [{ exerciseId: exercise.id, sets: 3 }])
    b.clock = local(3, 17, 5)
    const theirs = await startFreeSession(b.store, [{ exerciseId: exercise.id, sets: 3 }])
    b.clock = local(3, 17, 6)
    await discardFreeSession(b.store, theirs)
    a.clock = b.clock = local(3, 17, 10)
    await syncBoth(order, a, b)
    expect((await sessionSnapshot(a.store))?.session?.id).toBe(mine)
    expect((await daySessions(a.store)).map((row) => row.id)).toContain(mine)
  })

  describe('seanca e hapur me sete vjen e para (KE3)', () => {
    async function onScreen(a: Phone, id: string) {
      expect((await sessionSnapshot(a.store))?.session?.id).toBe(id)
      expect((await trainingSnapshot(a.store))?.session?.id).toBe(id)
      expect((await openSessionStrip(a.store))?.id).toBe(id)
      expect(await startWorkout(a.store)).toBe(id)
    }

    async function train(a: Phone, hour = 18) {
      a.clock = local(3, hour)
      const id = await startWorkout(a.store)
      await logSet(a, id, 1)
      await logSet(a, id, 2)
      return id
    }

    it('telefoni tjetër u kthye te radha', async () => {
      const { a, b } = await setup()
      a.clock = local(3, 9)
      await pickToday(a.store, await place(a, 2))
      await a.sync.run()
      b.clock = local(3, 9, 5)
      await b.sync.run()
      b.clock = local(3, 17)
      await unpickToday(b.store)
      const id = await train(a)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      await onScreen(a, id)
      await finishWorkout(a.store, id)
      expect((await a.store.get('workout_sessions', id))?.status).toBe('completed')
      expect((await activeProgram(a.store))?.queue.dayId).toBe((await place(a, 0)).dayId)
    })

    it('telefoni tjetër zgjodhi një ditë tjetër më vonë', async () => {
      const { a, b } = await setup()
      a.clock = local(3, 9)
      await pickToday(a.store, await place(a, 2))
      b.clock = local(3, 9, 30)
      await pickToday(b.store, await place(b, 3))
      const id = await train(a)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      await onScreen(a, id)
    })

    it('telefoni tjetër nisi një program tjetër', async () => {
      const { a, b } = await setup()
      const first = await firstProgram(a)
      a.clock = local(3, 9)
      const second = await duplicateProgram(a.store, first, 'Imi')
      await a.sync.run()
      await b.sync.run()
      b.clock = local(3, 9, 30)
      await startProgramme(b.store, second)
      const id = await train(a)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      await onScreen(a, id)
      const before = (await programView(a.store, first))!.pointer.dayId
      await finishWorkout(a.store, id)
      // Radha e programit të seancës ecën, dhe ekrani kthehet te programi aktiv.
      expect((await programView(a.store, first))!.pointer.dayId).not.toBe(before)
      expect((await activeProgram(a.store))?.row.id).toBe(second)
    })

    it('telefoni tjetër kapërceu stërvitjen e radhës', async () => {
      const { a, b } = await setup()
      a.clock = local(3, 9)
      await pickToday(a.store, await place(a, 2))
      await a.sync.run()
      await b.sync.run()
      b.clock = local(3, 17)
      await unpickToday(b.store)
      await skipWorkout(b.store)
      const id = await train(a)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      await onScreen(a, id)
    })

    it.each(['skip', 'tomorrow'])('telefoni tjetër e kapërceu ose e shtyu këtë stërvitje (%s)', async (what) => {
      const { a, b } = await setup()
      a.clock = local(3, 17)
      const id = await startWorkout(a.store)
      await a.sync.run()
      b.clock = local(3, 17, 1)
      await b.sync.run()
      if (what === 'skip') await skipWorkout(b.store)
      else await postponeWorkout(b.store)
      await train(a)
      a.clock = b.clock = local(3, 18, 10)
      await syncBoth(order, a, b)
      await onScreen(a, id)
    })

    it('pas 12 orësh nuk del më para zgjedhjes', async () => {
      const { a, b } = await setup()
      const first = await firstProgram(a)
      const second = await duplicateProgram(a.store, first, 'Imi')
      await a.sync.run()
      await b.sync.run()
      const id = await train(a, 6)
      b.clock = local(3, 7)
      await startProgramme(b.store, second)
      a.clock = b.clock = local(3, 18, 30)
      await syncBoth(order, a, b)
      expect((await trainingSnapshot(a.store))?.session?.id).not.toBe(id)
    })
  })

  it('kopja i mban importet, programet e hequra dhe pushimet mes programeve (KE5)', async () => {
    const { a, b } = await setup()
    const first = await firstProgram(a)
    a.clock = local(3, 9)
    const workouts = [{ key: 'k', title: 'Push', notes: null, startedAt: new Date(2026, 9, 1, 18), endedAt: new Date(2026, 9, 1, 19), exercises: [{ name: 'Bench Press (Barbell)', sets: [{ weightKg: 60, reps: 8, seconds: null, rpe: null, kind: 'normal', note: null }] }] }]
    const { matches } = await matchNames(a.store, workouts as never)
    await importWorkouts(a.store, workouts as never, matches, defaultChoices(matches), await loadLibrary())
    const second = await duplicateProgram(a.store, first, 'I dyti')
    await startProgramme(a.store, second)
    await deleteProgram(a.store, first)
    const settings = (await settingsRow(a.store))!
    await a.store.patchKeys('user_settings', settings.id, 'reminders', { 'programme_gap:2026-10-01': '2026-10-08' })
    const file = await buildExport(a.db, { version: '0.65.0', userId: USER, now: () => a.clock })
    // E njëjta llogari me cilësime më të reja se kopja, dhe një llogari e re pas hapave të parë.
    b.clock = local(4, 9)
    await startProgramme(b.store, await duplicateProgram(b.store, first, 'I telefonit'))
    await b.store.put('user_settings', { id: (await settingsRow(b.store))!.id, sleep_time: '23:30' })
    const fresh = phone(createFakeRemote(), OTHER)
    fresh.clock = local(4, 9)
    await onboard(fresh)
    for (const [at, userId] of [[b, USER], [fresh, OTHER]] as const) {
      await restoreExport(at.db, JSON.parse(JSON.stringify(file)), { userId, now: () => at.clock })
      expect(await importedSummary(at.store)).toEqual({ workouts: 1, sets: 1 })
      const name = String((await a.store.get('programs', first))!.name)
      // Programi i hequr mbetet jashtë; llogaria e re ka veç të vetin me të njëjtin emër.
      expect((await programList(at.store)).filter((row) => row.name === name)).toHaveLength(at === fresh ? 1 : 0)
      expect((await settingsRow(at.store))!.reminders).toMatchObject({ 'programme_gap:2026-10-01': '2026-10-08' })
    }
  })

  it('"Mbeten X nga Y" llogaritet me recetën e tij (KE8)', async () => {
    const { a, b } = await setup()
    const food = await createCustomFood(a.store, { name: 'Oriz', kcal: 350, proteinG: 7, carbsG: 78, fatG: 1 })
    const dish = await saveDish(a.store, { name: 'Pilaf', items: [{ foodId: food, grams: 500 }], cookedG: 1000, potG: null, servings: 5 }, '1 porcion')
    await a.sync.run()
    await b.sync.run()
    a.clock = local(3, 9)
    await saveDish(a.store, { id: dish, name: 'Pilaf', items: [{ foodId: food, grams: 1000 }], cookedG: 2000, potG: null, servings: 5 }, '1 porcion')
    b.clock = local(3, 10)
    await cookAgain(b.store, dish)
    a.clock = b.clock = local(3, 11)
    await syncBoth(order, a, b)
    a.clock = local(3, 12)
    await a.store.put('diary_entries', { date: '2026-11-03', meal: 'lunch', food_id: dish, grams: 400, kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1, logged_at: local(3, 12).toISOString() })
    for (const at of [a]) expect((await readDish(at.store, dish))!.left).toBe(4)
    // Vetëm emri ndryshon: numri mbetet.
    a.clock = local(3, 13)
    await saveDish(a.store, { id: dish, name: 'Pilaf me gjalpë', items: [{ foodId: food, grams: 1000 }], cookedG: 2000, potG: null, servings: 5 }, '1 porcion')
    expect((await readDish(a.store, dish))!.left).toBe(4)
  })

  it('data e re e kthimit vlen kur të dy telefonat nisën një pauzë (KE10)', async () => {
    const { a, b } = await setup()
    a.clock = local(3, 9)
    await startPause(a.store, { reason: 'travel', returnsOn: null })
    b.clock = local(4, 9)
    await startPause(b.store, { reason: 'illness', returnsOn: '2026-11-20' })
    a.clock = b.clock = local(4, 10)
    await syncBoth(order, a, b)
    for (const at of [a, b]) expect(Object.keys((await settingsRow(at.store))!.reminders as object).filter((key) => key.startsWith('pauses:')).sort()).toEqual(['pauses:2026-11-03', 'pauses:2026-11-04'])
    await startPause(a.store, { reason: 'travel', returnsOn: '2026-11-08' })
    expect((await pauseView(a.store))?.returnsOn).toBe('2026-11-08')
    await syncBoth(order, a, b)
    expect((await pauseView(b.store))?.returnsOn).toBe('2026-11-08')
  })
})

describe('stërvitja e lirë pas faktit (KE9)', () => {
  it('ruhet e tëra ose aspak', async () => {
    const { a } = await setup()
    a.clock = local(5, 20)
    const exercises = (await a.store.all('exercises')).filter((row) => row.tracking === 'weight_reps').slice(0, 3)
    const rows = []
    for (const exercise of exercises) {
      const row = (await freeAfterRow(a.store, exercise.id))!
      rows.push({ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: 50, reps: 10 })) })
    }
    let writes = 0
    const dying: LocalStore = {
      ...a.store,
      put: async (table, values) => {
        if (table === 'set_logs' && ++writes > 4) throw new Error('killed')
        return a.store.put(table, values)
      },
      insertTables: async () => {
        throw new Error('killed')
      },
    }
    await expect(saveFreeAfter(dying, '2026-11-04', rows)).rejects.toThrow('killed')
    expect(await a.store.all('workout_sessions')).toHaveLength(0)
    expect(await a.store.all('set_logs')).toHaveLength(0)
    const id = (await saveFreeAfter(a.store, '2026-11-04', rows))!
    expect(await a.store.all('workout_sessions')).toHaveLength(1)
    const sets = await a.store.where('set_logs', 'session_id', id)
    expect(sets).toHaveLength(9)
    expect(sets.every((set) => set.slot_id === null && set.weight_kg === 50 && set.reps === 10 && set.technique === 'none')).toBe(true)
  })
})

describe('xhiroja e re me një seancë në ekran (V264c)', () => {
  it('e mbyll atë më parë, që ekrani të kalojë te xhiroja e re', async () => {
    const { a } = await setup()
    a.clock = local(3, 18)
    const id = await startWorkout(a.store)
    await logSet(a, id)
    const block = (await activeProgram(a.store))!.engine.blocks[0].id
    await restartProgram(a.store, block)
    expect((await a.store.get('workout_sessions', id))?.status).toBe('completed')
    expect((await trainingSnapshot(a.store))?.pointer.run).toBe(2)
  })
})
