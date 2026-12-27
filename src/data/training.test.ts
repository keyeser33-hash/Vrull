import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { createDatabase } from './db'
import { i18nFor } from '@/i18n'
import { widgetSnapshot } from '@/widget/widget-data'
import { plannedWorkout } from './day-detail'
import { completeOnboarding } from './profile'
import { reminderInput } from './reminders'
import { startTemplate } from './program-start'
import { createLocalStore } from './store'
import {
  AUTO_CLOSED_KEY,
  doneTodayMinutes,
  closeForgottenSessions,
  ensureShortcutToSize,
  exerciseFromLibrary,
  finishWorkout,
  replaceExerciseForBlock,
  restartProgram,
  restoreSkipped,
  saveSet,
  sessionSummary,
  skippedToday,
  skipWorkout,
  startWorkout,
  switchProgram,
  swapExerciseToday,
  programView,
  setExerciseVideo,
  trainingHistory,
  trainingSnapshot,
  plannedWorkoutMinutes,
  workoutRecord,
} from './training'
import { workoutKey } from './lighter-day'
import { swapToday } from './session-swap'
import { onTrainingSaved, type TrainingSaved } from './training-saved'

const USER = '11111111-1111-4111-8111-111111111111'

// Ora lokale e telefonit, e njëjtë në çdo zonë kohore: e hënë 07.12.2026, 18:00.
const START = new Date(2026, 11, 7, 18, 0)
const minutesAfterStart = (minutes: number) => new Date(START.getTime() + minutes * 60_000).toISOString()

function setup() {
  const db = createDatabase(`training-${crypto.randomUUID()}`)
  let clock = START
  const store = createLocalStore(db, { userId: () => USER, now: () => clock })
  return { db, store, now: () => clock, advanceMinutes: (minutes: number) => (clock = new Date(clock.getTime() + minutes * 60_000)) }
}

const profile = { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }

/** Një seancë pa asnjë set nuk mbyllet (V251b): kur prova s'ka shënuar asgjë, shënohet një set. */
async function doneWorkout(store: Parameters<typeof finishWorkout>[0], sessionId: string) {
  if ((await store.where('set_logs', 'session_id', sessionId)).length === 0) {
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10 })
  }
  await finishWorkout(store, sessionId)
}

async function onboarded() {
  const context = setup()
  await completeOnboarding(context.store, profile, context.now)
  return context
}

const names = (snapshot: Awaited<ReturnType<typeof trainingSnapshot>>) =>
  snapshot?.plan.slots.map((slot) => snapshot.exercises[slot.exerciseId].name)

describe('programi i plotë pas hyrjes së parë', () => {
  it('Shortcut to Size me ushtrimet, te Java 0 · Stërvitja 1', async () => {
    const { store } = await onboarded()
    const snapshot = await trainingSnapshot(store)
    expect(snapshot).toMatchObject({ programName: 'Shortcut to Size', label: 'Java 0', completed: false, session: null })
    expect(snapshot?.plan).toMatchObject({ dayNumber: 1, dayName: 'Gjoks, triceps, pulpa' })
    expect(names(snapshot)).toEqual([
      'Bench Press',
      'Incline Bench Press',
      'Incline Dumbbell Flye',
      'Cable Crossover',
      'Triceps Pressdown',
      'Lying Triceps Extension',
      'Cable Overhead Triceps Extension',
      'Standing Calf Raise',
      'Seated Calf Raise',
    ])
    expect(snapshot?.exercises[snapshot.plan.slots[0].exerciseId]).toMatchObject({
      equipment: 'barbell',
      tracking: 'weight_reps',
      primary: ['pectoralis_major_sternocostal'],
    })
  })

  it('rregullat e ndara të një jave (teknika në njërin, ushtrimi në tjetrin) bëhen një rresht për fushëveprim, me të gjitha fushat (V119)', async () => {
    const { store, db } = setup()
    const program = await ensureShortcutToSize(store)
    const definition = SHORTCUT_TO_SIZE.program
    const scopes = new Set(definition.overrides.map((row) => `${row.slotId}|${row.blockId}|${row.week}`))
    const rules = await db.slot_prescriptions.toArray()
    // Indeksi unik i serverit: një rresht për (sloti, blloku, java).
    expect(new Set(rules.map((rule) => `${rule.slot_id}|${rule.block_id}|${rule.week}`)).size).toBe(rules.length)
    expect(rules).toHaveLength(scopes.size)

    const slot = definition.slots.find((candidate) => candidate.id === 'dita-2-slot-8')!
    const dayPosition = definition.days.find((day) => day.id === slot.dayId)!.position
    const [day] = (await store.where('program_days', 'program_id', program.id)).filter((row) => row.position === dayPosition)
    const [slotRow] = (await store.where('program_slots', 'day_id', day.id)).filter((row) => row.position === slot.position)
    const [week2] = rules.filter((rule) => rule.slot_id === slotRow.id && rule.week === 2 && rule.block_id === null)
    const hangingLegRaise = (await store.all('exercises')).find((row) => row.name === 'Hanging Leg Raise')
    expect(week2).toMatchObject({ technique: { type: 'rest_pause' }, exercise_id: hangingLegRaise?.id })
  })

  it('plotëson skeletin e versionit 0.2.0 pa dyfishuar blloqet, ditët ose treguesin', async () => {
    const { store, db } = setup()
    const program = await store.put('programs', { name: 'Shortcut to Size', source: 'shortcut_to_size' })
    const blocks = []
    for (const [position, [name, weeks]] of ([['Java 0', 1], ['Faza 1', 4], ['Faza 2', 4], ['Faza 3', 4]] as const).entries()) {
      blocks.push(await store.put('program_blocks', { program_id: program.id, position, name, weeks }))
    }
    const days = []
    for (const [position, name] of ['Gjoks, triceps, pulpa', 'Shpinë, biceps, bark', 'Shpatulla, trapez, pulpa', 'Këmbë, bark'].entries()) {
      days.push(await store.put('program_days', { program_id: program.id, position, name }))
    }
    await store.put('program_state', { program_id: program.id, run: 1, block_id: blocks[1].id, week: 2, day_id: days[2].id })
    await store.put('user_settings', { active_program_id: program.id, onboarded_at: '2026-12-01T10:00:00.000Z' })
    const mine = await store.put('exercises', { name: 'dumbbell shoulder press', equipment: 'dumbbell', primary_muscles: ['deltoid_anterior'] })

    await ensureShortcutToSize(store)
    await ensureShortcutToSize(store)

    expect(await db.program_blocks.count()).toBe(4)
    expect(await db.program_days.count()).toBe(4)
    expect(await db.program_state.count()).toBe(1)
    expect(await db.program_slots.count()).toBe(34)
    const snapshot = await trainingSnapshot(store)
    expect(snapshot).toMatchObject({ label: 'Faza 1 · Java 2', plan: { dayNumber: 3 } })
    expect(snapshot?.plan.slots[0].exerciseId).toBe(mine.id)
    expect(await db.exercises.count()).toBe(66)
  })
})

