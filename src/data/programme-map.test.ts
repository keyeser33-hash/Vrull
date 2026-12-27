import { sampleWeek, TODAY, type TestClock } from '@/routes/programme-test-setup'
import { templateById, type TemplateId } from '@/program/templates'
import { createDatabase } from './db'
import { chooseLightWeek, removeLightWeek } from './light-week'
import { endPause, startPause } from './pause'
import { closedStage, nextProgrammes, phaseReview, programmeMap, programmeResult } from './programme-map'
import type { TemplateNames } from './program-editor'
import { startTemplate } from './program-start'
import { createLocalStore, type LocalStore } from './store'
import { saveSex, saveTrainingProfile } from './training-profile'
import { activeProgram, finishWorkout, restartProgram, saveSet, skipWorkout, startWorkout, switchProgram, trainingSnapshot } from './training'

// Harta e programit (V183), pasqyra e fazës (V184) dhe rezultati (V185) mbi bazën: Shortcut to Size.

const clock: TestClock = { date: TODAY }
let store: LocalStore
beforeEach(async () => {
  store = createLocalStore(createDatabase(`map-${crypto.randomUUID()}`), { userId: () => 'u', now: () => clock.date })
  await sampleWeek(store, clock)
})

/** Mbyll stërvitjen e radhës me një set të ushtrimit të parë. */
async function train(weightKg: number, reps: number) {
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg, reps, rir: null })
  await finishWorkout(store, sessionId)
  return sessionId
}

/** Një program i ri nga shablloni, i bërë aktiv. */
const NAMES = {
  program: { powerbuilding_5: 'Powerbuilding', upper_lower_4: 'Upper/Lower' },
  block: { base: 'Bazat', strength: 'Forca', volume: 'Vëllimi', peak: 'Kulmi', deload: 'Ulja' },
  day: { squat: 'Squat' },
} as unknown as TemplateNames
const start = (id: TemplateId) => startTemplate(store, id, NAMES)

describe('programmeMap: java e lehtë dhe pauza (V258b)', () => {
  const weeks = async () => (await programmeMap(store, clock.date))!.phases.flatMap((phase) => phase.weeks)

  it('shënon javën e zgjedhur të lehtë, edhe një javë më vonë, dhe e heq me "Hiqe"', async () => {
    const view = (await programmeMap(store, TODAY))!
    const place = { programId: view.programId, run: view.run, blockId: view.phases[1].blockId }
    expect((await weeks()).some((week) => week.light)).toBe(false)
    await chooseLightWeek(store, { ...place, week: 2 })
    await chooseLightWeek(store, { ...place, week: 3 })
    expect((await weeks()).filter((week) => week.light).map((week) => week.week)).toEqual([2, 3])
    await removeLightWeek(store, { ...place, week: 3 })
    expect((await weeks()).filter((week) => week.light).map((week) => week.week)).toEqual([2])
  })

  it('pauza që po zgjat jepet me ditën e kthimit; ajo e nesërme jo', async () => {
    expect((await programmeMap(store, TODAY))!.pause).toBeNull()
    await startPause(store, { reason: 'travel', returnsOn: '2026-11-16' })
    expect((await programmeMap(store, TODAY))!.pause).toEqual({ returnsOn: '2026-11-16' })
    await endPause(store)
    expect((await programmeMap(store, TODAY))!.pause).toBeNull()
    await train(60, 10)
    // Sot u stërvit: pauza nis nesër, harta ende jo.
    await startPause(store, { reason: 'other', returnsOn: null })
    expect((await programmeMap(store, TODAY))!.pause).toBeNull()
  })
})

