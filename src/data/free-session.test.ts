import { freeThemes } from '@/progress/free-name'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { freeSlotId, NO_BLOCK } from '@/program/free-workout'
import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { addFormVideo, exerciseVideos } from './form-videos'
import {
  addFreeExercise,
  closeBefore,
  discardFreeSession,
  freeWorkouts,
  moveFreeExercise,
  openBefore,
  removeFreeExercise,
  removeFreeSet,
  sessionSnapshot,
  sessionWeights,
  setFreeSets,
  startFreeSession,
} from './free-session'
import { completeOnboarding } from './profile'
import { liveSessions } from './session-days'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { closeForgottenSessions, finishWorkout, openSessionStrip, saveSet, sessionSummary, startWorkout, trainingHistory, trainingSnapshot } from './training'
import { startTemplate } from './program-start'
import type { TemplateNames } from './program-editor'

// Stërvitja e lirë (V231) mbi bazën lokale: nisja, lista e ushtrimeve, peshat e herës së fundit, dy seancat e hapura,
// mbyllja pa e lëvizur treguesin dhe telefoni i dytë. Nëntor 2026: e diel 1.

const USER = '11111111-1111-4111-8111-111111111111'
const profile = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }
const NAMES = { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as unknown as TemplateNames

let clock = new Date(2026, 10, 1, 10, 0)
const at = (day: number, hours = 10, minutes = 0) => (clock = new Date(2026, 10, day, hours, minutes))
const pass = (minutes = 1) => (clock = new Date(clock.getTime() + minutes * 60_000))

function phone(remote: FakeRemote = createFakeRemote()) {
  const db = createDatabase(`free-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => clock })
  return { db, store, sync: createSync({ db, remote, userId: () => USER, now: () => clock }) }
}

let library: LibraryExercise[]
const BENCH = 'Barbell Bench Press - Medium Grip'
const pick = (name: string) => library.find((exercise) => exercise.name === name)!

beforeAll(async () => {
  library = await loadLibrary()
})
beforeEach(() => {
  at(1)
})

const add = (store: LocalStore, sessionId: string, name: string) => addFreeExercise(store, sessionId, pick(name))

/** Ruan setin tjetër të një ushtrimi, si ekrani i seancës. */
async function log(store: LocalStore, exerciseId: string, values: { weightKg?: number | null; reps?: number | null; seconds?: number | null } = {}) {
  const snapshot = (await sessionSnapshot(store))!
  const slot = snapshot.plan.slots.find((entry) => entry.exerciseId === exerciseId)!
  const done = snapshot.session!.sets.filter((set) => set.slotId === slot.slotId).length
  pass()
  return saveSet(store, { sessionId: snapshot.session!.id, slot, setNumber: done + 1, weightKg: 20, reps: 10, ...values })
}

/** Një stërvitje e lirë e mbyllur: ushtrimet me setet e tyre. */
async function freeWorkout(store: LocalStore, exercises: Record<string, { weightKg: number; reps: number }[]>) {
  const sessionId = await startFreeSession(store)
  for (const [name, sets] of Object.entries(exercises)) {
    const id = await add(store, sessionId, name)
    await setFreeSets(store, sessionId, id, sets.length)
    for (const set of sets) await log(store, id, set)
  }
  pass()
  await finishWorkout(store, sessionId)
  return sessionId
}

const slots = async (store: LocalStore) => (await sessionSnapshot(store))!.plan.slots

describe('seanca e lirë', () => {
  it('nis bosh, edhe pa asnjë program, dhe ushtrimet shtohen me 3 sete', async () => {
    const { store } = phone()
    const sessionId = await startFreeSession(store)
    const row = (await store.get('workout_sessions', sessionId))!
    expect(row).toMatchObject({ program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'in_progress', date: '2026-11-01' })
    expect((await sessionSnapshot(store))!).toMatchObject({ free: true, session: { id: sessionId, sets: [] }, plan: { slots: [], blockPosition: NO_BLOCK } })

    const curl = await add(store, sessionId, 'Barbell Curl')
    expect(await slots(store)).toMatchObject([{ slotId: freeSlotId(curl), exerciseId: curl, sets: 3, position: 0, target: { kind: 'reps', min: 8, max: 12 } }])
    // Asnjë peshë e njohur dhe asnjë peshë trupi: përdoruesi e zgjedh vetë.
    expect((await sessionWeights(store, (await sessionSnapshot(store))!)).get(freeSlotId(curl))).toMatchObject({ weightKg: null, proposal: { basis: { kind: 'choose' } } })
  })

  it('seti ruhet pa slot dhe kthehet te ushtrimi i tij; një prekje e dytë nuk e dyfishon', async () => {
    const { store } = phone()
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    const [slot] = await slots(store)
    const input = { sessionId, slot, setNumber: 1, weightKg: 25, reps: 12 }
    await saveSet(store, input)
    await saveSet(store, input)
    const rows = await store.where('set_logs', 'session_id', sessionId)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ slot_id: null, exercise_id: curl, set_number: 1 })
    expect((await sessionSnapshot(store))!.session!.sets).toMatchObject([{ slotId: slot.slotId, exerciseId: curl, weightKg: 25 }])
  })

  it('pesha dhe përsëritjet vijnë nga hera e fundit, edhe kur ajo ishte e programit', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    await startWorkout(store)
    const programme = (await trainingSnapshot(store))!
    const bench = programme.plan.slots.find((slot) => programme.exercises[slot.exerciseId].name === 'Bench Press')!
    for (const [index, set] of [
      { weightKg: 50, reps: 14 },
      { weightKg: 55, reps: 11 },
    ].entries()) {
      pass()
      await saveSet(store, { sessionId: programme.session!.id, slot: bench, setNumber: index + 1, ...set })
    }
    await finishWorkout(store, programme.session!.id)

    at(3)
    const sessionId = await startFreeSession(store, [{ exerciseId: bench.exerciseId, sets: 3 }])
    const snapshot = (await sessionSnapshot(store))!
    expect(snapshot.session!.id).toBe(sessionId)
    expect(snapshot.plan.slots[0].target).toMatchObject({ kind: 'reps', min: 14, max: 14 })
    expect((await sessionWeights(store, snapshot)).get(freeSlotId(bench.exerciseId))).toMatchObject({ weightKg: 50, weekKg: null, start: null })
  })

  it('pesha e trupit jep peshën e nisjes te një ushtrim pa histori (V212)', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, sex: 'male' })
    const sessionId = await startFreeSession(store)
    const bench = await add(store, sessionId, BENCH)
    const row = (await sessionWeights(store, (await sessionSnapshot(store))!)).get(freeSlotId(bench))!
    expect(row.weightKg).toBeNull()
    expect(row.start!.weightKg).toBeGreaterThan(0)
  })

  it('setet dhe ushtrimet shtohen, hiqen dhe lëvizin; setet e bëra ndjekin vendin e ri', async () => {
    const { store } = phone()
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    const press = await add(store, sessionId, BENCH)
    const plank = await add(store, sessionId, 'Plank')
    expect((await slots(store)).map((slot) => slot.target.kind)).toEqual(['reps', 'reps', 'timed'])
    await log(store, curl)
    await setFreeSets(store, sessionId, curl, 5)
    await setFreeSets(store, sessionId, press, 0)
    await moveFreeExercise(store, sessionId, curl, 1)
    expect((await slots(store)).map((slot) => [slot.exerciseId, slot.sets, slot.position])).toEqual([
      [press, 1, 0],
      [curl, 5, 1],
      [plank, 3, 2],
    ])
    expect((await store.where('set_logs', 'session_id', sessionId)).map((row) => row.position)).toEqual([1])

    await log(store, plank, { weightKg: null, reps: null, seconds: 40 })
    await removeFreeExercise(store, sessionId, curl)
    expect((await slots(store)).map((slot) => slot.exerciseId)).toEqual([press, plank])
    // Setet e ushtrimit të hequr fshihen: përndryshe lista do ta kthente.
    expect((await sessionSnapshot(store))!.session!.sets.map((set) => set.exerciseId)).toEqual([plank])
  })

  it('një set i hequr nga mesi i rinumëron të tjerët, dhe seti i ri nuk shkruhet mbi një të bërë', async () => {
    const { store } = phone()
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    const first = await log(store, curl, { weightKg: 20 })
    await log(store, curl, { weightKg: 25 })
    await log(store, curl, { weightKg: 30 })
    await removeFreeSet(store, first.id)
    expect((await sessionSnapshot(store))!.session!.sets.map((set) => [set.setNumber, set.weightKg])).toEqual([
      [1, 25],
      [2, 30],
    ])
    await log(store, curl, { weightKg: 35 })
    expect((await sessionSnapshot(store))!.session!.sets.map((set) => [set.setNumber, set.weightKg])).toEqual([
      [1, 25],
      [2, 30],
      [3, 35],
    ])
  })

  it('videot ndjekin setin e tyre kur një tjetër fshihet; e setit të fshirë mbetet te ushtrimi, pa set', async () => {
    const { db, store } = phone()
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    const film = async (setNumber: number) => {
      pass()
      return addFormVideo(store, db, { exerciseId: curl, sessionId, setNumber, date: '2026-11-01', data: new Uint8Array(8).buffer, type: 'video/mp4', durationS: 5 })
    }
    const seen = async () => Object.fromEntries((await exerciseVideos(store, curl)).map((video) => [video.id, [video.setNumber, video.set?.weightKg ?? null]]))
    const first = await log(store, curl, { weightKg: 31 })
    await log(store, curl, { weightKg: 32 })
    await log(store, curl, { weightKg: 33 })
    const [ofFirst, ofSecond, coming] = [await film(1), await film(2), await film(4)]

    await removeFreeSet(store, first.id)
    expect(await seen()).toEqual({ [ofFirst]: [null, null], [ofSecond]: [1, 32], [coming]: [3, null] })
    // Videoja e re e setit 2 nuk ia zë vendin asaj të një tjetri.
    const ofThird = await film(2)
    expect(await seen()).toEqual({ [ofFirst]: [null, null], [ofSecond]: [1, 32], [ofThird]: [2, 33], [coming]: [3, null] })

    pass()
    await finishWorkout(store, sessionId)
    expect(await seen()).toMatchObject({ [ofFirst]: [null, null], [ofSecond]: [1, 32], [ofThird]: [2, 33] })
  })

  it('ushtrimi i hequr dhe i shtuar sërish nuk i merr videot e seteve të fshira', async () => {
    const { db, store } = phone()
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    await log(store, curl, { weightKg: 31 })
    const id = await addFormVideo(store, db, { exerciseId: curl, sessionId, setNumber: 1, date: '2026-11-01', data: new Uint8Array(8).buffer, type: 'video/mp4', durationS: 5 })
    await removeFreeExercise(store, sessionId, curl)
    await add(store, sessionId, 'Barbell Curl')
    await log(store, curl, { weightKg: 40 })
    expect((await exerciseVideos(store, curl)).map((video) => [video.id, video.setNumber, video.set])).toEqual([[id, null, null]])
  })

  it('app-i i vrarë: lista mbetet; telefoni i dytë sheh ushtrimet me sete dhe vazhdon seancën', async () => {
    const remote = createFakeRemote()
    const a = phone(remote)
    const b = phone(remote)
    const sessionId = await startFreeSession(a.store)
    const curl = await add(a.store, sessionId, 'Barbell Curl')
    const press = await add(a.store, sessionId, BENCH)
    await log(a.store, curl)
    // I njëjti telefon, app-i i rinisur: një store i ri mbi të njëjtën bazë.
    const again = createLocalStore(a.db, { userId: () => USER, now: () => clock })
    expect((await slots(again)).map((slot) => slot.exerciseId)).toEqual([curl, press])

    await a.sync.run()
    await b.sync.run()
    expect(await openSessionStrip(b.store)).toMatchObject({ id: sessionId })
    expect((await slots(b.store)).map((slot) => [slot.exerciseId, slot.sets])).toEqual([[curl, 3]])
    await log(b.store, curl, { weightKg: 30 })
    await b.sync.run()
    await a.sync.run()
    expect((await sessionSnapshot(a.store))!.session!.sets.map((set) => set.weightKg)).toEqual([20, 30])
    expect((await slots(a.store)).map((slot) => slot.exerciseId)).toEqual([curl, press])
  })
})

describe('mbyllja', () => {
  it('nuk e lëviz treguesin, ka emrin nga muskujt dhe krahasohet me asnjë stërvitje tjetër', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const before = (await trainingSnapshot(store))!.pointer
    await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 20, reps: 10 }] })
    at(2)
    const id = await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 25, reps: 10 }, { weightKg: 25, reps: 9 }], 'Side Lateral Raise': [{ weightKg: 8, reps: 12 }] })
    expect((await trainingSnapshot(store))!.pointer).toEqual(before)
    expect((await store.get('workout_sessions', id))!.status).toBe('completed')
    const summary = (await sessionSummary(store, id))!
    expect(summary).toMatchObject({ free: true, dayNumber: 0, template: null, workSets: 3, load: { volumeKg: 571, previousKg: null, reference: null } })
    expect(freeThemes(summary.dayName)).toEqual(['arms', 'shoulders'])
    // Rekordi kundrejt stërvitjes së lirë të mëparshme.
    expect(summary.records.map((record) => record.exerciseName)).toEqual(['Barbell Curl'])
    expect(await sessionSnapshot(store)).toMatchObject({ session: null, programName: expect.any(String) })
  })

  it('mbyllet edhe pa program aktiv', async () => {
    const { store } = phone()
    const id = await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 20, reps: 10 }] })
    expect((await store.get('workout_sessions', id))).toMatchObject({ status: 'completed', ended_at: clock.toISOString() })
    expect(await sessionSnapshot(store)).toBeNull()
  })

  it('e harruar mbyllet vetë te seti i fundit (V97a), pa e lëvizur treguesin; pa sete fshihet nga pamja', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const before = (await trainingSnapshot(store))!.pointer
    const sessionId = await startFreeSession(store)
    const curl = await add(store, sessionId, 'Barbell Curl')
    await log(store, curl)
    const last = clock.toISOString()
    pass(13 * 60)
    await closeForgottenSessions(store)
    expect((await store.get('workout_sessions', sessionId))).toMatchObject({ status: 'completed', ended_at: last })
    expect((await trainingSnapshot(store))!.pointer).toEqual(before)

    const empty = await startFreeSession(store)
    expect(await openSessionStrip(store)).toMatchObject({ id: empty })
    pass(13 * 60)
    await closeForgottenSessions(store)
    expect((await store.get('workout_sessions', empty))!.status).toBe('in_progress')
    expect(await openSessionStrip(store)).toBeNull()
    expect((await liveSessions(store, await store.all('workout_sessions'))).map((row) => row.id)).toEqual([sessionId])
    // "Nis bosh" e merr të njëjtin rresht me orë të re, që boshet të mos shtohen.
    expect(await startFreeSession(store)).toBe(empty)
    expect((await store.get('workout_sessions', empty))!.started_at).toBe(clock.toISOString())
  })

  it('"Hiqe" anulon një stërvitje pa sete, pa e fshirë rreshtin (V264b)', async () => {
    const { store } = phone()
    const sessionId = await startFreeSession(store)
    await add(store, sessionId, 'Barbell Curl')
    await discardFreeSession(store, sessionId)
    expect(await sessionSnapshot(store)).toBeNull()
    expect((await store.all('workout_sessions')).map((row) => row.id)).toEqual([sessionId])
    const next = await startFreeSession(store)
    const curl = await add(store, next, 'Barbell Curl')
    await log(store, curl)
    // Me sete nuk hiqet: mbyllet, dhe fshihet nga Historiku si çdo stërvitje.
    await discardFreeSession(store, next)
    expect((await sessionSnapshot(store))!.session!.id).toBe(next)
  })
})

describe('programi dhe e lira nuk rrinë bashkë të hapura (V231e)', () => {
  async function programmeWithSet(store: LocalStore) {
    await completeOnboarding(store, profile, () => clock)
    await startWorkout(store)
    const snapshot = (await trainingSnapshot(store))!
    pass()
    await saveSet(store, { sessionId: snapshot.session!.id, slot: snapshot.plan.slots[0], setNumber: 1, weightKg: 50, reps: 10 })
    return snapshot
  }

  it('nisja e së lirës pyet për seancën e programit; "Mbylle dhe nis" e mbyll dhe treguesi kalon', async () => {
    const { store } = phone()
    const programme = await programmeWithSet(store)
    const lastSet = clock.toISOString()
    pass(20)
    expect(await openBefore(store, 'free')).toMatchObject({ id: programme.session!.id, free: false, sets: 1, dayName: programme.plan.dayName })
    await closeBefore(store, programme.session!.id)
    expect((await store.get('workout_sessions', programme.session!.id))).toMatchObject({ status: 'completed', ended_at: lastSet })
    expect((await trainingSnapshot(store))!.pointer.dayId).not.toBe(programme.pointer.dayId)
    expect(await openBefore(store, 'free')).toBeNull()
  })

  it('nisja e programit pyet për të lirën me sete ose me ushtrime të zgjedhura, jo për një bosh', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const before = (await trainingSnapshot(store))!.pointer
    const sessionId = await startFreeSession(store)
    expect(await openBefore(store, 'programme')).toBeNull()
    const curl = await add(store, sessionId, 'Barbell Curl')
    expect(await openBefore(store, 'programme')).toMatchObject({ id: sessionId, free: true, sets: 0 })
    await log(store, curl)
    expect(await openBefore(store, 'programme')).toMatchObject({ id: sessionId, free: true, sets: 1 })
    // Edhe një e lirë tjetër pyet për atë që është hapur.
    expect(await openBefore(store, 'free')).toMatchObject({ id: sessionId, free: true })
    await closeBefore(store, sessionId)
    expect((await store.get('workout_sessions', sessionId))!.status).toBe('completed')
    expect((await trainingSnapshot(store))!.pointer).toEqual(before)
    const started = await startWorkout(store)
    expect((await sessionSnapshot(store))!.session!.id).toBe(started)
  })

  it('ajo pa sete ia lë vendin tjetrës pa pyetur', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const programme = await startWorkout(store)
    pass()
    expect(await openBefore(store, 'free')).toBeNull()
    const free = await startFreeSession(store)
    expect((await sessionSnapshot(store))!.session!.id).toBe(free)
    expect((await trainingSnapshot(store))!.session).toBeNull()
    pass()
    expect(await startWorkout(store)).toBe(programme)
    expect((await sessionSnapshot(store))!.session!.id).toBe(programme)
    expect((await openSessionStrip(store))!.id).toBe(programme)
  })

  it('dy telefona: del ajo me sete; pas mbylljes së saj del tjetra', async () => {
    const { store } = phone()
    const programme = await programmeWithSet(store)
    pass()
    const free = await startFreeSession(store)
    expect((await sessionSnapshot(store))!.session!.id).toBe(programme.session!.id)
    const curl = await add(store, free, 'Barbell Curl')
    const [slot] = [{ slotId: freeSlotId(curl), exerciseId: curl, position: 0 }]
    pass()
    await saveSet(store, { sessionId: free, slot, setNumber: 1, weightKg: 20, reps: 10 })
    expect((await sessionSnapshot(store))!.session!.id).toBe(free)
    await finishWorkout(store, free)
    expect((await sessionSnapshot(store))!.session!.id).toBe(programme.session!.id)
  })

  it('ndërrimi i programit nuk e prek të lirën e hapur', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const sessionId = await startFreeSession(store)
    await log(store, await add(store, sessionId, 'Barbell Curl'))
    await startTemplate(store, 'full_body_3', NAMES)
    expect((await store.get('workout_sessions', sessionId))!.status).toBe('in_progress')
  })
})

describe('"Përsërite"', () => {
  it('stërvitjet e lira të bëra, më e reja e para, një herë për të njëjtat ushtrime', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const arms = await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 20, reps: 10 }] })
    at(3)
    const chest = await freeWorkout(store, { [BENCH]: [{ weightKg: 50, reps: 10 }, { weightKg: 50, reps: 9 }], 'Barbell Curl': [{ weightKg: 20, reps: 10 }] })
    at(5)
    const armsAgain = await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 22.5, reps: 10 }, { weightKg: 22.5, reps: 8 }] })
    const list = await freeWorkouts(store)
    expect(list.map((entry) => [entry.id, entry.date, entry.exercises.map((exercise) => exercise.sets)])).toEqual([
      [armsAgain, '2026-11-05', [2]],
      [chest, '2026-11-03', [2, 1]],
    ])
    expect(list.map((entry) => entry.id)).not.toContain(arms)
    expect(freeThemes(list[1].dayName)).toEqual(['chest', 'arms'])

    at(7)
    await startFreeSession(store, list[1].exercises)
    expect((await slots(store)).map((slot) => [slot.sets, slot.target])).toMatchObject([
      [2, { min: 10 }],
      [1, { min: 10 }],
    ])
  })
})

describe('historia', () => {
  it('setet e stërvitjes së lirë nuk janë të asnjë blloku, dhe hyjnë te rikuperimi', async () => {
    const { store } = phone()
    await completeOnboarding(store, profile, () => clock)
    const id = await freeWorkout(store, { 'Barbell Curl': [{ weightKg: 20, reps: 10 }] })
    const history = await trainingHistory(store)
    expect(history.sets).toMatchObject([{ sessionId: id, slotId: null, blockPosition: NO_BLOCK, blockName: '', template: null }])
    expect(history.sets[0].blockId).toBeUndefined()
    expect(history.worked).toHaveLength(1)
    expect(history.worked[0].primaryKeys).toContain('biceps_brachii')
  })
})