describe('një stërvitje', () => {
  it('nis, regjistron setet dhe vazhdon pas ndërprerjes', async () => {
    const { store, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    expect(await startWorkout(store)).toBe(sessionId)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    advanceMinutes(3)
    await saveSet(store, { sessionId, slot: bench, setNumber: 1, weightKg: 47.5, reps: 13, rir: 2 })

    const snapshot = await trainingSnapshot(store)
    expect(snapshot?.session).toMatchObject({ id: sessionId, startedAt: minutesAfterStart(0) })
    expect(snapshot?.session?.sets).toEqual([
      expect.objectContaining({ slotId: bench.slotId, setNumber: 1, weightKg: 47.5, reps: 13, rir: 2, technique: 'none' }),
    ])
  })

  it('i njëjti set i ruajtur dy herë (p.sh. dy prekje) mbetet një set', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: bench, setNumber: 2, weightKg: 50, reps: 12 })
    await saveSet(store, { sessionId, slot: bench, setNumber: 2, weightKg: 52.5, reps: 11 })
    const sets = (await trainingSnapshot(store))!.session!.sets
    expect(sets.map((set) => [set.setNumber, set.weightKg, set.reps])).toEqual([[2, 52.5, 11]])
  })

  it('setet dalin sipas kohës kur u bënë', async () => {
    const { store, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    for (const setNumber of [1, 2, 3]) {
      advanceMinutes(2)
      await saveSet(store, { id: `00000000-0000-4000-8000-00000000000${4 - setNumber}`, sessionId, slot: bench, setNumber, weightKg: 50, reps: 12 })
    }
    expect((await trainingSnapshot(store))!.session!.sets.map((set) => set.setNumber)).toEqual([1, 2, 3])
  })

  it('një set i ndryshuar nuk krijon set të dytë; segmentet ruhen te seti', async () => {
    const { store, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    const set = await saveSet(store, { sessionId, slot: bench, setNumber: 3, weightKg: 50, reps: 9, technique: 'drop_set' })
    advanceMinutes(1)
    await saveSet(store, { id: set.id, sessionId, slot: bench, setNumber: 3, weightKg: 50, reps: 9, technique: 'drop_set', segments: [{ weightKg: 40, reps: 5 }] })
    const sets = (await trainingSnapshot(store))!.session!.sets
    expect(sets).toHaveLength(1)
    expect(sets[0]).toMatchObject({ technique: 'drop_set', segments: [{ weightKg: 40, reps: 5 }], loggedAt: set.loggedAt })
  })

  it('mbyllja e çon treguesin te stërvitja tjetër dhe seanca mbetet në histori', async () => {
    const { store, db, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    advanceMinutes(55)
    await doneWorkout(store, sessionId)
    const snapshot = await trainingSnapshot(store)
    expect(snapshot).toMatchObject({ label: 'Java 0', plan: { dayNumber: 2 }, session: null })
    expect(await db.workout_sessions.get(sessionId)).toMatchObject({
      status: 'completed',
      date: '2026-12-07',
      ended_at: minutesAfterStart(55),
      week: 1,
      run: 1,
    })
  })

  it('"Kapërce këtë stërvitje" kalon përpara dhe e shënon si të kapërcyer', async () => {
    const { store, db } = await onboarded()
    await skipWorkout(store)
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(2)
    expect((await db.workout_sessions.toArray()).map((session) => session.status)).toEqual(['skipped'])
  })
})

describe('V267d: orët e vakteve pas stërvitjes së bërë (KG9)', () => {
  it('sot vlen zgjatja e stërvitjes së bërë, jo e asaj që vjen', async () => {
    const { store, advanceMinutes } = await onboarded()
    // Ditët e "Home basics" zgjasin ndryshe (rreth 30 dhe 35 minuta).
    await startTemplate(store, 'home_basics_3', { program: { home_basics_3: 'Bazat' } as never, block: {}, day: {} })
    advanceMinutes(24 * 60)
    const before = await plannedWorkoutMinutes(store)
    expect(await doneTodayMinutes(store)).toBeNull()
    const sessionId = await startWorkout(store)
    expect(await doneTodayMinutes(store)).toBeNull()
    await doneWorkout(store, sessionId)
    expect(await doneTodayMinutes(store)).toBe(before)
    expect((await reminderInput(store, store.now())).doneWorkout).toMatchObject({ minutes: before })
    // Ajo që vjen ruan zgjatjen e vet, për ditët e tjera.
    const next = await plannedWorkoutMinutes(store)
    expect(next).not.toBe(before)
    advanceMinutes(24 * 60)
    expect(await doneTodayMinutes(store)).toBeNull()
  })
})

describe('kapërcimi që kthehet (V210)', () => {
  const rows = async (db: ReturnType<typeof setup>['db']) => (await db.workout_sessions.toArray()).filter((row) => !row.deleted_at)
  const skippedId = async (db: ReturnType<typeof setup>['db']) => (await rows(db)).find((row) => row.status === 'skipped')!.id

  it('"Ktheje" e bën sërish të radhës; e hapura bosh e tjetrës mbetet për setet e një telefoni tjetër', async () => {
    const { store, db } = await onboarded()
    const minutes = await plannedWorkoutMinutes(store)
    await skipWorkout(store)
    // Orët e vakteve të sotme mbeten siç ishin: vlen ende stërvitja e kapërcyer.
    expect(await plannedWorkoutMinutes(store)).toBe(minutes)
    expect((await skippedToday(store))?.plan.dayNumber).toBe(1)
    const id = await startWorkout(store)
    expect(await restoreSkipped(store, await skippedId(db))).toBe(true)
    expect((await trainingSnapshot(store))).toMatchObject({ plan: { dayNumber: 1 }, session: null })
    expect(await skippedToday(store)).toBeNull()
    expect(await rows(db)).toMatchObject([{ id, status: 'in_progress' }])
    expect(await startWorkout(store)).not.toBe(id)
  })

  it('kur kishte sete, seanca hapet sërish me to, dhe ditë më vonë nuk mbyllet vetë', async () => {
    const { store, db, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
    await skipWorkout(store)
    advanceMinutes(3 * 24 * 60)
    expect(await skippedToday(store)).toBeNull()
    expect(await restoreSkipped(store, sessionId)).toBe(true)
    await closeForgottenSessions(store)
    const snapshot = await trainingSnapshot(store)
    expect(snapshot?.session).toMatchObject({ id: sessionId, sets: [{ reps: 10 }] })
    expect((await rows(db))[0]).toMatchObject({ status: 'in_progress', ended_at: null, date: '2026-12-10' })
  })

  it('nuk kthehet kur një seancë tjetër e hapur ka sete', async () => {
    const { store, db } = await onboarded()
    await skipWorkout(store)
    const sessionId = await startWorkout(store)
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
    const id = await skippedId(db)
    const [block] = (await programView(store))!.overview.weeks
    expect(await workoutRecord(store, { blockId: block.blockId, week: 1, dayId: block.days[0].dayId })).toMatchObject({ sessionId: id, status: 'skipped', canRestore: false })
    expect(await restoreSkipped(store, id)).toBe(false)
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(2)
  })

  it('pas kthimit dhe mbylljes, treguesi kalon mbi ato që janë bërë; dy prekje bëjnë një kthim', async () => {
    const { store, db } = await onboarded()
    await skipWorkout(store)
    const first = await skippedId(db)
    for (let day = 0; day < 2; day++) await doneWorkout(store, await startWorkout(store))
    expect(await Promise.all([restoreSkipped(store, first), restoreSkipped(store, first)])).toEqual([true, true])
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(1)
    await doneWorkout(store, await startWorkout(store))
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(4)
    expect(await restoreSkipped(store, first)).toBe(false)
  })

  it('widget-i nuk ofron "Fillo" pas kapërcimit; uji dhe proteina mbeten; fleta e ditës nuk përsërit një të bërë', async () => {
    const { store, db } = await onboarded()
    const before = (await widgetSnapshot(store, i18nFor('sq'))).frames[0]
    expect(before.action).toBe('start')
    await skipWorkout(store)
    const after = (await widgetSnapshot(store, i18nFor('sq'))).frames[0]
    expect(after).toMatchObject({ title: 'Stërvitja u kapërcye', action: 'open', protein: before.protein, water: before.water })
    // 2 dhe 3 bëhen, 1 kthehet: pas saj vjen 4.
    const id = (await rows(db)).find((row) => row.status === 'skipped')!.id
    for (let day = 0; day < 2; day++) await doneWorkout(store, await startWorkout(store))
    await restoreSkipped(store, id)
    expect((await plannedWorkout(store, 1))?.plan.dayNumber).toBe(4)
  })

  it('dy kapërcime njëherësh kapërcejnë një stërvitje', async () => {
    const { store } = await onboarded()
    await Promise.all([skipWorkout(store), skipWorkout(store)])
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(2)
  })

  it('kapërcimi që mbylli programin kthehet', async () => {
    const { store } = await onboarded()
    for (let workout = 0; workout < 13 * 4; workout++) await skipWorkout(store)
    const last = await skippedToday(store)
    expect((await trainingSnapshot(store))?.completed).toBe(true)
    // Të gjitha janë të sotme; e fundit sipas orës është njëra prej tyre, edhe kur treguesi mbeti te e fundit.
    expect(await restoreSkipped(store, last!.sessionId)).toBe(true)
    expect((await trainingSnapshot(store))?.completed).toBe(false)
  })

  it('app-i u mbyll në mes të kthimit: "Fillo" hap seancën me sete, jo një të re', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
    const [state] = await store.all('program_state')
    const before = { id: state.id, block_id: state.block_id, week: state.week, day_id: state.day_id }
    await skipWorkout(store)
    await store.put('program_state', before)
    expect(await startWorkout(store)).toBe(sessionId)
    expect((await trainingSnapshot(store))?.session?.sets).toHaveLength(1)
  })
})

describe('fundi i programit dhe programet e tjera', () => {
  it('pas stërvitjes së fundit: "Përfunduar"; rinisja nga Faza 1 hap një xhiro të re', async () => {
    const { store } = await onboarded()
    for (let workout = 0; workout < 13 * 4; workout++) await skipWorkout(store)
    const done = await trainingSnapshot(store)
    expect(done).toMatchObject({ completed: true, session: null })
    const faza1 = done!.blocks.find((block) => block.name === 'Faza 1')!
    await restartProgram(store, faza1.id)
    expect(await trainingSnapshot(store)).toMatchObject({ completed: false, label: 'Faza 1 · Java 1', plan: { run: 2, dayNumber: 1 } })
  })

  it('ndërrimi i programit ruan treguesin e secilit', async () => {
    const { store } = await onboarded()
    await skipWorkout(store)
    const sts = (await trainingSnapshot(store))!.programId
    const other = await store.put('programs', { name: 'Forca', source: 'custom' })
    const block = await store.put('program_blocks', { program_id: other.id, position: 0, name: 'Blloku 1', weeks: 4 })
    await store.put('program_days', { program_id: other.id, position: 0, name: 'Dita A' })
    void block
    await switchProgram(store, other.id)
    expect(await trainingSnapshot(store)).toMatchObject({ programName: 'Forca', label: 'Blloku 1 · Java 1', plan: { dayName: 'Dita A' } })
    await switchProgram(store, sts)
    expect(await trainingSnapshot(store)).toMatchObject({ programName: 'Shortcut to Size', plan: { dayNumber: 2 } })
  })
})

describe('"Ndrysho ushtrimin për këtë fazë"', () => {
  it('vlen për të gjitha javët e bllokut, jo për blloqet e tjera', async () => {
    const { store } = await onboarded()
    const before = (await trainingSnapshot(store))!
    const incline = before.plan.slots[1]
    await replaceExerciseForBlock(store, { plan: before.plan, slotId: incline.slotId, library: { id: 'Smith_Machine_Incline_Bench_Press', name: 'Smith Machine Incline Bench Press', equipment: 'machine', primary: ['chest'], secondary: ['shoulders', 'triceps'] } })
    const after = (await trainingSnapshot(store))!
    const replaced = after.exercises[after.plan.slots[1].exerciseId]
    expect(replaced).toMatchObject({
      name: 'Smith Machine Incline Bench Press',
      libraryId: 'Smith_Machine_Incline_Bench_Press',
      tracking: 'weight_reps',
      primary: ['pectoralis_major_clavicular', 'pectoralis_major_sternocostal', 'pectoralis_minor'],
    })
    // Java 0 është blloku i tanishëm; Faza 1 mban ushtrimin e programit.
    for (let workout = 0; workout < 4; workout++) await skipWorkout(store)
    const faza1 = (await trainingSnapshot(store))!
    expect(faza1.label).toBe('Faza 1 · Java 1')
    expect(faza1.exercises[faza1.plan.slots[1].exerciseId].name).toBe('Incline Bench Press')
  })

  it('te barku, ku ushtrimi ndryshon çdo javë, vlen vetëm për javët ku ishte ushtrimi', async () => {
    const { store } = await onboarded()
    for (let workout = 0; workout < 4 + 4 + 4 + 3; workout++) await skipWorkout(store) // Faza 1 · Java 3 · Stërvitja 4
    const week3 = (await trainingSnapshot(store))!
    expect(week3).toMatchObject({ label: 'Faza 1 · Java 3', plan: { dayNumber: 4 } })
    const woodchopper = week3.plan.slots[7]
    expect(week3.exercises[woodchopper.exerciseId].name).toBe('Cable Woodchopper')
    await replaceExerciseForBlock(store, { plan: week3.plan, slotId: woodchopper.slotId, exerciseId: week3.plan.slots[6].exerciseId })
    expect(names(await trainingSnapshot(store))?.[7]).toBe('Cable Crunch')
    for (let workout = 0; workout < 4; workout++) await skipWorkout(store)
    expect(names(await trainingSnapshot(store))?.[7]).toBe('Plank')
  })
})

describe('"Vetëm sot" te plani i seancës (V111)', () => {
  const DUMBBELL_PRESS = { id: 'Dumbbell_Bench_Press', name: 'Dumbbell Bench Press', equipment: 'dumbbell' as const, primary: ['chest'], secondary: ['shoulders', 'triceps'] }

  it('ushtrimi i bibliotekës shtohet te exercises para ndërrimit, dhe seti i parë tregon një rresht që ekziston (V144)', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const before = (await trainingSnapshot(store))!
    const bench = before.plan.slots[0]
    expect((await store.all('exercises')).some((row) => row.library_id === DUMBBELL_PRESS.id)).toBe(false)
    const exerciseId = await swapExerciseToday(store, { sessionId, workout: workoutKey(before.pointer), slotId: bench.slotId, library: DUMBBELL_PRESS })
    expect((await store.get('exercises', exerciseId))).toMatchObject({ name: 'Dumbbell Bench Press', library_id: DUMBBELL_PRESS.id })
    const today = (await trainingSnapshot(store))!
    await saveSet(store, { sessionId, slot: today.plan.slots[0], setNumber: 1, weightKg: 30, reps: 10 })
    const [log] = await store.where('set_logs', 'session_id', sessionId)
    expect(await store.get('exercises', String(log.exercise_id))).toBeDefined()
    expect(log.exercise_id).toBe(exerciseId)
    // Një id që s'është te exercises nuk ruhet si ndërrim.
    await expect(swapExerciseToday(store, { sessionId, workout: workoutKey(before.pointer), slotId: bench.slotId, exerciseId: crypto.randomUUID() })).rejects.toThrow()
  })

  it('seanca e hapur merr ushtrimin e sotëm; programi nuk ndryshon dhe seanca tjetër ka ushtrimin e programit', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const before = (await trainingSnapshot(store))!
    expect(before.swaps).toEqual({})
    const bench = before.plan.slots[0]
    const dumbbell = await exerciseFromLibrary(store, DUMBBELL_PRESS)
    await swapToday(store, { sessionId, workout: workoutKey(before.pointer), slotId: bench.slotId, exerciseId: dumbbell })

    const today = (await trainingSnapshot(store))!
    expect(names(today)?.[0]).toBe('Dumbbell Bench Press')
    expect(today.plan.slots[0]).toMatchObject({ slotId: bench.slotId, sets: bench.sets, target: bench.target })
    expect(names(today)?.slice(1)).toEqual(names(before)?.slice(1))
    expect(today.swaps).toEqual({ [bench.slotId]: bench.exerciseId })
    // Programi nuk ndryshon.
    const view = (await programView(store))!
    expect(view.exercises[view.plan(before.plan.blockId, before.plan.week, before.plan.dayId).slots[0].exerciseId].name).toBe('Bench Press')
    expect((await store.all('slot_prescriptions')).filter((row) => row.exercise_id === dumbbell)).toEqual([])

    // Historiku shkon te ushtrimi i ri.
    await saveSet(store, { sessionId, slot: today.plan.slots[0], setNumber: 1, weightKg: 24, reps: 10 })
    expect((await trainingHistory(store)).sets.map((set) => set.exerciseId)).toEqual([dumbbell])

    // Pa vlerën në telefon, seti i ruajtur e mban ndërrimin.
    await store.writeDevice('session-swaps', null)
    expect(names(await trainingSnapshot(store))?.[0]).toBe('Dumbbell Bench Press')

    await doneWorkout(store, sessionId)
    for (let workout = 0; workout < 3; workout++) await skipWorkout(store)
    await startWorkout(store)
    const next = (await trainingSnapshot(store))!
    expect(next.label).toBe('Faza 1 · Java 1')
    expect(names(next)?.[0]).toBe('Bench Press')
    expect(next.swaps).toEqual({})
  })

  it('"Për gjithë fazën" me seancën e hapur: setet me ushtrimin e vjetër nuk e kthejnë si "Vetëm sot"', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const before = (await trainingSnapshot(store))!
    const bench = before.plan.slots[0]
    await saveSet(store, { sessionId, slot: bench, setNumber: 1, weightKg: 60, reps: 10 })
    await replaceExerciseForBlock(store, { plan: before.plan, slotId: bench.slotId, library: DUMBBELL_PRESS })
    const after = (await trainingSnapshot(store))!
    expect(names(after)?.[0]).toBe('Dumbbell Bench Press')
    expect(after.swaps).toEqual({})
  })

  it('me "Seancën më të lehtë" ushtrimi i sotëm merr setet e lehtësuara', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    const before = (await trainingSnapshot(store))!
    const { chooseLighter } = await import('./day-choice')
    await chooseLighter(store, '2026-12-07')
    const lighter = (await trainingSnapshot(store))!
    const dumbbell = await exerciseFromLibrary(store, DUMBBELL_PRESS)
    await swapToday(store, { sessionId, workout: workoutKey(before.pointer), slotId: before.plan.slots[0].slotId, exerciseId: dumbbell })
    const both = (await trainingSnapshot(store))!
    expect(both.plan.slots[0]).toMatchObject({ exerciseId: dumbbell, sets: lighter.plan.slots[0].sets, target: lighter.plan.slots[0].target })
  })
})