describe('programmeMap', () => {
  it('fazat me javët, datat e vërteta të shkuara dhe të parashikuara sipas ditëve të stërvitjes', async () => {
    const map = (await programmeMap(store, TODAY))!
    expect(map.phases.map((phase) => [phase.name, phase.state, phase.weeks.length])).toEqual([
      ['Java 0', 'done', 1],
      ['Faza 1', 'current', 4],
      ['Faza 2', 'ahead', 4],
      ['Faza 3', 'ahead', 4],
    ])
    expect([map.weekNumber, map.totalWeeks, map.completed, map.pastRuns]).toEqual([2, 12, false, []])
    const [technique, first] = map.phases
    // Një javë e vetme nuk ka me çfarë të krahasohet.
    expect([technique.from, technique.hasReview, first.hasReview]).toEqual(['2026-10-25', false, true])
    const [one, two, three] = first.weeks
    expect(one).toMatchObject({ finished: true, current: false, from: '2026-11-01' })
    // Stërvitja e kapërcyer nuk ka datë; ajo e bërë ka datën e seancës.
    expect(one.days.map((day) => [day.status, day.date])).toEqual([['done', '2026-11-01'], ['skipped', null], ['skipped', null], ['skipped', null]])
    expect(two).toMatchObject({ current: true, from: '2026-11-08', to: '2026-11-12' })
    expect(two.days.map((day) => day.date)).toEqual(['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-12'])
    expect(three.from).toBe('2026-11-15')
    // 11 javë nga e diela 8 nëntor: e fundit bie të enjten e javës së 11-të.
    expect(map.endsOn).toBe('2027-01-21')
    expect(two.target.main).toEqual({ min: 9, max: 11 })
  })

  it('pa ditë stërvitjeje nuk shpik data', async () => {
    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, training_days: [] })
    const map = (await programmeMap(store, TODAY))!
    expect(map.phases[1].weeks[1].days.every((day) => day.date === null)).toBe(true)
    expect(map.phases[2]).toMatchObject({ from: null, to: null, hasReview: false })
    // Data e një stërvitjeje të shkuar nuk thuhet si fundi i programit.
    expect(map.endsOn).toBeNull()
  })
})

