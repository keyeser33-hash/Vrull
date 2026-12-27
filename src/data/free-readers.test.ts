import { weekCount } from '@/friends/card'
import { grantHealthConsent } from '@/health/consent'
import { createFakeHealth } from '@/health/fake-plugin'
import { writeTrainingToHealth } from '@/health/training-writer'
import { currentI18n } from '@/i18n'
import { recordsAtTheTime } from '@/progress/history'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { MAX_WORKOUTS } from '../../supabase/functions/log-parse/shared'
import { achievementsView, newAchievements } from './achievements'
import { workoutContext } from './ai-box-training'
import { coachFacts } from './ai-coach'
import { createDatabase } from './db'
import { addFreeExercise, freeWorkouts, sessionSnapshot, setFreeSets, startFreeSession } from './free-session'
import { myCardPayload } from './friends'
import { historyOverview } from './history'
import { chooseDayType, postponeWorkout } from './day-choice'
import { dayTargets, nutritionDay } from './nutrition'
import { trainingProgress } from './progress'
import { activeProgramHome } from './programme'
import { completeOnboarding } from './profile'
import { reminderInput } from './reminders'
import { sessionCloseWeek } from './session-close'
import { createLocalStore, type LocalStore } from './store'
import { sessionStretch } from './stretching'
import { todayView } from './today'
import { finishWorkout, saveSet, sessionSummary, skipWorkout, startWorkout, trainingHistory, trainingSnapshot } from './training'
import { weekGoalsView, weekSummary } from './weekly-goals'
import { yearReviewOf } from './year-review'

// Çfarë është stërvitja e lirë (V231) për çdo lexues të `workout_sessions` dhe `set_logs`: tabela e raportit të tiketit,
// si prova. Dhe qindra stërvitje të sjella nga një app tjetër (V236b): në histori dhe rekorde, pa asnjë festim.
// Nëntor 2026: e diel 1; ditët e stërvitjes e diel, e hënë, e martë, e enjte.

const profile = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }
let clock = new Date(2026, 10, 1, 10, 0)
const at = (day: number, hours = 10) => (clock = new Date(2026, 10, day, hours, 0))
const pass = (minutes = 1) => (clock = new Date(clock.getTime() + minutes * 60_000))
let library: LibraryExercise[]

beforeAll(async () => {
  library = await loadLibrary()
})
beforeEach(() => {
  at(1)
  localStorage.clear()
})

