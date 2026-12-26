import { planSession } from '@/program/engine'
import { loadLibrary } from '@/program/library'
import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import type { Draft } from '../../supabase/functions/program-import/shared'
import { buildProgram, matchExercises, previewDays } from '@/program/pdf-import'
import { createDatabase, type LocalDatabase } from './db'
import { sessionsOfDay } from './nutrition'
import { knownExercises, saveImportedDraft } from './pdf-import'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { programmeMap } from './programme-map'
import { addDay, editSlot, programEditor, programList, setRule, setSlotExercise, type TemplateNames } from './program-editor'
import { startProgramme, startTemplate } from './program-start'
import { reminderInput } from './reminders'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { todayView } from './today'
import {
  closeForgottenSessions,
  finishWorkout,
  openBeforeSwitch,
  openSessionStrip,
  programModel,
  programView,
  replaceExerciseForBlock,
  restartProgram,
  restoreSkipped,
  saveSet,
  sessionForNext,
  skipWorkout,
  startWorkout,
  trainingHistory,
  trainingSnapshot,
  workoutRecord,
} from './training'
import { weekGoalsView } from './weekly-goals'
import { workoutKey } from './lighter-day'

// Kontrolli i dytë i Valës 24 (T2): ndërrimi i programit, "Ktheje", "u stërvit sot" dhe ushtrimet me kohë.
// Shortcut to Size, e hënë, e martë, e enjte dhe e premte; nëntor 2026: e hënë 2, e premte 6.

const USER = '11111111-1111-4111-8111-111111111111'
const NAMES = { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as unknown as TemplateNames
const BASE = { blockId: null, week: null }
const at = (day: number, hours = 10, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(2, 9)
const advance = (minutes = 1) => (clock = new Date(clock.getTime() + minutes * 60_000))

beforeEach(() => {
  clock = at(2, 9)
})

interface Phone {
  db: LocalDatabase
  store: LocalStore
  sync: ReturnType<typeof createSync>
}

function phone(remote: FakeRemote = createFakeRemote()): Phone {
  const db = createDatabase(`session-days-${crypto.randomUUID()}`)
  const userId = () => USER
  const now = () => clock
  return { db, store: createLocalStore(db, { userId, now }), sync: createSync({ db, remote, userId, now }) }
}

const onboard = (store: LocalStore) =>
  completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)

async function solo() {
  const { store } = phone()
  await onboard(store)
  return store
}

const sts = async (store: LocalStore) => (await programList(store)).find((program) => program.name === 'Shortcut to Size')!.id
const pointer = async (store: LocalStore) => (await programView(store))!.pointer

async function addSet(store: LocalStore, sessionId: string, setNumber = 1) {
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber, weightKg: 50, reps: 10 })
}

/** Seti i ruajtur te telefoni B, pa e parë se ç'ndodhi me programin ndërkohë. */
async function lateSets(store: LocalStore, sessionId: string, slot: { slotId: string; exerciseId: string; position: number }) {
  for (const setNumber of [1, 2, 3]) {
    advance()
    await saveSet(store, { sessionId, slot, setNumber, weightKg: 50, reps: 10 })
  }
}

