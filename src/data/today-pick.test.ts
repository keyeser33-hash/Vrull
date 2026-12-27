import { currentI18n } from '@/i18n'
import { localDate } from '@/lib/calendar'
import { pauseKey } from '@/program/pause'
import { todayPickKey } from '@/program/today-pick'
import { planReminders } from '@/reminders/plan'
import { widgetSnapshot } from '@/widget/widget-data'
import { createDatabase } from './db'
import { pickToday, postponeWorkout, unpickToday } from './day-choice'
import { plannedWorkout } from './day-detail'
import { nutritionDay, setDayType } from './nutrition'
import { endPause, startPause } from './pause'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { programmeMap } from './programme-map'
import { reminderInput } from './reminders'
import { daySessions } from './session-days'
import { createLocalStore, type LocalStore } from './store'
import { todayOffer } from './today-workout'
import { todayView } from './today'
import {
  closeForgottenSessions,
  finishWorkout,
  openSessionStrip,
  plannedWorkoutMinutes,
  programView,
  restoreSkipped,
  saveSet,
  skipWorkout,
  startWorkout,
  trainingSnapshot,
  type WorkoutPlace,
  workoutRecord,
} from './training'
import { weekWeightsView, workoutWeights } from './week-weights'
import { weekGoalsView } from './weekly-goals'

// "Bëje sot këtë" (V242) mbi bazën. Shortcut to Size, ditët e hënë, e martë, e enjte, e premte; nëntor 2026: e hënë 2,
// e mërkurë 4, e enjte 5, e premte 6, e hënë 9.