const phone = () => createLocalStore(createDatabase(`readers-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })

/** Një stërvitje e lirë e mbyllur me krahë dhe shpatulla. */
async function free(store: LocalStore, weightKg = 30) {
  const sessionId = await startFreeSession(store)
  for (const name of ['Barbell Curl', 'Dumbbell Shoulder Press']) {
    const id = await addFreeExercise(store, sessionId, library.find((item) => item.name === name)!)
    await setFreeSets(store, sessionId, id, 1)
    const slot = (await sessionSnapshot(store))!.plan.slots.find((entry) => entry.exerciseId === id)!
    pass()
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg, reps: 10 })
  }
  pass()
  await finishWorkout(store, sessionId)
  return sessionId
}

async function programmeWorkout(store: LocalStore) {
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  pass()
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 50, reps: 12 })
  pass()
  await finishWorkout(store, sessionId)
  return sessionId
}

describe('me program aktiv', () => {
  let store: LocalStore
  let sessionId: string
  /** E hëna 2: dje stërvitja 1 e programit, sot një e lirë. */
  beforeEach(async () => {
    store = phone()
    await completeOnboarding(store, profile, () => clock)
    await programmeWorkout(store)
    at(2)
    sessionId = await free(store)
  })

  it('Sot: dita është stërvitur, por stërvitja e programit pret dhe treguesi nuk lëviz', async () => {
    const view = await todayView(store)
    expect(view).toMatchObject({ freeDone: true, mode: 'train' })
    expect(view.snapshot!.plan.dayNumber).toBe(2)
    const home = (await activeProgramHome(store, clock))!
    expect(home.doneDays).toBe(1)
    expect(home.days[1].date).toEqual(expect.any(Date))
    // Rikujtuesi i stërvitjes mbetet: e lira nuk e zëvendëson atë të programit.
    expect((await reminderInput(store, clock)).closedDates).not.toContain('2026-11-02')
  })

  it('qëllimi i javës: jashtë "N nga 4"; mbyllja pa javë', async () => {
    const goals = await weekGoalsView(store)
    expect(goals.training).toMatchObject({ done: 0, target: 4 })
    expect(await sessionCloseWeek(store, sessionId)).toBeNull()
    expect((await sessionSummary(store, sessionId))!).toMatchObject({ free: true, addedAfter: false, ordinal: 2 })
  })

  it('një ditë pushimi me stërvitje të lirë bëhet ditë stërvitjeje te ushqimi', async () => {
    at(4)
    expect((await nutritionDay(store, '2026-11-04', clock)).dayType).toBe('rest')
    await free(store)
    expect((await nutritionDay(store, '2026-11-04', clock)).dayType).toBe('training')
  })

  it('"Shtyje për nesër" dhe pastaj një e lirë: dita bëhet stërvitje te ushqimi, te Sot programi mbetet i shtyrë', async () => {
    const rest = (await dayTargets(store, '2026-11-02', 'rest'))!
    const training = (await dayTargets(store, '2026-11-02', 'training'))!
    expect(training.kcal).not.toBe(rest.kcal)
    at(3, 9)
    await postponeWorkout(store)
    expect((await nutritionDay(store, '2026-11-03', clock)).dayType).toBe('rest')
    at(3, 10)
    await free(store)
    const day = await nutritionDay(store, '2026-11-03', clock)
    expect(day).toMatchObject({ dayType: 'training', dayTypeManual: false, targets: { kcal: training.kcal } })
    expect((await dayTargets(store, '2026-11-03'))!.kcal).toBe(training.kcal)
    expect(await todayView(store)).toMatchObject({ postponed: true, freeDone: true, trainingDay: true })
    // Edhe grafiku i ushqimit e krahason me objektivat e ditës së stërvitjes.
    expect((await trainingProgress(store, clock)).compliance.at(-1)).toMatchObject({ date: '2026-11-03', target: training.kcal })
    // Pushimi që e zgjedh përdoruesi te Ushqimi mbetet, dhe kthehet sërish në stërvitje.
    await chooseDayType(store, '2026-11-03', 'rest')
    expect(await nutritionDay(store, '2026-11-03', clock)).toMatchObject({ dayType: 'rest', dayTypeManual: true })
    await chooseDayType(store, '2026-11-03', 'training')
    expect((await nutritionDay(store, '2026-11-03', clock)).dayType).toBe('training')
  })

  it('e lira para shtyrjes njësoj; pushimi i zgjedhur me dorë para shtyrjes ose pa shtyrje mbetet', async () => {
    // Sot (e hënë 2) e lira u bë para shtyrjes.
    await postponeWorkout(store)
    expect((await nutritionDay(store, '2026-11-02', clock)).dayType).toBe('training')
    at(5, 9)
    await chooseDayType(store, '2026-11-05', 'rest')
    at(5, 10)
    await free(store)
    expect((await nutritionDay(store, '2026-11-05', clock)).dayType).toBe('rest')
    await postponeWorkout(store)
    expect((await nutritionDay(store, '2026-11-05', clock)).dayType).toBe('rest')
  })

  it('Sot: stërvitja e programit dhe e lira e së njëjtës ditë dalin të dyja; ritmi hap atë të programit', async () => {
    pass(60)
    const own = await programmeWorkout(store)
    pass(60)
    const later = await free(store)
    const view = await todayView(store)
    expect(view.doneToday).toEqual([own, later])
    expect(view.week.find((day) => day.today)!.sessionId).toBe(own)
  })

  it('Historiku: te java e programit ku ra, pa hyrë te "N nga 4", me emrin nga muskujt', async () => {
    const overview = await historyOverview(store)
    expect(overview).toMatchObject({ total: 2, looseWeeks: [] })
    const [week] = overview.weeks
    expect(week.sessions.map((session) => session.free)).toEqual([true, false])
    expect(week.done).toBe(1)
    expect(week.sessions[0]).toMatchObject({ id: sessionId, dayNumber: null, dayName: 'free:arms,shoulders', blockName: null })
  })

  it('grupi, trajneri, shtrirja dhe Health Connect e thonë me emrin e saj', async () => {
    const [card] = (await myCardPayload(store)).sessions
    expect(card).toMatchObject({ dayName: 'Krahë, shpatulla', freeName: 'free:arms,shoulders', sets: 2 })
    expect(await coachFacts(store, clock, currentI18n())).toContain('rahë, shpatulla')
    expect(await sessionStretch(store, sessionId)).not.toBeNull()
    grantHealthConsent(store.userId()!)
    const health = createFakeHealth({ granted: { steps: true, sleep: true, restingHeartRate: true, writeExercise: true } })
    const write = vi.spyOn(health, 'writeExercise')
    expect(await writeTrainingToHealth(health, store, { kind: 'session', sessionId, dayId: null, startedAt: '2026-11-02T10:00:00.000Z', endedAt: '2026-11-02T11:00:00.000Z' })).toBe(true)
    expect(write.mock.calls).toEqual([[expect.objectContaining({ title: 'Krahë, shpatulla' })]])
  })

  it('kutia "Trego me fjalë": setet e së lirës janë te konteksti, pa një vend programi', async () => {
    const { workouts, refs } = await workoutContext(store, '2026-11-02', currentI18n())
    // Edhe stërvitja e radhës e programit ka Barbell Curl: e lira njihet nga emri i saj.
    const free = workouts.find((workout) => workout.label === 'Krahë, shpatulla')!
    expect(free).toMatchObject({ date: '2026-11-02', status: 'done', exercises: [{ name: 'Barbell Curl' }, { name: 'Dumbbell Shoulder Press' }] })
    expect(refs.workouts.get(free.ref)).toMatchObject({ sessionId, slots: [{ slotId: null }, { slotId: null }] })
  })

  it('kutia: të programit dhe të lirat sipas datës, aq sa lexon serveri, me të radhën', async () => {
    // Tetë stërvitje në shtatë ditë: më e vjetra (dita 1, e programit) mbetet jashtë, e reja e programit brenda.
    for (const day of [3, 5, 7]) {
      at(day, 9)
      await free(store)
      at(day, 18)
      await programmeWorkout(store)
    }
    const { workouts, refs } = await workoutContext(store, '2026-11-08', currentI18n())
    expect(workouts).toHaveLength(MAX_WORKOUTS)
    expect(workouts[0]).toMatchObject({ ref: 'w1', date: null, status: 'next' })
    expect(workouts.slice(1).map((workout) => [workout.date, workout.label === 'Krahë, shpatulla'])).toEqual([
      ['2026-11-07', false], ['2026-11-07', true], ['2026-11-05', false], ['2026-11-05', true], ['2026-11-03', false], ['2026-11-03', true], ['2026-11-02', true],
    ])
    expect(workouts.map((workout) => refs.workouts.has(workout.ref))).not.toContain(false)
  })

  it('Miqtë: e lira numërohet te java e grupit edhe me program aktiv, ndryshe nga "N nga 4" (V89, V231c)', async () => {
    expect((await weekGoalsView(store)).training).toMatchObject({ done: 0, free: 1 })
    expect(weekCount(await myCardPayload(store), '2026-11-02')).toBe(1)
  })
})

it('vargu: një javë që programi s’e arriti mbahet nga e lira, por qëllimi i saj mbetet i paarritur', async () => {
  const store = phone()
  await completeOnboarding(store, profile, () => clock)
  // Java 2–8 nëntor (e hëna): tri të programit dhe një e lirë; java pas saj ende bosh.
  for (const day of [2, 3, 5]) {
    at(day)
    await programmeWorkout(store)
  }
  at(6)
  await free(store)
  at(9)
  const summary = (await weekSummary(store, '2026-11-02'))!
  expect(summary.goals.training).toMatchObject({ done: 3, target: 4 })
  expect(summary.training.sessions).toBe(4)
  expect((await weekGoalsView(store)).streak).toBe(1)
})

it('një xhiro e mbaruar dhe një e lirë pas saj: programi mbetet i mbaruar', async () => {
  const store = phone()
  await completeOnboarding(store, profile, () => clock)
  for (let guard = 0; guard < 80 && !(await trainingSnapshot(store))!.completed; guard++) await skipWorkout(store)
  at(3)
  await free(store)
  expect((await trainingSnapshot(store))!.completed).toBe(true)
  expect(await todayView(store)).toMatchObject({ freeDone: true })
})

describe('pa program aktiv', () => {
  it('numërohet te java, dhe Sot e tregon', async () => {
    const store = phone()
    await completeOnboarding(store, profile, () => clock)
    const settings = (await store.all('user_settings'))[0]
    await store.put('user_settings', { id: settings.id, active_program_id: null })
    at(2)
    const sessionId = await free(store)
    expect((await weekGoalsView(store)).training).toMatchObject({ done: 1, target: 4 })
    expect(await todayView(store)).toMatchObject({ mode: 'none', freeDone: true })
    const overview = await historyOverview(store)
    expect(overview).toMatchObject({ total: 1, weeks: [], looseWeeks: [{ monday: '2026-11-02', sessions: [{ id: sessionId }] }] })
    // Pa "Java" e programit te mbyllja, edhe këtu (V231f).
    expect(await sessionCloseWeek(store, sessionId)).toBeNull()
  })
})

describe('qindra stërvitje nga një app tjetër (V236b)', () => {
  /** 300 stërvitje, një çdo dy ditë nga marsi 2025, me peshën që rritet: si i shkruan importi. */
  async function imported(store: LocalStore) {
    const exercise = await store.put('exercises', { name: 'Imported Curl', primary_muscles: ['biceps'], secondary_muscles: [], equipment: 'barbell', tracking: 'weight_reps', library_id: null })
    const start = Date.UTC(2025, 2, 3, 17)
    for (let index = 0; index < 300; index++) {
      const from = new Date(start + index * 2 * 86_400_000)
      const session = await store.put('workout_sessions', {
        program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed',
        date: from.toISOString().slice(0, 10), started_at: from.toISOString(), ended_at: new Date(from.getTime() + 3_600_000).toISOString(),
      })
      await store.put('set_logs', {
        session_id: session.id, exercise_id: exercise.id, slot_id: null, position: 0, set_number: 1,
        weight_kg: 20 + index * 0.1, reps: 10, seconds: null, rir: null, is_warmup: false, technique: 'none', segments: [], logged_at: new Date(from.getTime() + 600_000).toISOString(),
      })
    }
    return exercise.id
  }

  it('hyjnë te Historiku, rekordet dhe viti; asnjë arritje, varg, kartë miku apo numër rendor', async () => {
    const store = phone()
    await completeOnboarding(store, profile, () => clock)
    const own = await programmeWorkout(store)
    const { streak } = await weekGoalsView(store)
    const exerciseId = await imported(store)

    const overview = await historyOverview(store)
    expect(overview.total).toBe(301)
    expect(overview.first).toBe('2025-03-03')
    const loose = overview.looseWeeks.reduce((sum, week) => sum + week.sessions.length, 0)
    expect(loose + overview.weeks.reduce((sum, week) => sum + week.sessions.length, 0)).toBe(301)
    expect(new Set(overview.looseWeeks.map((week) => week.monday)).size).toBe(overview.looseWeeks.length)

    const history = await trainingHistory(store)
    expect(history.sets.filter((set) => set.exerciseId === exerciseId)).toHaveLength(300)
    expect(recordsAtTheTime(history.sets).size).toBeGreaterThan(200)
    expect((await yearReviewOf(store, 2025))!.sessions).toBeGreaterThan(100)

    // Asnjë festim: si të mos kishin ardhur.
    expect((await newAchievements(store, { since: '2000-01-01T00:00:00.000Z' })).map((entry) => entry.key)).not.toContain('sessions_25')
    const earned = (await achievementsView(store)).achievements.filter((entry) => entry.earnedOn)
    expect(earned.map((entry) => entry.key).filter((key) => /sessions|streak|record/.test(key))).toEqual([])
    expect((await weekGoalsView(store)).streak).toBe(streak)
    expect((await myCardPayload(store)).sessions).toHaveLength(1)
    expect((await sessionSummary(store, own))!.ordinal).toBe(1)
    // Fleta e Programit i ofron si stërvitje të bëra më parë, një herë për të njëjtat ushtrime.
    expect(await freeWorkouts(store)).toHaveLength(1)
  })
})
