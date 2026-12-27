import { sampleWeek, type TestClock, TODAY } from '@/routes/programme-test-setup'
import { blockOutline } from '@/program/template-facts'
import { templateById } from '@/program/templates'
import { pickToday } from './day-choice'
import { createDatabase } from './db'
import { weekReview } from './programme'
import { closedStage, programmeMap } from './programme-map'
import { restartFinished, startTemplate } from './program-start'
import type { TemplateNames } from './program-editor'
import { createLocalStore, type LocalStore } from './store'
import { activeProgram, finishWorkout, programView, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { saveWorkoutAfter, workoutAfter } from './workout-after'

// Programi nga fillimi te fundi (V271), mbi Shortcut to Size.

const clock: TestClock = { date: TODAY }
let store: LocalStore
beforeEach(async () => {
  clock.date = TODAY
  store = createLocalStore(createDatabase(`end-${crypto.randomUUID()}`), { userId: () => 'u', now: () => clock.date })
  await sampleWeek(store, clock)
})

const NAMES = {
  program: { powerbuilding_5: 'Powerbuilding', upper_lower_4: 'Upper/Lower' },
  block: { base: 'Bazat', strength: 'Forca', volume: 'Vëllimi', peak: 'Kulmi', deload: 'Ulja' },
  day: { squat: 'Squat' },
} as unknown as TemplateNames

const nextDay = () => (clock.date = new Date(clock.date.getFullYear(), clock.date.getMonth(), clock.date.getDate() + 1, 17, 0))

async function train() {
  nextDay()
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 66, reps: 9, rir: null })
  await finishWorkout(store, sessionId)
  return sessionId
}

/** Te java e fundit e Faza 1, me Stërvitjen 4 të bërë e para ("Bëje sot këtë"). */
async function fourthFirst() {
  for (let index = 0; index < 8; index++) await skipWorkout(store)
  const view = (await programView(store))!
  const week = view.overview.weeks[view.overview.currentWeek]
  expect([week.blockName, week.week]).toEqual(['Faza 1', 4])
  nextDay()
  expect(await pickToday(store, { blockId: week.blockId, week: week.week, dayId: week.days[3].dayId })).toBe(true)
  clock.date = new Date(clock.date.getTime() - 86_400_000)
  const fourth = await train()
  return { blockId: week.blockId, fourth }
}

describe('mbyllja e fazës kur java e fundit u rendit ndryshe (V271a)', () => {
  it('karta del te stërvitja që u mbyll e fundit, jo te e fundit sipas vendit', async () => {
    const { blockId, fourth } = await fourthFirst()
    const first = await train()
    const second = await train()
    const third = await train()
    expect(await closedStage(store, third)).toMatchObject({ kind: 'phase', blockId })
    for (const other of [fourth, first, second]) expect(await closedStage(store, other)).toBeNull()
  })

  it('edhe kur e fundit u shënua me "E bëra, po e shënoj" për dje', async () => {
    const { blockId, fourth } = await fourthFirst()
    await train()
    await train()
    nextDay()
    nextDay()
    const yesterday = '2026-11-' + String(clock.date.getDate() - 1).padStart(2, '0')
    const table = (await workoutAfter(store))!
    const logged = (await saveWorkoutAfter(store, yesterday, table.rows.map((row) => ({ ...row, done: true, sets: row.sets.map((set) => ({ ...set, weightKg: set.weightKg ?? 40, reps: set.reps ?? 8 })) }))))!
    expect(await closedStage(store, logged)).toMatchObject({ kind: 'phase', blockId })
    expect(await closedStage(store, fourth)).toBeNull()
  })

  it('kur e fundit e hapur kapërcehet, asnjë përmbledhje nuk e tregon kartën', async () => {
    const { fourth } = await fourthFirst()
    const first = await train()
    const second = await train()
    nextDay()
    await skipWorkout(store)
    expect((await programView(store))!.overview.weeks[(await programView(store))!.overview.currentWeek].blockName).toBe('Faza 2')
    for (const session of [fourth, first, second]) expect(await closedStage(store, session)).toBeNull()
  })

  it('dy telefona me të njëjtën stërvitje: karta del vetëm një herë', async () => {
    const { fourth } = await fourthFirst()
    await train()
    await train()
    const third = await train()
    const row = (await store.get('workout_sessions', third))!
    const twin = await store.put('workout_sessions', { program_id: row.program_id, run: row.run, block_id: row.block_id, week: row.week, day_id: row.day_id, date: row.date, status: 'completed', started_at: row.started_at, ended_at: row.ended_at })
    const shown = []
    for (const session of [fourth, third, twin.id]) if (await closedStage(store, session)) shown.push(session)
    expect(shown).toHaveLength(1)
    // Njëra nga dy kopjet e së fundit, jo Stërvitja 4 që qëndron e fundit sipas vendit.
    expect([third, twin.id]).toContain(shown[0])
  })
})