const at = (day: number, hours = 10, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(2, 9)
let store: LocalStore

beforeEach(async () => {
  clock = at(2, 9)
  store = createLocalStore(createDatabase(`today-pick-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

/** Vendet e javës së parë të programit (katër ditë). */
async function places(): Promise<WorkoutPlace[]> {
  const [week] = (await programView(store))!.overview.weeks
  return week.days.map((day) => ({ blockId: week.blockId, week: week.week, dayId: day.dayId }))
}

const statuses = async () => (await programView(store))!.overview.weeks[0].days.map((day) => day.status)
const todayNumber = async () => (await trainingSnapshot(store))!.plan.dayNumber
const storedDay = async () => (await store.all('program_state'))[0].day_id

async function addSet(sessionId: string) {
  const [first] = (await trainingSnapshot(store))!.plan.slots
  return saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
}

async function train() {
  const sessionId = await startWorkout(store)
  await addSet(sessionId)
  clock = new Date(clock.getTime() + 60 * 60_000)
  await finishWorkout(store, sessionId)
  return sessionId
}

describe('"Bëje sot këtë"', () => {
  it('çdo faqe thotë stërvitjen e zgjedhur, dhe radha e ruajtur nuk lëviz', async () => {
    const [first, , , fourth] = await places()
    expect(await pickToday(store, fourth)).toBe(true)

    expect(await storedDay()).toBe(first.dayId)
    expect(await todayNumber()).toBe(4)
    expect(await statuses()).toEqual(['upcoming', 'upcoming', 'upcoming', 'next'])
    const view = await todayView(store)
    expect([view.mode, view.snapshot!.plan.dayNumber]).toEqual(['train', 4])

    // Datat: e zgjedhura sot, të tjerat me radhë pas saj.
    const home = (await activeProgramHome(store, clock))!
    expect(home.next!.dayId).toBe(fourth.dayId)
    expect(home.days.map((day) => day.date && localDate(day.date))).toEqual(['2026-11-03', '2026-11-05', '2026-11-06', '2026-11-02'])
    const map = (await programmeMap(store, clock))!
    expect(map.phases[0].weeks[0].days.map((day) => day.date)).toEqual(['2026-11-03', '2026-11-05', '2026-11-06', '2026-11-02'])
    expect((await plannedWorkout(store, 0))!.plan.dayNumber).toBe(4)
    expect((await plannedWorkout(store, 1))!.plan.dayNumber).toBe(1)
    expect((await plannedWorkout(store, 3))!.plan.dayNumber).toBe(3)

    // Peshat e javës janë po ato të javës; ato të stërvitjes vijnë për ditën e zgjedhur.
    expect((await weekWeightsView(store))!.week).toEqual({ blockId: first.blockId, week: 1 })
    expect((await workoutWeights(store, view.snapshot!.plan)).size).toBeGreaterThan(0)

    // Widget-i dhe rikujtuesit.
    const { t } = currentI18n()
    const widget = await widgetSnapshot(store, currentI18n())
    expect(JSON.stringify(widget.frames[0])).toContain(t('plan.stsDay.4'))
    const reminders = planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => item.kind === 'training')
    expect(reminders.find((item) => localDate(item.at) === '2026-11-02')?.title ?? '').not.toContain('Stërvitja 1')
  })

  it('nga nesër rikujtuesi thotë radhën e programit', async () => {
    const [, , , fourth] = await places()
    await pickToday(store, fourth)
    // Pas njoftimit të mëngjesit të sotëm: i pari me emër është ai i së nesërmes.
    const input = await reminderInput(store, clock)
    expect([input.nextWorkout?.dayNumber, input.queuedWorkout?.dayNumber]).toEqual([4, 1])
    const tomorrow = planReminders(input, currentI18n()).find((item) => item.kind === 'training' && localDate(item.at) === '2026-11-03')
    expect(tomorrow?.title).toContain('Stërvitja 1')
  })

  it('pas mbylljes treguesi mbetet te e para e pabërë; asgjë nuk quhet e kapërcyer, dhe e bëra nuk përsëritet', async () => {
    const [first, , , fourth] = await places()
    await pickToday(store, fourth)
    const sessionId = await train()
    expect(await store.get('workout_sessions', sessionId)).toMatchObject({ day_id: fourth.dayId, status: 'completed', date: '2026-11-02' })
    expect(await storedDay()).toBe(first.dayId)
    expect(await statuses()).toEqual(['next', 'upcoming', 'upcoming', 'done'])
    expect((await todayView(store)).mode).toBe('done')
    expect((await weekGoalsView(store)).training.done).toBe(1)

    for (const day of [3, 5, 6]) {
      clock = at(day, 18)
      await train()
    }
    // Java u mbyll: java tjetër, dita e parë.
    const { pointer } = (await programView(store))!
    expect(pointer.dayId).toBe(first.dayId)
    expect(pointer.blockId).not.toBe(first.blockId)
    expect((await store.all('workout_sessions')).map((row) => row.status)).toEqual(['completed', 'completed', 'completed', 'completed'])
  })

  it('kur dita kalon pa stërvitje, zgjedhja zhduket vetë', async () => {
    const [, , , fourth] = await places()
    await pickToday(store, fourth)
    clock = at(3, 0, 1)
    expect(await todayNumber()).toBe(1)
    expect(await statuses()).toEqual(['next', 'upcoming', 'upcoming', 'upcoming'])
  })

  it('një seancë e nisur para mesnatës mbetet e hapur pas saj', async () => {
    const [first, , , fourth] = await places()
    clock = at(2, 23, 30)
    await pickToday(store, fourth)
    const sessionId = await startWorkout(store)
    clock = at(3, 0, 10)
    // Pa asnjë set ende: ora e mesnatës nuk e heq nga dora.
    expect((await trainingSnapshot(store))!.session?.id).toBe(sessionId)
    await addSet(sessionId)
    clock = at(3, 1)
    expect((await openSessionStrip(store))?.id).toBe(sessionId)
    expect((await daySessions(store)).map((row) => row.id)).toEqual([sessionId])
    await finishWorkout(store, sessionId)
    expect(await storedDay()).toBe(first.dayId)
    expect(await todayNumber()).toBe(1)
  })

  it('e nisur dhe e lënë bosh, të nesërmen nuk e mban zgjedhjen', async () => {
    const [, , , fourth] = await places()
    await pickToday(store, fourth)
    await startWorkout(store)
    clock = at(3, 9)
    expect((await trainingSnapshot(store))!.session).toBeNull()
    expect(await todayNumber()).toBe(1)
    expect(await daySessions(store)).toEqual([])
  })

  it('e harruar me sete mbyllet vetë si e bërë, pa lëvizur radhën', async () => {
    const [first, , , fourth] = await places()
    await pickToday(store, fourth)
    const sessionId = await startWorkout(store)
    await addSet(sessionId)
    clock = at(3, 9)
    await closeForgottenSessions(store)
    expect((await store.get('workout_sessions', sessionId))!.status).toBe('completed')
    expect(await storedDay()).toBe(first.dayId)
    expect(await statuses()).toEqual(['next', 'upcoming', 'upcoming', 'done'])
  })

  it('një ditë pushimi bëhet ditë stërvitjeje vetëm atë ditë: Sot, ushqimi dhe orët e vakteve', async () => {
    const [, , , fourth] = await places()
    clock = at(4, 9)
    expect((await todayView(store)).mode).toBe('rest')
    const rest = await nutritionDay(store, '2026-11-04', clock)
    await pickToday(store, fourth)
    expect((await todayView(store)).mode).toBe('train')
    const training = await nutritionDay(store, '2026-11-04', clock)
    expect([rest.dayType, training.dayType]).toEqual(['rest', 'training'])
    expect(training.dayTypeManual).toBe(false)
    expect(await plannedWorkoutMinutes(store)).toBeGreaterThan(0)
    // Pa stërvitje e mërkura është sërish pushim: asnjë ditë e humbur.
    clock = at(5, 9)
    expect((await nutritionDay(store, '2026-11-04', clock)).dayType).toBe('rest')
    expect((await todayView(store)).missed).toBeNull()
  })

  it('"Kthehu te radha" kthen edhe pushimin e zgjedhur me dorë', async () => {
    const [first, , , fourth] = await places()
    await setDayType(store, '2026-11-02', 'rest')
    await pickToday(store, fourth)
    expect((await todayView(store)).mode).toBe('train')
    expect(await unpickToday(store)).toBe(true)
    expect((await todayView(store)).mode).toBe('rest')
    expect(await todayNumber()).toBe(1)
    // Zgjedhja e vetë radhës bën të njëjtën gjë.
    await pickToday(store, fourth)
    expect(await pickToday(store, first)).toBe(true)
    expect(await todayNumber()).toBe(1)
  })

  it('nuk mundet me një seancë të hapur me sete, për një stërvitje të bërë, ose një javë tjetër', async () => {
    const [, second, , fourth] = await places()
    const sessionId = await startWorkout(store)
    await addSet(sessionId)
    expect(await pickToday(store, fourth)).toBe(false)
    expect((await todayOffer(store, fourth))?.blocked).toBe(true)
    await finishWorkout(store, sessionId)
    // Sot u stërvit: butoni nuk del.
    expect(await todayOffer(store, fourth)).toBeNull()
    clock = at(3, 9)
    expect(await pickToday(store, (await places())[0])).toBe(false)
    expect(await pickToday(store, { ...fourth, week: 9 })).toBe(false)
    expect(await todayOffer(store, second)).toBeNull()
    // Me seancën e zgjedhur të nisur me sete, zgjedhja nuk hiqet.
    await pickToday(store, fourth)
    await addSet(await startWorkout(store))
    expect(await unpickToday(store)).toBe(false)
  })

  it('kapërcimi, shtyrja dhe "Ktheje" e lënë radhën në rregull', async () => {
    const [first, second, , fourth] = await places()
    await pickToday(store, fourth)
    // Kapërcehet ajo që tregon Sot; radha mbetet.
    await skipWorkout(store)
    expect(await statuses()).toEqual(['next', 'upcoming', 'upcoming', 'skipped'])
    expect(await storedDay()).toBe(first.dayId)
    expect((await todayView(store)).mode).toBe('skipped')
    // E kthyer pa sete rri te vendi i saj.
    const record = await workoutRecord(store, fourth)
    expect(await restoreSkipped(store, record!.sessionId!)).toBe(true)
    expect(await storedDay()).toBe(first.dayId)

    // "Shtyje për nesër" shtyn radhën e programit.
    clock = at(2, 11)
    await pickToday(store, second)
    expect(await postponeWorkout(store)).toBe(true)
    expect(await todayNumber()).toBe(1)
    expect((await todayView(store)).postponed).toBe(true)
    // Zgjedhja e një tjetre e heq shtyrjen.
    await pickToday(store, fourth)
    expect((await todayView(store)).postponed).toBe(false)
  })

  it('telefoni tjetër e lexon nga cilësimet; radha e tij e hapur me sete del para saj', async () => {
    const [first, , , fourth] = await places()
    await pickToday(store, fourth)
    const [settings] = await store.all('user_settings')
    expect((settings.reminders as Record<string, unknown>)[todayPickKey('2026-11-02')]).toMatchObject({ dayId: fourth.dayId, blockId: fourth.blockId, week: 1, run: 1 })
    // Erdhi një seancë e radhës me një set nga telefoni tjetër.
    const session = await store.put('workout_sessions', { program_id: settings.active_program_id, run: 1, block_id: first.blockId, week: 1, day_id: first.dayId, date: '2026-11-02', status: 'in_progress', started_at: clock.toISOString() })
    expect(await todayNumber()).toBe(4)
    await store.put('set_logs', { session_id: session.id, slot_id: null, exercise_id: crypto.randomUUID(), position: 0, set_number: 1, reps: 5, technique: 'none', logged_at: clock.toISOString() })
    expect((await trainingSnapshot(store))!.session?.id).toBe(session.id)
    // Mbahen vetëm zgjedhjet e freskëta.
    await finishWorkout(store, session.id)
    clock = at(5, 9)
    expect(await pickToday(store, (await places())[2])).toBe(true)
    const keys = Object.keys((await store.all('user_settings'))[0].reminders as object).filter((key) => key.startsWith('today_pick:'))
    expect(keys).toEqual(['today_pick:2026-11-05'])
  })
})

describe('zgjedhja dhe pauza', () => {
  const trainingToday = async (date: string) => planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => item.kind === 'training' && localDate(item.at) === date)
  const beforeWorkout = async (date: string) => planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => localDate(item.at) === date && item.key?.endsWith('|pre_workout'))

  it('një pauzë nga sot e heq zgjedhjen: ushqimi, rikujtuesit dhe "programi vazhdon me"', async () => {
    const [first, , , fourth] = await places()
    clock = at(4, 9)
    await pickToday(store, fourth)
    expect((await beforeWorkout('2026-11-04')).length).toBeGreaterThan(0)
    await startPause(store, { reason: 'illness', returnsOn: '2026-11-09' })
    expect((await nutritionDay(store, '2026-11-04', clock)).dayType).toBe('rest')
    expect(await beforeWorkout('2026-11-04')).toEqual([])
    expect(await trainingToday('2026-11-04')).toEqual([])
    const view = await todayView(store)
    expect([view.paused?.returnsOn, view.trainingDay, view.snapshot!.pointer.dayId]).toEqual(['2026-11-09', false, first.dayId])
    // Kthimi po atë ditë: e mërkura është sërish pushim, me radhën e programit.
    await endPause(store)
    expect((await todayView(store)).mode).toBe('rest')
  })

  it('një pauzë që vjen nga telefoni tjetër vlen mbi zgjedhjen e këtij', async () => {
    const [, , , fourth] = await places()
    for (const day of [4, 5]) {
      clock = at(day, 9)
      await pickToday(store, fourth)
      const [settings] = await store.all('user_settings')
      await store.patchKeys('user_settings', settings.id, 'reminders', { [pauseKey(localDate(clock))]: { to: null, reason: 'illness', at: clock.toISOString() } })
      expect((await nutritionDay(store, localDate(clock), clock)).dayType).toBe('rest')
      expect(await beforeWorkout(localDate(clock))).toEqual([])
      await store.patchKeys('user_settings', settings.id, 'reminders', { [pauseKey(localDate(clock))]: undefined })
    }
  })

  it('një pauzë që nis nesër e lë stërvitjen e sotme', async () => {
    const [, , , fourth] = await places()
    clock = at(4, 9)
    await pickToday(store, fourth)
    const sessionId = await startWorkout(store)
    await addSet(sessionId)
    await startPause(store, { reason: 'travel', returnsOn: null })
    expect((await trainingSnapshot(store))!.session?.id).toBe(sessionId)
    expect((await nutritionDay(store, '2026-11-04', clock)).dayType).toBe('training')
  })
})

describe('zgjedhja me seancën e radhës të hapur bosh', () => {
  const reminder = async () => planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => item.kind === 'training' && localDate(item.at) === '2026-11-02')

  it('rikujtuesi i stërvitjes së zgjedhur vjen, deri sa ajo niset', async () => {
    const [first, , , fourth] = await places()
    const empty = await startWorkout(store)
    expect(await reminder()).toEqual([])
    clock = at(2, 9, 5)
    await pickToday(store, fourth)
    expect(await daySessions(store)).toEqual([])
    expect(await reminder()).toHaveLength(1)
    // "Kthehu te radha": seanca bosh është sërish ajo e sotmja.
    await unpickToday(store)
    expect((await daySessions(store)).map((row) => [row.id, row.day_id])).toEqual([[empty, first.dayId]])
    await pickToday(store, fourth)
    const picked = await startWorkout(store)
    expect((await daySessions(store)).map((row) => row.id)).toEqual([picked])
    expect(await reminder()).toEqual([])
  })
})

describe('fleta "Bëje sot këtë"', () => {
  it('thotë stërvitjen, atë që pret dhe ditën e saj', async () => {
    const [first, , , fourth] = await places()
    expect(await todayOffer(store, first)).toBeNull()
    expect(await todayOffer(store, fourth)).toMatchObject({ kind: 'pick', blocked: false, workout: { dayNumber: 4, theme: 'legs' }, other: { dayNumber: 1, theme: 'chest' }, otherOn: '2026-11-03', soon: null })
    await pickToday(store, fourth)
    expect(await todayOffer(store, fourth)).toMatchObject({ kind: 'picked', other: { dayNumber: 1 }, otherOn: '2026-11-03' })
    expect(await todayOffer(store, first)).toMatchObject({ kind: 'queue', other: { dayNumber: 4 } })
  })

  it('paralajmëron kur muskuli kryesor u stërvit para më pak se 48 orësh', async () => {
    const [, , third] = await places()
    clock = at(2, 18)
    await train()
    clock = at(3, 18)
    // Sot radha është shpina; e hëna punoi gjoksin dhe pulpat: shpatullat janë gati.
    expect((await todayOffer(store, third))?.soon ?? null).toBeNull()
    // Java 1 e Fazës 1 pas Javës 0: gjoksi i djeshëm.
    for (const day of [3, 5, 6]) {
      clock = at(day, 18)
      await train()
    }
    clock = at(7, 10)
    const view = (await programView(store))!
    const week = view.overview.weeks[1]
    const legs = { blockId: week.blockId, week: week.week, dayId: week.days[3].dayId }
    expect((await todayOffer(store, legs))?.soon).toMatchObject({ hours: 15 })
  })
})