describe('historia për peshat dhe rikuperimin', () => {
  it('setet me bllokun dhe javën e tyre; seancat e mbyllura me muskujt kryesorë', async () => {
    const { store, advanceMinutes } = await onboarded()
    const sessionId = await startWorkout(store)
    const [bench, incline] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: bench, setNumber: 1, weightKg: 47.5, reps: 12, rir: 3 })
    await saveSet(store, { sessionId, slot: incline, setNumber: 1, weightKg: 30, reps: 13 })
    advanceMinutes(50)
    await doneWorkout(store, sessionId)
    await skipWorkout(store)
    const open = await startWorkout(store)
    const [row] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId: open, slot: row, setNumber: 1, weightKg: 20, reps: 12 })

    const history = await trainingHistory(store)
    expect(history.sets.find((entry) => entry.exerciseId === bench.exerciseId)).toMatchObject({
      sessionId,
      run: 1,
      blockPosition: 0,
      blockName: 'Java 0',
      blockWeeks: 1,
      week: 1,
      setNumber: 1,
      weightKg: 47.5,
      reps: 12,
      rir: 3,
      isWarmup: false,
    })
    expect(history.sets).toHaveLength(3)
    // Radha e muskujve nuk ka rëndësi; dy setet u ruajtën në të njëjtin moment.
    expect(history.worked.map((session) => ({ ...session, primaryKeys: [...session.primaryKeys].sort() }))).toEqual([
      {
        endedAt: minutesAfterStart(50),
        primaryKeys: ['pectoralis_major_clavicular', 'pectoralis_major_sternocostal'],
      },
    ])
    expect(history.weightSteps).toMatchObject({})
    expect(history.overrides).toEqual({})
  })
})