describe('Peshat e javës me një stërvitje tjetër për sot (V271e)', () => {
  it('nisin prej sotit dhe e para është ajo', async () => {
    for (let index = 0; index < 4; index++) await skipWorkout(store)
    nextDay()
    const view = (await programView(store))!
    const week = view.overview.weeks[view.overview.currentWeek]
    expect(await pickToday(store, { blockId: week.blockId, week: week.week, dayId: week.days[3].dayId })).toBe(true)
    const review = (await weekReview(store, clock.date))!
    expect(review.week.week).toBe(week.week)
    expect(review.days[0]).toMatchObject({ dayNumber: 4, date: expect.any(Date) })
    expect(review.days[0].date!.getDate()).toBe(clock.date.getDate())
    expect(review.days.map((day) => day.dayNumber)).toEqual([4, 1, 2, 3])
  })

  // Me një stërvitje të bërë këtë javë faqja kalon te java pasardhëse; stërvitje të bëra ka vetëm pas një kthimi prapa të treguesit.
  it('pas kthimit një javë prapa, stërvitjet e bëra mbeten te vendi i tyre dhe java nuk datohet nga e treta', async () => {
    for (let index = 0; index < 4; index++) await skipWorkout(store)
    const [before] = await store.where('program_state', 'program_id', (await programView(store))!.programId)
    for (let index = 0; index < 4; index++) await skipWorkout(store)
    await train()
    await train()
    await store.put('program_state', { id: before.id, week: before.week, block_id: before.block_id, day_id: before.day_id })
    nextDay()
    const review = (await weekReview(store, clock.date))!
    expect(review.days.map((day) => day.dayNumber)).toEqual([1, 2, 3, 4])
    expect(review.days.map((day) => day.date === null)).toEqual([true, true, false, false])
  })
})

describe('rinisja e një programi të mbaruar (V271b)', () => {
  it('bëhet aktiv me xhiro të re nga e para; xhiroja e vjetër mbetet; tjetri ndalet vetëm kështu', async () => {
    const finished = await startTemplate(store, 'powerbuilding_5', NAMES)
    await train()
    const total = templateById('powerbuilding_5').program
    const count = total.blocks.reduce((sum, block) => sum + block.weeks, 0) * total.days.length
    for (let index = 0; index < count - 1; index++) await skipWorkout(store)
    expect((await activeProgram(store))!.pointer.completed).toBe(true)
    nextDay()
    await startTemplate(store, 'upper_lower_4', NAMES)
    nextDay()
    await restartFinished(store, finished)
    const loaded = (await activeProgram(store))!
    expect(loaded.row.id).toBe(finished)
    expect(loaded.pointer).toMatchObject({ completed: false, run: 2, week: 1 })
    expect((await programmeMap(store, clock.date))!.pastRuns).toMatchObject([{ run: 1 }])
  }, 60_000)
})

describe('harta: intervali i ushtrimeve kryesore (V271c)', () => {
  it('Upper/Lower: 6–8 te Bazat dhe 4–6 te Forca, si faqja e programit, me ndihmësit poshtë', async () => {
    await startTemplate(store, 'upper_lower_4', NAMES)
    const map = (await programmeMap(store, clock.date))!
    expect(map.phases.map((phase) => phase.weeks[0].target.main)).toEqual(blockOutline(templateById('upper_lower_4')).map((block) => block.reps))
    expect(map.phases[1].weeks[0].target.others).toContainEqual(expect.objectContaining({ range: { min: 10, max: 12 } }))
  })
})