describe('phaseReview', () => {
  it('faza e tanishme: stërvitjet e bëra nga 16 dhe çfarë vjen pas saj', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    await train(66, 11)
    const review = (await phaseReview(store, block.blockId))!
    expect(review).toMatchObject({ name: 'Faza 1', done: 2, planned: 16, weeks: 4, finished: false, first: '2026-11-01', last: '2026-11-08' })
    expect(review.stronger.map((lift) => lift.name)).toEqual(['Bench Press'])
    expect(review.next).toMatchObject({ name: 'Faza 2', weeks: 4 })
    expect(review.next!.targets.map((target) => target.main?.min)).toEqual([12, 9, 6, 3])
    // Vetëm ushtrimet që faza e tanishme nuk i ka.
    expect(review.next!.newExercises).toContain('Incline Dumbbell Press')
    expect(review.next!.newExercises).not.toContain('Bench Press')
    expect(review.weightsReady).toBe(false)
  })

  it('setet për muskul (V244): java e programit në vazhdim lihet jashtë, ajo e mbyllur hyn atë ditë', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    const chest = async () => (await phaseReview(store, block.blockId))!.muscles.find((muscle) => muscle.group === 'gjoksi')?.sets
    /** Java e radhës e fazës: një stërvitje me dy sete bench, të tjerat të kapërcyera. */
    const week = async (date: Date) => {
      clock.date = date
      const sessionId = await startWorkout(store)
      const [slot] = (await trainingSnapshot(store))!.plan.slots
      for (const setNumber of [1, 2]) await saveSet(store, { sessionId, slot, setNumber, weightKg: 60, reps: 10, rir: null })
      await finishWorkout(store, sessionId)
      for (let day = 0; day < 3; day++) await skipWorkout(store)
    }
    // Java 2 është e nisur: numërohet vetëm java 1 (një set).
    await train(66, 11)
    expect(await chest()).toBe(1)
    for (let day = 0; day < 3; day++) await skipWorkout(store)
    await week(new Date(2026, 10, 18, 18, 0))
    // E premte 27 nëntor, faza sapo mbaroi: 1 + 1 + 2 + 2 sete në 4 javë.
    await week(new Date(2026, 10, 27, 18, 0))
    expect((await phaseReview(store, block.blockId))!.finished).toBe(true)
    expect(await chest()).toBe(1.5)
    expect((await programmeResult(store))!.muscles.find((muscle) => muscle.group === 'gjoksi')?.sets).toBeGreaterThan(0)
  })

  it('setet e lehta të një dite të përshtatur (V181) nuk e masin forcën', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    const sessionId = await startWorkout(store)
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    await store.writeDevice('adapted-sessions', [{ sessionId, light: [slot.exerciseId] }])
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 30, reps: 15, rir: null })
    await finishWorkout(store, sessionId)
    const review = (await phaseReview(store, block.blockId))!
    expect(review.done).toBe(2)
    expect([...review.stronger, ...review.same]).toEqual([])
  })

  it('një ditë e hequr nga programi pasi u bë mbetet te plani: kurrë "2 nga 1"', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    await train(66, 11)
    const [first] = await store.where('program_days', 'program_id', (await programmeMap(store, TODAY))!.programId)
    const before = (await phaseReview(store, block.blockId))!
    // Faza shkurtohet në një javë: 4 stërvitje të planit, por stërvitja e javës 2 u bë.
    await store.put('program_blocks', { id: block.blockId, weeks: 1 })
    const after = (await phaseReview(store, block.blockId))!
    expect(first).toBeDefined()
    expect([before.planned, after.planned, after.done]).toEqual([16, 5, 2])
  })

  it('një ushtrim që kjo fazë e pati në një javë tjetër nuk del si i ri', async () => {
    const map = (await programmeMap(store, TODAY))!
    const block = map.phases[1]
    const incline = (await store.all('exercises')).find((row) => row.name === 'Incline Dumbbell Press')!
    const slots = await store.where('program_slots', 'program_id', map.programId)
    const bench = slots.find((slot) => slot.position === 1 || slot.position === 0)!
    await store.put('slot_prescriptions', { program_id: map.programId, slot_id: bench.id, block_id: block.blockId, week: 3, exercise_id: incline.id })
    await train(66, 11)
    expect((await phaseReview(store, block.blockId))!.next!.newExercises).not.toContain('Incline Dumbbell Press')
  })

  it('krahu krahasohet vetëm në anën e matur të dyja herët', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    clock.date = new Date(2026, 10, 22, 18, 0)
    await train(66, 11)
    await store.put('body_measurements', { date: '2026-11-01', arm_left_cm: 36 })
    await store.put('body_measurements', { date: '2026-11-22', arm_left_cm: 36, arm_right_cm: 38 })
    expect((await phaseReview(store, block.blockId))!.body).toEqual([{ key: 'arm', from: 36, to: 36, sides: 1 }])
  })

  it('pesha është mesatare vetëm kur të dy skajet kanë 3 matje në 7 ditë; përndryshe matjet vetë (V221c)', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    clock.date = new Date(2026, 10, 22, 18, 0)
    await train(66, 11)
    const weigh = (date: string, weight_kg: number) => store.put('body_measurements', { date, weight_kg })
    await weigh('2026-11-01', 80)
    await weigh('2026-11-22', 83)
    const weight = async () => (await phaseReview(store, block.blockId))!.body.find((line) => line.key === 'weight')
    // Dy matje pranë fundit: 81 e 83 do të jepnin 82, që s'është "mesatarja 7-ditore".
    await weigh('2026-11-20', 81)
    expect(await weight()).toEqual({ key: 'weight', from: 80, to: 83, sides: 1 })
    await weigh('2026-10-30', 79)
    await weigh('2026-10-31', 81)
    await weigh('2026-11-21', 82)
    expect(await weight()).toEqual({ key: 'weight', from: 80, to: 82, sides: 1, averaged: true })
  })

  it('një fazë e pabërë ose që nuk është në program nuk ka pasqyrë', async () => {
    const map = (await programmeMap(store, TODAY))!
    expect(await phaseReview(store, map.phases[2].blockId)).toBeNull()
    expect(await phaseReview(store, 'mungon')).toBeNull()
  })
})

