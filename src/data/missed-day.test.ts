import { currentI18n } from '@/i18n'
import { planReminders } from '@/reminders/plan'
import { createDatabase } from './db'
import { firstMissedSinceLastSession, readMissedInput } from './missed-day'
import { completeOnboarding } from './profile'
import { reminderInput } from './reminders'
import { createLocalStore, type LocalStore } from './store'
import { todayView } from './today'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from './training'

/** Nëntor 2026: e diel 8, e hënë 9, e martë 10, e mërkurë 11. */
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(8, 9)
let store: LocalStore

beforeEach(async () => {
  clock = at(8, 9)
  store = createLocalStore(createDatabase(`missed-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '01:00' }, () => clock)
})

async function train(from: Date, to: Date) {
  clock = from
  const sessionId = await startWorkout(store)
  const [first] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
  clock = to
  await finishWorkout(store, sessionId)
}

const notes = async () =>
  planReminders(await reminderInput(store, clock), currentI18n()).map((item) => `${item.at.getDate()} ${item.at.getHours()}:${String(item.at.getMinutes()).padStart(2, '0')} ${item.kind}`)

describe('seanca pas mesnate mes dy ditëve stërvitjeje radhazi (V207)', () => {
  beforeEach(async () => {
    await train(at(10, 0, 10), at(10, 0, 55))
  })

  it('numërohet për të dyja datat, pa përsëritje', async () => {
    expect([...(await readMissedInput(store)).sessionDates].sort()).toEqual(['2026-11-09', '2026-11-10'])
  })

  it('e martë: Sot thotë e bërë, e hëna nuk është e humbur dhe s\'ka njoftim stërvitjeje në 17:30', async () => {
    clock = at(10, 12)
    const view = await todayView(store)
    expect(view.mode).toBe('done')
    expect(view.missed).toBeNull()
    expect(view.week.filter((day) => day.state === 'missed')).toEqual([])
    const planned = await notes()
    expect(planned).not.toContain('10 17:30 training')
    expect(planned).not.toContain('11 7:30 missed')
  })

  it('e mërkurë: asnjë pyetje dhe asnjë ditë e humbur', async () => {
    clock = at(11, 6)
    expect(await notes()).not.toContain('11 7:30 missed')
    clock = at(11, 12)
    const view = await todayView(store)
    expect(view.missed).toBeNull()
    expect(view.week.filter((day) => day.state === 'missed')).toEqual([])
    expect(firstMissedSinceLastSession(await readMissedInput(store), '2026-11-11')).toBeNull()
  })
})

describe('një stërvitje e lirë ditën pas asaj të humbur (V275e, KA4)', () => {
  it('Sot nuk pyet më për djen dhe s\'ka njoftim', async () => {
    await train(at(9, 18), at(9, 19))
    // E marta u humb; e mërkura është pushim.
    clock = at(11, 6)
    expect((await todayView(store)).missed).not.toBeNull()
    expect(await notes()).toContain('11 7:30 missed')
    const free = { program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed', date: '2026-11-11', started_at: at(11, 5).toISOString(), ended_at: at(11, 5, 45).toISOString() }
    await store.put('workout_sessions', free)
    expect((await todayView(store)).missed).toBeNull()
    expect(await notes()).not.toContain('11 7:30 missed')
  })
})
