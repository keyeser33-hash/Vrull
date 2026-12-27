import { currentI18n } from '@/i18n'
import { localDate } from '@/lib/calendar'
import { planReminders } from '@/reminders/plan'
import { trainingsAhead } from '@/routes/sheet-params'
import { createDatabase } from './db'
import { pickToday } from './day-choice'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { reminderInput } from './reminders'
import { createLocalStore, type LocalStore } from './store'
import { isTrainingMode, todayView } from './today'
import { finishWorkout, programView, saveSet, skipWorkout, startWorkout, trainingSnapshot, type WorkoutPlace } from './training'
import { weekGoalsView } from './weekly-goals'

// E njëjta orë dhe e njëjta stërvitje kudo (V266). Ditët e hënë, e martë, e enjte, e premte, ora e planit 18:00; e hënë
// 2 nëntor 2026.

const at = (day: number, hours = 10, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(2, 6)
let store: LocalStore

beforeEach(async () => {
  clock = at(2, 6)
  store = createLocalStore(createDatabase(`same-hour-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at(1, 8))
})

async function places(): Promise<WorkoutPlace[]> {
  const [week] = (await programView(store))!.overview.weeks
  return week.days.map((day) => ({ blockId: week.blockId, week: week.week, dayId: day.dayId }))
}

/** Një stërvitje e lirë e mbyllur sot, në 06:50. */
const freeThisMorning = () =>
  store.put('workout_sessions', { date: '2026-11-02', status: 'completed', program_id: null, run: 1, started_at: at(2, 6, 50).toISOString(), ended_at: at(2, 7, 30).toISOString() })

const training = async (date = '2026-11-02') =>
  planReminders(await reminderInput(store, clock), currentI18n())
    .filter((item) => item.kind === 'training' && localDate(item.at) === date)
    .map((item) => `${item.at.toTimeString().slice(0, 5)} ${item.title}`)

const monday = async () => ({
  strip: (await todayView(store)).week[0].state,
  goals: (await weekGoalsView(store)).training.days[0].state,
})

describe('stërvitja e lirë nuk e zë vendin e asaj të programit', () => {
  it('fleta e ditëve që vijnë e numëron stërvitjen që pret sot (V266b)', async () => {
    await freeThisMorning()
    clock = at(2, 10)
    const view = await todayView(store)
    expect([view.week[0].state, view.mode]).toEqual(['done', 'train'])
    expect(trainingsAhead(view.week, '2026-11-02', '2026-11-03', isTrainingMode(view))).toBe(1)
    expect(trainingsAhead(view.week, '2026-11-02', '2026-11-05', isTrainingMode(view))).toBe(2)
  })

  it('rikujtuesit e stërvitjes së programit vijnë, me emrin e saj (V266d)', async () => {
    await freeThisMorning()
    clock = at(2, 7, 0)
    const list = await training()
    expect(list).toHaveLength(2)
    expect(list[0]).toMatch(/^07:30 .*Stërvitja 1/)
    expect(list[1]).toBe('17:30 Stërvitja pas 30 min')
  })
})

describe('"Bëje sot këtë" pas një kapërcimi e hap ditën sërish (V266c)', () => {
  it('rikujtuesit, "Kjo javë", rripi dhe datat ndjekin stërvitjen e zgjedhur', async () => {
    const [, , third] = await places()
    clock = at(2, 9)
    await skipWorkout(store)
    expect(await training()).toEqual([])
    expect(await monday()).toEqual({ strip: 'skipped', goals: 'skipped' })

    expect(await pickToday(store, third)).toBe(true)
    expect((await training()).at(-1)).toBe('17:30 Stërvitja pas 30 min')
    expect(await monday()).toEqual({ strip: 'planned', goals: 'planned' })
    const home = (await activeProgramHome(store, clock))!
    expect(home.days.find((day) => day.dayId === third.dayId)!.date && localDate(home.days.find((day) => day.dayId === third.dayId)!.date!)).toBe('2026-11-02')
  })

  it('kur edhe e zgjedhura kapërcehet, dita mbyllet sërish', async () => {
    const [, , third] = await places()
    clock = at(2, 9)
    await skipWorkout(store)
    await pickToday(store, third)
    await skipWorkout(store)
    expect(await training()).toEqual([])
    expect(await monday()).toEqual({ strip: 'skipped', goals: 'skipped' })
  })
})

describe('ora e stërvitjes te vija e ditës (V266a)', () => {
  async function train(from: Date, to: Date) {
    clock = from
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    clock = to
    await finishWorkout(store, sessionId)
    return sessionId
  }

  it('e bëra ka orën kur nisi, edhe kur mbyllet pas mesnate', async () => {
    const sessionId = await train(at(2, 9), at(2, 10))
    clock = at(2, 10, 30)
    expect((await todayView(store)).dayWorkout).toEqual({ sessionId, time: '09:00', done: true })
  })

  it('e nisur në 23:50 dhe e mbyllur pas mesnate', async () => {
    const sessionId = await train(at(2, 23, 50), at(3, 0, 40))
    clock = at(3, 0, 50)
    const view = await todayView(store)
    expect(view.dayWorkout).toEqual({ sessionId, time: '23:50', done: true })
    expect(view.doneBefore).toEqual({ sessionId, time: '23:50' })
  })
})