async function sync(device: Phone) {
  expect(await device.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
}

const openSessions = async (store: LocalStore, key: string) =>
  (await store.all('workout_sessions')).filter((row) => row.status === 'in_progress' && workoutKey({ blockId: String(row.block_id), week: Number(row.week), dayId: String(row.day_id) }) === key)

describe.each(['A', 'B'] as const)('gjetja 13: seanca bosh dhe ndërrimi i programit, sinkronizon i pari %s', (first) => {
  it('setet e telefonit tjetër mbeten në histori', async () => {
    const remote = createFakeRemote()
    const [a, b] = [phone(remote), phone(remote)]
    await onboard(a.store)
    const old = await sts(a.store)
    const id = await startWorkout(b.store).catch(async () => {
      await sync(a)
      await sync(b)
      return startWorkout(b.store)
    })
    const [slot] = (await trainingSnapshot(b.store))!.plan.slots
    await sync(b)
    await sync(a)
    advance()
    await lateSets(b.store, id, slot)

    await startTemplate(a.store, 'full_body_3', NAMES)
    expect(await openSessionStrip(a.store)).toBeNull()
    expect((await trainingSnapshot(a.store))!.session).toBeNull()
    for (const device of first === 'A' ? [a, b, a] : [b, a, b]) await sync(device)

    clock = at(3, 12)
    await closeForgottenSessions(a.store)
    expect(await a.store.get('workout_sessions', id)).toMatchObject({ status: 'completed', program_id: old })
    expect((await trainingHistory(a.store)).sets).toHaveLength(3)
    expect(await a.store.all('set_logs')).toHaveLength(3)
  })
})

describe('gjetja 13: seanca bosh e lënë nuk prek asgjë', () => {
  it('fleta nuk e përmend; ditët, rikujtuesit dhe ushqimi nuk e shohin; kthimi e vazhdon me orë të re', async () => {
    const store = await solo()
    const old = await sts(store)
    const id = await startWorkout(store)
    expect(await openBeforeSwitch(store, null)).toBeNull()
    await startTemplate(store, 'full_body_3', NAMES)
    expect(await store.get('workout_sessions', id)).toMatchObject({ status: 'in_progress' })
    expect((await todayView(store)).mode).toBe('train')
    expect(await sessionsOfDay(store, '2026-11-02')).toEqual([])
    // Pas stërvitjes së programit të ri, dita është e mbyllur edhe për rikujtuesit.
    advance()
    const other = await startWorkout(store)
    await addSet(store, other)
    await finishWorkout(store, other)
    expect((await reminderInput(store, clock)).closedDates).toContain('2026-11-02')

    clock = at(9, 9)
    await startProgramme(store, old)
    expect(await sessionForNext(store, '2026-11-09')).toBe(id)
    expect(await store.get('workout_sessions', id)).toMatchObject({ date: '2026-11-09' })
  })

  it('pas kthimit javë më vonë, "Mirë se u ktheve" matet nga sot, jo nga data e seancës bosh', async () => {
    const store = await solo()
    const old = await sts(store)
    const first = await startWorkout(store)
    await addSet(store, first)
    await finishWorkout(store, first)
    clock = at(3, 9)
    await startWorkout(store)
    await startTemplate(store, 'full_body_3', NAMES)
    clock = at(20, 9)
    await startProgramme(store, old)
    expect((await todayView(store)).mode).toBe('train')
    expect((await todayView(store)).welcomeBack).not.toBeNull()
  })
})

/** Fillohet, sinkronizohet bosh, kapërcehet dhe kthehet te A; setet e B vijnë më vonë. */
describe.each(['A', 'B'] as const)('"Ktheje" dhe seanca bosh që e mban telefoni tjetër, sinkronizon i pari %s', (first) => {
  async function twoPhones() {
    const remote = createFakeRemote()
    const [a, b] = [phone(remote), phone(remote)]
    await onboard(a.store)
    await sync(a)
    await sync(b)
    return { a, b }
  }
  const both = async (a: Phone, b: Phone) => {
    for (const device of first === 'A' ? [a, b, a] : [b, a, b]) await sync(device)
  }

  it('kapërcimi i seancës bosh dhe "Ktheje": setet nuk humbin, dhe ka një seancë', async () => {
    const { a, b } = await twoPhones()
    const id = await startWorkout(b.store)
    const [slot] = (await trainingSnapshot(b.store))!.plan.slots
    const place = await pointer(b.store)
    await sync(b)
    await sync(a)
    await lateSets(b.store, id, slot)

    advance()
    await skipWorkout(a.store)
    advance()
    expect(await restoreSkipped(a.store, (await workoutRecord(a.store, place))!.sessionId!)).toBe(true)
    const today = await todayView(a.store)
    expect(today.mode).toBe('train')
    expect(today.skipped).toBeNull()
    await both(a, b)

    expect(await startWorkout(a.store)).toBe(id)
    expect(await a.store.all('set_logs')).toHaveLength(3)
    expect(await openSessions(a.store, workoutKey(place))).toHaveLength(1)
  })

  it('"Ktheje" e një stërvitjeje më të hershme me seancën bosh të radhës të hapur: ajo nuk fshihet', async () => {
    const { a, b } = await twoPhones()
    const place = await pointer(a.store)
    await skipWorkout(a.store)
    await sync(a)
    await sync(b)
    const id = await startWorkout(b.store)
    const [slot] = (await trainingSnapshot(b.store))!.plan.slots
    const next = await pointer(b.store)
    await sync(b)
    await sync(a)
    await lateSets(b.store, id, slot)

    advance()
    expect(await restoreSkipped(a.store, (await workoutRecord(a.store, place))!.sessionId!)).toBe(true)
    await both(a, b)
    expect((await a.store.get('workout_sessions', id))!.status).toBe('in_progress')
    expect(await a.store.where('set_logs', 'session_id', id)).toHaveLength(3)
    expect(await openSessions(a.store, workoutKey(next))).toHaveLength(1)
  })
})

describe('"Ktheje" e seancës së nisur pa sete', () => {
  it('pastaj "Ktheje" e një më të hershmeje: e dyta nuk mbetet "e kapërcyer"', async () => {
    const store = await solo()
    const first = await pointer(store)
    await skipWorkout(store)
    const second = await pointer(store)
    advance()
    await startWorkout(store)
    await skipWorkout(store)
    advance()
    await restoreSkipped(store, (await workoutRecord(store, second))!.sessionId!)
    advance()
    await restoreSkipped(store, (await workoutRecord(store, first))!.sessionId!)
    const view = (await programView(store))!
    expect(view.overview.weeks[0].days.map((day) => day.status).slice(0, 2)).toEqual(['next', 'upcoming'])
  })
})

describe('gjetja 8: "u stërvit sot" është e njëjta kudo', () => {
  const dates = async (store: LocalStore) => {
    const today = (await todayView(store)).nextDate
    const home = (await activeProgramHome(store, store.now()))!
    const map = (await programmeMap(store, store.now()))!
    const first = map.phases.flatMap((phase) => phase.weeks).flatMap((week) => week.days).find((day) => day.status === 'next')!
    return { today, home: home.days.find((day) => day.status === 'next')!.date, map: first.date }
  }
  const key = (date: unknown) => (date instanceof Date ? date.toLocaleDateString('sv') : date)

  it('ndërrimi i programit me një seancë me sete: Sot, Programi dhe harta japin nesër', async () => {
    const store = await solo()
    const id = await startWorkout(store)
    await addSet(store, id)
    advance()
    // Ditët e dhëna, që "nesër" të jetë ditë stërvitjeje (V224a do të merrte të mërkurën).
    await startTemplate(store, 'full_body_3', NAMES, [1, 2, 4])
    const found = await dates(store)
    expect([key(found.today), key(found.home), key(found.map)]).toEqual(['2026-11-03', '2026-11-03', '2026-11-03'])
    expect((await reminderInput(store, clock)).closedDates).toContain('2026-11-02')
  })

  it('kapërcimi i fundit dhe rinisja po sot: Programi e ofron sot si Sot, dhe rikujtuesi nuk heshtet', async () => {
    const store = await solo()
    for (let workout = 0; workout < 13 * 4; workout++) await skipWorkout(store)
    const faza1 = (await trainingSnapshot(store))!.blocks.find((block) => block.position === 1)!.id
    advance()
    await restartProgram(store, faza1)
    expect((await todayView(store)).mode).toBe('train')
    const found = await dates(store)
    expect([key(found.home), key(found.map)]).toEqual(['2026-11-02', '2026-11-02'])
    expect((await reminderInput(store, clock)).closedDates).not.toContain('2026-11-02')
    expect((await weekGoalsView(store))!.training.days.find((day) => day.today)!.state).not.toBe('skipped')
  })
})

describe('gjetjet 9 dhe 17: fleta thotë javën ku ndalon vërtet', () => {
  it('me një stërvitje të kthyer, java e mbyllur kapërcehet', async () => {
    const store = await solo()
    const view = (await programView(store))!
    const faza1 = view.overview.weeks[1]
    // Java 0 bëhet, përveç ditës së fundit; Java 1 e Fazës 1 bëhet e tëra, dhe dita e fundit e Javës 0 kthehet.
    for (let workout = 0; workout < 3; workout++) await skipWorkout(store)
    const back = await pointer(store)
    await skipWorkout(store)
    for (let workout = 0; workout < 4; workout++) {
      advance(24 * 60)
      const id = await startWorkout(store)
      await addSet(store, id)
      await finishWorkout(store, id)
    }
    advance(24 * 60)
    await restoreSkipped(store, (await workoutRecord(store, back))!.sessionId!)
    const id = await startWorkout(store)
    await addSet(store, id)
    expect((await openBeforeSwitch(store, null))!.stops).toMatchObject({ blockName: faza1.blockName, week: 2 })
  })
})

describe.each(['A', 'B'] as const)('gjetja 16: "Ktheje" e humbur në bashkim, sinkronizon i pari %s', (first) => {
  it('stërvitja mund të kthehet përsëri', async () => {
    const remote = createFakeRemote()
    const [a, b] = [phone(remote), phone(remote)]
    await onboard(a.store)
    for (let workout = 0; workout < 3; workout++) await skipWorkout(a.store)
    const place = await pointer(a.store)
    await skipWorkout(a.store)
    await sync(a)
    await sync(b)
    advance()
    await restoreSkipped(a.store, (await workoutRecord(a.store, place))!.sessionId!)
    advance(5)
    const id = await startWorkout(b.store)
    await addSet(b.store, id)
    await finishWorkout(b.store, id)
    for (const device of first === 'A' ? [a, b, a] : [b, a, b]) await sync(device)

    if (workoutKey(await pointer(a.store)) !== workoutKey(place)) {
      const record = await workoutRecord(a.store, place)
      expect(record).toMatchObject({ status: 'skipped', canRestore: true })
      advance()
      expect(await restoreSkipped(a.store, record!.sessionId ?? place)).toBe(true)
    }
    expect(workoutKey(await pointer(a.store))).toBe(workoutKey(place))
  })
})

describe('gjetja 16: ç\'nuk kthehet', () => {
  it('e bëra, dhe stërvitjet para blloku nga u rinis programi', async () => {
    const store = await solo()
    const zero = await pointer(store)
    for (let workout = 0; workout < 13 * 4; workout++) await skipWorkout(store)
    const faza1 = (await trainingSnapshot(store))!.blocks.find((block) => block.position === 1)!.id
    await restartProgram(store, faza1)
    const done = await pointer(store)
    const id = await startWorkout(store)
    await addSet(store, id)
    await finishWorkout(store, id)
    expect(await workoutRecord(store, zero)).toBeNull()
    expect(await workoutRecord(store, done)).toMatchObject({ status: 'completed' })
    expect(await restoreSkipped(store, zero)).toBe(false)
    expect(await restoreSkipped(store, done)).toBe(false)
  })
})

describe('gjetja 18: kthimi nuk ndryshon ditët e kaluara', () => {
  it('rreshtat e kapërcyer marrin datën e kapërcimit, jo dje', async () => {
    const store = await solo()
    const one = await pointer(store)
    await skipWorkout(store)
    const two = await pointer(store)
    const started = await startWorkout(store)
    await addSet(store, started)
    await skipWorkout(store)
    clock = at(4, 9)
    await restoreSkipped(store, (await workoutRecord(store, one))!.sessionId!)
    await restoreSkipped(store, (await workoutRecord(store, two))!.sessionId!)
    const skipped = (await store.all('workout_sessions')).filter((row) => row.status === 'skipped')
    expect(skipped.map((row) => row.date)).toEqual(['2026-11-02'])
  })
})

describe('gjetja 14: PDF-ja me sekonda nuk e kthen ushtrimin me përsëritje në ushtrim me kohë', () => {
  it('Crunches 30 s', async () => {
    const store = await solo()
    const draft: Draft = {
      found: true,
      name: 'Barku',
      pages: 1,
      blocks: [{ name: 'Blloku 1', weeks: 1 }],
      plans: [{ weeks: [{ reps_min: -1, reps_max: -1, to_failure: false, seconds: 30, rir_min: -1, rir_max: -1, last_set: 'none' }] }],
      exercises: [{ pdf_name: 'Crunches', page: 1, match: 'Crunches', alternative: '', sure: true, equipment: 'bodyweight', muscles: ['abdominals'], timed: true }],
      days: [{ name: 'Dita 1', slots: [{ exercise: 0, sets: 3, rest_seconds: 60, plan: 0, blocks: [], weeks: [] }] }],
    }
    const library = await loadLibrary()
    const { own } = await knownExercises(store, library)
    const { choices, questions } = matchExercises(draft, { own, library })
    const picked = choices.map((choice, index) => choice ?? questions.find((question) => question.index === index)!.suggestion!)
    const before = (await store.all('exercises')).filter((row) => row.tracking === 'bodyweight_reps').length
    const programId = await saveImportedDraft(store, buildProgram(draft, picked))
    expect((await store.all('exercises')).filter((row) => row.tracking === 'bodyweight_reps')).toHaveLength(before)
    const { engine } = (await programModel(store, programId))!
    const plan = planSession(engine, { run: 1, blockId: engine.blocks[0].id, week: 1, dayId: engine.days[0].id, completed: false })
    // Seanca e regjistron me përsëritje; sekondat mbeten te receta.
    expect(plan.slots[0].target).toMatchObject({ kind: 'reps', min: 8, max: 12 })
  })
})

describe('gjetja 15: pa asnjë ushtrim me kohë, sloti s\'ka sekonda', () => {
  const entry = async (id: string) => (await loadLibrary()).find((candidate) => candidate.id === id)!

  async function plank() {
    const store = await solo()
    const programId = await sts(store)
    const model = (await programModel(store, programId))!
    const slot = model.engine.slots.find((candidate) => model.exercises[candidate.exerciseId].name === 'Plank')!
    const kinds = async () => {
      const view = (await programEditor(store, programId))!
      return view.blocks.flatMap((block) =>
        Array.from({ length: block.weeks }, (_, index) =>
          planSession(view.engine, { run: 1, blockId: block.id, week: index + 1, dayId: slot.dayId, completed: false }).slots.find((candidate) => candidate.slotId === slot.id)!.target.kind,
        ),
      )
    }
    const own = async () => (await store.where('slot_prescriptions', 'slot_id', slot.id)).filter((row) => row.exercise_id)
    return { store, programId, slot, kinds, own }
  }

  it('Plank për gjithë programin, pastaj javët me "Një javë"', async () => {
    const { store, slot, kinds, own } = await plank()
    const before = await kinds()
    await setSlotExercise(store, slot.id, BASE, await entry('Russian_Twist'))
    for (const row of await own()) await setSlotExercise(store, slot.id, { blockId: row.block_id as string | null, week: row.week as number | null }, await entry('Crunches'))
    expect(await kinds()).not.toContain('timed')
    await setSlotExercise(store, slot.id, BASE, await entry('Plank'))
    expect((await kinds())[0]).toBe(before[0])
  })

  it('javët e para, pastaj gjithë programi (drejtimi tjetër)', async () => {
    const { store, slot, kinds, own } = await plank()
    for (const row of await own()) await setSlotExercise(store, slot.id, { blockId: row.block_id as string | null, week: row.week as number | null }, await entry('Crunches'))
    await setSlotExercise(store, slot.id, BASE, await entry('Russian_Twist'))
    expect(await kinds()).not.toContain('timed')
  })

  it('"Hiq rregullin" i javëve me Side Plank', async () => {
    const { store, slot, kinds, own } = await plank()
    await setSlotExercise(store, slot.id, BASE, await entry('Russian_Twist'))
    for (const row of await own()) await setRule(store, slot.id, { blockId: row.block_id as string | null, week: row.week as number | null }, { exerciseId: null })
    expect(await kinds()).not.toContain('timed')
  })

  it('"Për gjithë fazën" nga seanca', async () => {
    const { store, programId, slot, kinds } = await plank()
    const { engine } = (await programModel(store, programId))!
    const crunch = (await entry('Crunches'))!
    for (const block of engine.blocks) {
      for (let week = 1; week <= block.weeks; week++) {
        const plan = planSession(engine, { run: 1, blockId: block.id, week, dayId: slot.dayId, completed: false })
        await replaceExerciseForBlock(store, { plan, slotId: slot.id, library: crunch })
      }
    }
    expect(await kinds()).not.toContain('timed')
  })

  it('një recetë "Kohë" e vënë vetë nuk preket nga një ndërrim mes ushtrimeve me përsëritje', async () => {
    const { store, slot } = await plank()
    await setSlotExercise(store, slot.id, BASE, await entry('Russian_Twist'))
    await setSlotExercise(store, slot.id, BASE, await entry('Crunches'))
    await editSlot(store, slot.id, BASE, { prescription: { type: 'timed', seconds: 20 } })
    await setSlotExercise(store, slot.id, BASE, await entry('Russian_Twist'))
    const rows = await store.where('slot_prescriptions', 'slot_id', slot.id)
    expect(rows.some((row) => (row.prescription as { type?: string; seconds?: number } | null)?.seconds === 20)).toBe(true)
  })
})

describe('seanca bosh e lënë nuk quhet më e hapur', () => {
  it('pas "Ktheje" dhe stërvitjes së parë, Sot thotë "E bërë" dhe e dyta merr datën kur bëhet', async () => {
    const store = await solo()
    const one = await pointer(store)
    await skipWorkout(store)
    clock = at(3, 18)
    const two = await startWorkout(store)
    advance()
    await restoreSkipped(store, (await workoutRecord(store, one))!.sessionId!)
    const id = await startWorkout(store)
    await addSet(store, id)
    advance(45)
    await finishWorkout(store, id)

    expect((await todayView(store)).mode).toBe('done')
    expect(await openSessionStrip(store)).toBeNull()
    expect((await reminderInput(store, clock)).closedDates).toContain('2026-11-03')

    clock = at(4, 7)
    expect((await todayView(store)).mode).not.toBe('session')
    expect(await openSessionStrip(store)).toBeNull()
    expect(await startWorkout(store)).toBe(two)
    expect(await store.get('workout_sessions', two)).toMatchObject({ date: '2026-11-04', started_at: clock.toISOString() })
    expect(await openSessionStrip(store)).toMatchObject({ id: two })
  })

  it('kapërcimi i një seance të lënë e shënon me datën e sotme, pa seancë të dytë', async () => {
    const store = await solo()
    const old = await sts(store)
    const id = await startWorkout(store)
    await startTemplate(store, 'full_body_3', NAMES)
    clock = at(20, 9)
    await startProgramme(store, old)
    await skipWorkout(store)
    expect(await store.get('workout_sessions', id)).toMatchObject({ status: 'skipped', date: '2026-11-20' })
    expect((await store.all('workout_sessions')).length).toBe(1)
  })

  it('kthimi te programi 19 ditë më vonë, në ditë pushimi: pa rrip dhe pa "Vazhdo"', async () => {
    const store = await solo()
    const old = await sts(store)
    await startWorkout(store)
    await startTemplate(store, 'full_body_3', NAMES)
    clock = at(21, 9)
    await startProgramme(store, old)
    expect((await todayView(store)).mode).toBe('rest')
    expect(await openSessionStrip(store)).toBeNull()
  })
})

describe('"Ktheje" e një dite të shtuar më vonë', () => {
  it('pas saj treguesi kthehet aty ku ishte, jo te dita e re e çdo jave', async () => {
    const store = await solo()
    for (let workout = 0; workout < 12; workout++) await skipWorkout(store)
    const before = await pointer(store)
    await addDay(store, await sts(store), 'Krahët')
    const { engine } = (await programModel(store, await sts(store)))!
    const added = [...engine.days].sort((a, b) => a.position - b.position).at(-1)!
    const place = { blockId: [...engine.blocks].sort((a, b) => a.position - b.position)[0].id, week: 1, dayId: added.id }
    expect(await restoreSkipped(store, place)).toBe(true)
    await skipWorkout(store)
    expect(await pointer(store)).toEqual(before)
  })
})

describe('sekondat e PDF-së për një ushtrim të bibliotekës me përsëritje', () => {
  const draft = (name: string): Draft => ({
    found: true,
    name: 'Barku',
    pages: 1,
    blocks: [{ name: 'Blloku 1', weeks: 1 }],
    plans: [{ weeks: [{ reps_min: -1, reps_max: -1, to_failure: false, seconds: 30, rir_min: -1, rir_max: -1, last_set: 'none' }] }],
    exercises: [{ pdf_name: name, page: 1, match: name, alternative: '', sure: true, equipment: 'bodyweight', muscles: ['abdominals'], timed: true }],
    days: [{ name: 'Dita 1', slots: [{ exercise: 0, sets: 3, rest_seconds: 60, plan: 0, blocks: [], weeks: [] }] }],
  })

  it.each(['Crunches', 'Russian Twist'])('%s 30 s ruhet me përsëritje, dhe sekondat mbahen te receta', async (name) => {
    const store = await solo()
    const library = await loadLibrary()
    const { own } = await knownExercises(store, library)
    const { choices, questions } = matchExercises(draft(name), { own, library })
    const picked = choices.map((choice, index) => choice ?? questions.find((question) => question.index === index)!.suggestion!)
    const imported = buildProgram(draft(name), picked)
    expect(previewDays(draft(name), picked)[0].slots[0].prescription).toMatchObject({ type: 'rir', holdSeconds: 30 })
    const programId = await saveImportedDraft(store, imported)
    const { engine, exercises } = (await programModel(store, programId))!
    const plan = planSession(engine, { run: 1, blockId: engine.blocks[0].id, week: 1, dayId: engine.days[0].id, completed: false })
    expect(exercises[plan.slots[0].exerciseId].tracking).toBe('bodyweight_reps')
    expect(plan.slots[0].target).toMatchObject({ kind: 'reps', min: 8, max: 12 })
  })
})