describe('closedStage', () => {
  it('vetëm stërvitja që mbylli fazën e di; pastaj peshat e fazës tjetër janë gati', async () => {
    const phase = (await programmeMap(store, TODAY))!.phases[1]
    const middle = await train(66, 11)
    expect(await closedStage(store, middle)).toBeNull()
    for (let index = 0; index < 10; index++) await skipWorkout(store)
    clock.date = new Date(2026, 10, 28, 18, 0)
    const last = await train(80, 5)
    expect(await closedStage(store, last)).toEqual({ kind: 'phase', blockId: phase.blockId, name: 'Faza 1', template: 'shortcut_to_size' })
    expect(await closedStage(store, middle)).toBeNull()
    expect(await closedStage(store, 'mungon')).toBeNull()
    expect(await phaseReview(store, phase.blockId)).toMatchObject({ finished: true, weightsReady: true, done: 3 })
    // Java e parë e fazës tjetër nis: peshat e saj janë zgjedhur.
    await train(66, 12)
    expect((await phaseReview(store, phase.blockId))!.weightsReady).toBe(false)
  })
})

describe('closedStage kur dy stërvitjet e fundit u shënuan pas faktit', () => {
  it('ajo e fundit në program e mbyll fazën, jo ajo me orën më të madhe', async () => {
    const phase = (await programmeMap(store, TODAY))!.phases[1]
    for (let index = 0; index < 10; index++) await skipWorkout(store)
    const earlier = await train(66, 11)
    const last = await train(66, 11)
    // "E bëra" i shënon të dyja dje në mesditë, plus një sekondë për set: e parafundit ka më shumë sete.
    await store.put('workout_sessions', { id: earlier, date: '2026-11-27', ended_at: '2026-11-27T11:00:20.000Z' })
    await store.put('workout_sessions', { id: last, date: '2026-11-27', ended_at: '2026-11-27T11:00:16.000Z' })
    expect(await closedStage(store, last)).toMatchObject({ kind: 'phase', blockId: phase.blockId })
    expect(await closedStage(store, earlier)).toBeNull()
  })
})

describe('closedStage në fund të programit', () => {
  it('blloku i fundit me një javë të vetme (deload): mbyllja e programit thuhet gjithsesi', async () => {
    const programId = await start('powerbuilding_5')
    const map = (await programmeMap(store, clock.date))!
    expect(map.phases.at(-1)!.weeks).toHaveLength(1)
    const total = map.phases.flatMap((phase) => phase.weeks.flatMap((week) => week.days)).length
    for (let index = 0; index < total - 1; index++) await skipWorkout(store)
    const last = await train(60, 5)
    expect((await activeProgram(store))!.pointer.completed).toBe(true)
    expect(await closedStage(store, last)).toEqual({ kind: 'programme', blockId: map.phases.at(-1)!.blockId, name: 'Powerbuilding', template: 'powerbuilding_5' })
    expect(programId).toBe(map.programId)
  }, 60_000)
})

describe('nextProgrammes', () => {
  it('rekomandimi dhe alternativa e parë, pa programin që sapo mbaroi; pa profil asnjë', async () => {
    expect(await nextProgrammes(store)).toEqual([])
    await saveTrainingProfile(store, { level: 'intermediate', goal: 'mass', place: 'gym' })
    await saveSex(store, 'male')
    const ids = await nextProgrammes(store)
    expect(ids).toHaveLength(2)
    expect(ids).not.toContain('shortcut_to_size')
  })

  it('kush u regjistrua si fillestar dhe mbaroi një program mesatar nuk kthehet te një për fillestarë', async () => {
    await saveTrainingProfile(store, { level: 'beginner', goal: 'mass', place: 'gym' })
    await saveSex(store, 'male')
    const ids = await nextProgrammes(store)
    expect(ids.map((id) => templateById(id).level)).toEqual(['intermediate', 'intermediate'])
  })

  it('me tri ditë në javë rekomandimi do të ishte për fillestarë: pas një programi mesatar nuk propozohet', async () => {
    await saveTrainingProfile(store, { level: 'intermediate', goal: 'mass', place: 'gym' })
    await saveSex(store, 'male')
    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, training_days: [1, 3, 5] })
    const ids = await nextProgrammes(store)
    expect(ids).toHaveLength(2)
    expect(ids.map((id) => templateById(id).level)).not.toContain('beginner')
  })
})