describe('pamja e programit dhe ushtrimet', () => {
  it('java e parë me gjendjen e çdo stërvitjeje dhe ecuria e xhiros', async () => {
    const { store } = await onboarded()
    const sessionId = await startWorkout(store)
    await doneWorkout(store, sessionId)
    await skipWorkout(store)
    const view = await programView(store)
    expect(view?.programName).toBe('Shortcut to Size')
    expect(view?.overview.weeks[0].days.map((day) => day.status)).toEqual(['done', 'skipped', 'next', 'upcoming'])
    expect(view?.overview).toMatchObject({ currentWeek: 0, doneWorkouts: 1, totalWorkouts: 52 })
    const plan = view!.plan(view!.overview.weeks[1].blockId, 1, view!.overview.weeks[1].days[0].dayId)
    expect(view!.exercises[plan.slots[0].exerciseId].name).toBe('Bench Press')
    expect(plan.slots[0].sets).toBe(4)
  })

  it('videoja e ushtrimit ruhet dhe hiqet', async () => {
    const { store } = await onboarded()
    const view = (await programView(store))!
    const bench = Object.values(view.exercises).find((exercise) => exercise.name === 'Bench Press')!
    await setExerciseVideo(store, bench.id, 'https://youtu.be/dQw4w9WgXcQ')
    expect((await programView(store))!.exercises[bench.id].videoUrl).toBe('https://youtu.be/dQw4w9WgXcQ')
    await setExerciseVideo(store, bench.id, null)
    expect((await programView(store))!.exercises[bench.id].videoUrl).toBeNull()
  })
})

describe('përmbledhja e seancës së mbyllur (V2-E1-07)', () => {
  it('Faza 1 · Java 2 · Stërvitja 1: kohëzgjatja, setet e punës dhe rekordi i Bench Press', async () => {
    const { store, advanceMinutes } = await onboarded()
    for (let day = 0; day < 4; day++) await skipWorkout(store) // Java 0
    const java1 = await startWorkout(store)
    const [bench, incline] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId: java1, slot: bench, setNumber: 1, weightKg: 60, reps: 13 })
    await saveSet(store, { sessionId: java1, slot: incline, setNumber: 1, weightKg: 50, reps: 11 })
    await doneWorkout(store, java1)
    for (let day = 0; day < 3; day++) await skipWorkout(store)

    advanceMinutes(7 * 24 * 60)
    const java2 = await startWorkout(store)
    await saveSet(store, { sessionId: java2, slot: bench, setNumber: 1, weightKg: 62.5, reps: 12 })
    advanceMinutes(3)
    await saveSet(store, { sessionId: java2, slot: bench, setNumber: 2, weightKg: 62.5, reps: 9, technique: 'rest_pause', segments: [{ weightKg: 62.5, reps: 3 }] })
    await saveSet(store, { sessionId: java2, slot: incline, setNumber: 1, weightKg: 50, reps: 10 })
    advanceMinutes(63)
    await doneWorkout(store, java2)

    const summary = await sessionSummary(store, java2)
    expect(summary).toMatchObject({
      id: java2,
      status: 'completed',
      blockName: 'Faza 1',
      blockWeeks: 4,
      week: 2,
      dayNumber: 1,
      dayName: 'Gjoks, triceps, pulpa',
      durationSeconds: 66 * 60,
      workSets: 3,
    })
    // Volumi i javës për grupin kryesor të seancës: tri sete gjoksi sot; Java 1 ishte javën e kaluar.
    expect(summary?.volume).toEqual({ groupId: 'gjoksi', week: 3, today: 3 })
    expect(summary?.records).toHaveLength(1)
    expect(summary?.records[0]).toMatchObject({ exerciseName: 'Bench Press', setNumber: 1, weightKg: 62.5, reps: 12 })
    expect(summary?.records[0].e1rmKg).toBeCloseTo(87.5, 5)
    expect(summary?.records[0].gainKg).toBeCloseTo(1.5, 5)
  })

  it('volumi i grupit kryesor të seancës: java deri te mbyllja e saj, ndihmësit me 0,5', async () => {
    const { store, advanceMinutes } = await onboarded()
    // E hënë: Stërvitja 1 e Javës 0 me 2 sete Bench Press; e enjte: Stërvitja 3 me Dumbbell Shoulder Press,
    // ku shpatullat janë kryesore dhe tricepsi ndihmës.
    const monday = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId: monday, slot: bench, setNumber: 1, weightKg: 50, reps: 12 })
    await saveSet(store, { sessionId: monday, slot: bench, setNumber: 2, weightKg: 50, reps: 12 })
    await doneWorkout(store, monday)
    await skipWorkout(store)
    advanceMinutes(3 * 24 * 60)
    const thursday = await startWorkout(store)
    const plan = (await trainingSnapshot(store))!.plan
    const press = plan.slots[0]
    await saveSet(store, { sessionId: thursday, slot: press, setNumber: 1, weightKg: 16, reps: 12 })
    await doneWorkout(store, thursday)
    // Përmbledhja e së hënës nuk merr setet që erdhën pas saj.
    expect((await sessionSummary(store, monday))?.volume).toEqual({ groupId: 'gjoksi', week: 2, today: 2 })
    // Shpatullat e së enjtes: 1 set kryesor sot, plus 2 × 0,5 nga Bench Press i së hënës.
    expect((await sessionSummary(store, thursday))?.volume).toEqual({ groupId: 'shpatullat', week: 2, today: 1 })
  })

  it('një seancë që nuk ekziston: null', async () => {
    const { store } = await onboarded()
    expect(await sessionSummary(store, crypto.randomUUID())).toBeNull()
  })
})