describe('programmeResult', () => {
  it('kur nis një program tjetër, rezultati i atij të mbaruar mbetet te harta e re', async () => {
    const first = (await programmeMap(store, TODAY))!
    const [state] = await store.all('program_state')
    await store.put('program_state', { id: state.id, completed_at: TODAY.toISOString() })
    clock.date = new Date(2026, 10, 9, 9, 0)
    await start('upper_lower_4')
    const map = (await programmeMap(store, clock.date))!
    expect(map.programId).not.toBe(first.programId)
    expect(map.pastRuns).toEqual([])
    expect(map.pastProgrammes).toEqual([{ programId: first.programId, programName: 'Shortcut to Size', run: 1, from: '2026-10-25', to: '2026-11-01', template: first.template }])
    expect(await programmeResult(store)).toBeNull()
    expect(await programmeResult(store, { programId: first.programId, run: 1 })).toMatchObject({ programId: first.programId, programName: 'Shortcut to Size', completed: true, done: 2 })
    expect(await programmeResult(store, { programId: 'mungon', run: 1 })).toBeNull()
  })

  it('një program i lënë në mes nuk quhet i mbaruar', async () => {
    await start('upper_lower_4')
    expect((await programmeMap(store, clock.date))!.pastProgrammes).toEqual([])
  })

  it('në fund: e gjithë xhiroja, me matjet në nisje dhe në fund; pas rinisjes mbetet te xhiroja e parë', async () => {
    await store.put('body_measurements', { date: '2026-10-26', weight_kg: 80, arm_left_cm: 36, arm_right_cm: 37 })
    let week = 0
    let last = ''
    const sessions: string[] = []
    while (!(await activeProgram(store))!.pointer.completed) {
      clock.date = new Date(2026, 10, 8 + 7 * week++, 18, 0)
      for (let day = 0; day < 3; day++) await skipWorkout(store)
      last = await train(60 + week, 10)
      sessions.push(last)
    }
    await store.put('body_measurements', { date: '2027-01-17', weight_kg: 82.4, arm_left_cm: 37, arm_right_cm: 38 })
    const map = (await programmeMap(store, clock.date))!
    expect(map).toMatchObject({ completed: true, endsOn: '2027-01-17' })
    expect(await closedStage(store, last)).toEqual({ kind: 'programme', blockId: map.phases[3].blockId, name: 'Shortcut to Size', template: 'shortcut_to_size' })
    // Faza e parë mbetet fazë edhe pasi programi mbaroi.
    expect(await closedStage(store, sessions[2])).toMatchObject({ kind: 'phase', name: 'Faza 1' })
    const result = (await programmeResult(store))!
    expect(result).toMatchObject({ run: 1, completed: true, weeks: 12, done: 13, planned: 52 })
    expect(result.body).toEqual([
      { key: 'weight', from: 80, to: 82.4, sides: 1 },
      { key: 'arm', from: 36.5, to: 37.5, sides: 2 },
    ])
    await restartProgram(store, map.phases[1].blockId)
    expect(await programmeResult(store)).toBeNull()
    expect((await programmeMap(store, clock.date))!.pastRuns).toEqual([{ programId: map.programId, programName: 'Shortcut to Size', run: 1, from: '2026-10-25', to: '2027-01-17', template: 'shortcut_to_size' }])
    expect((await programmeResult(store, { run: 1 }))!.done).toBe(13)
    // Pasqyrat e fazave të xhiros 1 hapen nga rezultati i saj (V253g).
    const past = (await programmeResult(store, { run: 1 }))!
    expect(past.phases.map((phase) => phase.name)).toContain('Faza 1')
    expect(await phaseReview(store, map.phases[1].blockId)).toBeNull()
    expect(await phaseReview(store, map.phases[1].blockId, { run: 1 })).toMatchObject({ name: 'Faza 1', weightsReady: false, next: null })
    // Edhe pasi programi nuk është më aktiv.
    await start('upper_lower_4')
    expect(await phaseReview(store, map.phases[1].blockId, { run: 1 })).toMatchObject({ name: 'Faza 1' })
    await switchProgram(store, map.programId)
    // Xhiroja e dytë nis nga Faza 1: java e teknikës nuk numërohet te plani.
    await train(70, 10)
    expect(await programmeResult(store)).toMatchObject({ run: 2, completed: false, done: 1, planned: 48 })
  })
})