describe('seanca e harruar (V97a)', () => {
  async function withSet(minutes: number) {
    const context = await onboarded()
    const { store } = context
    const id = await startWorkout(store)
    const snapshot = await trainingSnapshot(store)
    const slot = snapshot!.plan.slots[0]
    context.advanceMinutes(minutes)
    await saveSet(store, { sessionId: id, slot, setNumber: 1, weightKg: 60, reps: 10 })
    return { ...context, id }
  }

  it('me sete, pas 12 orësh mbyllet "completed" në orën e setit të fundit dhe treguesi kalon përpara', async () => {
    const { store, id, advanceMinutes, now } = await withSet(20)
    const lastSet = now().toISOString()
    advanceMinutes(12 * 60 + 1)
    // Leximi i programit nuk mbyll asgjë: vetëm Sot e nis mbylljen.
    expect(await trainingSnapshot(store)).toMatchObject({ session: { id } })
    await closeForgottenSessions(store)
    const next = await trainingSnapshot(store)
    const row = await store.get('workout_sessions', id)
    expect(row).toMatchObject({ status: 'completed', ended_at: lastSet })
    expect(next).toMatchObject({ session: null, plan: { dayNumber: 2 } })
    expect(await sessionSummary(store, id)).toMatchObject({ durationSeconds: 20 * 60 })
    // idempotent: thirrja e dytë nuk e kalon treguesin përsëri
    await closeForgottenSessions(store)
    expect(await trainingSnapshot(store)).toMatchObject({ plan: { dayNumber: 2 } })
  })

  it('para 12 orësh seanca mbetet e hapur', async () => {
    const { store, id, advanceMinutes } = await withSet(0)
    advanceMinutes(11 * 60)
    await closeForgottenSessions(store)
    expect(await trainingSnapshot(store)).toMatchObject({ session: { id }, plan: { dayNumber: 1 } })
    expect((await store.get('workout_sessions', id))?.status).toBe('in_progress')
  })

  it('pa sete nuk kapërcehet vetvetiu (§4); "Vazhdo" rinis orën e saj', async () => {
    const { store, advanceMinutes, now } = await onboarded()
    const id = await startWorkout(store)
    advanceMinutes(13 * 60)
    await closeForgottenSessions(store)
    expect(await store.get('workout_sessions', id)).toMatchObject({ status: 'in_progress' })
    expect(await startWorkout(store)).toBe(id)
    expect((await store.get('workout_sessions', id))?.started_at).toBe(now().toISOString())
  })

  it('seanca e mbyllur vetë njofton trainingSaved me orën e setit të fundit (përmbledhja e zemrës)', async () => {
    const { store, id, advanceMinutes, now } = await withSet(5)
    const lastSet = now().toISOString()
    advanceMinutes(13 * 60)
    const events: TrainingSaved[] = []
    const off = onTrainingSaved((event) => void events.push(event))
    await closeForgottenSessions(store)
    await closeForgottenSessions(store)
    off()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(events).toEqual([expect.objectContaining({ kind: 'session', sessionId: id, endedAt: lastSet })])
  })

  it('Sot dhe një shkurtore që e kërkojnë njëherësh e mbyllin një herë (V193)', async () => {
    const { store, advanceMinutes } = await withSet(5)
    advanceMinutes(13 * 60)
    const events: TrainingSaved[] = []
    const off = onTrainingSaved((event) => void events.push(event))
    await Promise.all([closeForgottenSessions(store), closeForgottenSessions(store)])
    off()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(events).toHaveLength(1)
    expect(await store.readDevice(AUTO_CLOSED_KEY)).toHaveLength(1)
    expect(await trainingSnapshot(store)).toMatchObject({ session: null, plan: { dayNumber: 2 } })
  })

  it('Sot e shënon mbylljen një herë te telefoni', async () => {
    const { store, id, advanceMinutes } = await withSet(5)
    advanceMinutes(13 * 60)
    await closeForgottenSessions(store)
    await closeForgottenSessions(store)
    expect(await store.readDevice('auto-closed-sessions')).toEqual([{ id, date: '2026-12-07' }])
  })
})

describe('fillimi i stërvitjes (V97c)', () => {
  it('nuk ndërton modelin e programit dhe nuk lexon gjithë historinë', async () => {
    const { store } = await onboarded()
    const calls: string[] = []
    for (const key of ['all', 'where', 'get'] as const) {
      const original = store[key].bind(store) as (...args: unknown[]) => Promise<unknown>
      ;(store as unknown as Record<string, unknown>)[key] = (...args: unknown[]) => {
        calls.push(`${key}:${String(args[0])}`)
        return original(...args)
      }
    }
    await startWorkout(store)
    await startWorkout(store)
    // Seancat (pa setet) vijnë nga kujtesa (V195): një stërvitje e lirë, që s'është e asnjë programi, gjendet vetëm te ato (V231).
    for (const heavy of ['all:exercises', 'where:program_slots', 'where:slot_prescriptions', 'all:set_logs']) {
      expect(calls).not.toContain(heavy)
    }
    // Secili lexim i programit kontrollon edhe seancën e hapur me sete (V264c), nga kujtesa.
    expect(calls.length).toBeLessThan(32)
  })
})
