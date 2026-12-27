import { describe, expect, it } from 'vitest'
import { createDatabase } from '@/data/db'
import { completeOnboarding } from '@/data/profile'
import { createLocalStore, type LocalStore } from '@/data/store'
import { saveSet, startWorkout, trainingSnapshot } from '@/data/training'
import { onTrainingSaved, type TrainingSaved } from '@/data/training-saved'
import { currentI18n } from '@/i18n'
import { closeForgottenAfterDrain } from './close-forgotten'
import { createSessionNotifier, type NotificationAction, type NotificationState, type SessionNotificationPort } from './session-notification'

// Vala 28, N1: setet e njoftimit ose të orës që presin te radha native nuk humbin kur app-i hapet pas 12 orësh.
// Store-i është i vërtetë; porta e njoftimit imitohet (radha e SharedPreferences).

const USER = '11111111-1111-4111-8111-111111111111'
const profile = { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }
const START = new Date(2026, 10, 2, 18, 0)
/** Prekja te njoftimi, gjysmë ore pas setit të ruajtur te app-i. */
const TAPPED = new Date(2026, 10, 2, 18, 30)
const NEXT_DAY = new Date(2026, 10, 3, 19, 0)

async function openWithOneSet() {
  let clock = START
  const store = createLocalStore(createDatabase(`close-forgotten-${crypto.randomUUID()}`), {
    userId: () => USER,
    now: () => (clock = new Date(clock.getTime() + 1000)),
  })
  await completeOnboarding(store, profile, () => clock)
  const sessionId = await startWorkout(store)
  const [bench] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot: bench, setNumber: 1, weightKg: 60, reps: 10 })
  return { store, sessionId, bench, jump: (to: Date) => (clock = to) }
}

function fakePort(initial: NotificationAction[] = []) {
  const queue = [...initial]
  const shown: (NotificationState | null)[] = []
  const port: SessionNotificationPort = {
    show: async (state) => void shown.push(state),
    hide: async () => void shown.push(null),
    pending: async () => [...queue],
    ack: async (ids) => {
      for (const id of ids) queue.splice(queue.findIndex((action) => action.id === id), 1)
    },
    onAction: () => () => undefined,
  }
  return { port, queue }
}

const rest = () => ({ adopt: () => undefined, skip: () => undefined })

function save(sessionId: string, slot: { slotId: string; exerciseId: string; position: number }, at: Date, setNumber = 2): NotificationAction {
  return {
    id: `veprimi-${setNumber}-${at.getTime()}`,
    type: 'save',
    at: at.getTime(),
    sessionId,
    key: `${sessionId}:${slot.slotId}:${setNumber}`,
    slotId: slot.slotId,
    exerciseId: slot.exerciseId,
    position: slot.position,
    setNumber,
    segment: null,
    technique: 'none',
    weightKg: 60,
    reps: 9,
    seconds: null,
    rir: null,
    restEndsAt: null,
    restSeconds: null,
  }
}

const numbers = async (store: LocalStore, sessionId: string) =>
  (await store.where('set_logs', 'session_id', sessionId)).map((row) => Number(row.set_number)).sort()
const row = async (store: LocalStore, id: string) => (await store.get('workout_sessions', id))!

describe('setet e radhës native dhe seanca e harruar (N1)', () => {
  it.each(['mbyllja e para', 'njoftimi i pari'])('%s: seti hyn para mbylljes, që ka orën e tij', async (order) => {
    const { store, sessionId, bench, jump } = await openWithOneSet()
    const fake = fakePort([save(sessionId, bench, TAPPED)])
    jump(NEXT_DAY)
    const notifier = createSessionNotifier({ store, port: fake.port, rest, i18n: currentI18n })
    const close = () => closeForgottenAfterDrain(store, fake.port, rest)
    if (order === 'mbyllja e para') await Promise.all([close(), notifier.drain()])
    else await Promise.all([notifier.drain(), close()])
    expect(await numbers(store, sessionId)).toEqual([1, 2])
    expect(await row(store, sessionId)).toMatchObject({ status: 'completed', ended_at: TAPPED.toISOString() })
    expect(fake.queue).toEqual([])
  })

  it('seanca me një set që ende pret te radha (baza s’u shkrua) nuk mbyllet', async () => {
    const { store, sessionId, bench, jump } = await openWithOneSet()
    const fake = fakePort([save(sessionId, bench, TAPPED)])
    jump(NEXT_DAY)
    const broken: LocalStore = { ...store, put: (table, values) => (table === 'set_logs' ? Promise.reject(new Error('disku')) : store.put(table, values)) }
    await closeForgottenAfterDrain(broken, fake.port, rest)
    expect((await row(store, sessionId)).status).toBe('in_progress')
    expect(fake.queue).toHaveLength(1)
  })

  it('radha që nuk lexohet: asgjë nuk mbyllet këtë herë', async () => {
    const { store, sessionId, jump } = await openWithOneSet()
    jump(NEXT_DAY)
    const port = { ...fakePort().port, pending: () => Promise.reject(new Error('ura')) }
    await closeForgottenAfterDrain(store, port, rest)
    expect((await row(store, sessionId)).status).toBe('in_progress')
  })

  it('pa telefon (web) seanca e harruar mbyllet si më parë', async () => {
    const { store, sessionId, jump } = await openWithOneSet()
    jump(NEXT_DAY)
    await closeForgottenAfterDrain(store, null, rest)
    expect((await row(store, sessionId)).status).toBe('completed')
  })

  it('një set pas mbylljes nuk hidhet: ruhet, ora e mbarimit lëviz dhe dëgjuesit e marrin vesh', async () => {
    const { store, sessionId, bench, jump } = await openWithOneSet()
    jump(NEXT_DAY)
    await closeForgottenAfterDrain(store, null, rest)
    const events: TrainingSaved[] = []
    const off = onTrainingSaved((event) => void events.push(event))
    const later = new Date(2026, 10, 2, 18, 45)
    const fake = fakePort([save(sessionId, bench, TAPPED), save(sessionId, bench, later, 3)])
    await createSessionNotifier({ store, port: fake.port, rest, i18n: currentI18n }).drain()
    off()
    expect(await numbers(store, sessionId)).toEqual([1, 2, 3])
    expect((await row(store, sessionId)).ended_at).toBe(later.toISOString())
    expect(events.at(-1)).toMatchObject({ kind: 'session', sessionId, endedAt: later.toISOString() })
    expect(fake.queue).toEqual([])
  })

  it('një prekje para mbylljes së seancës (seti u fshi ose s’u deshi) hiqet nga radha pa u shtuar', async () => {
    const { store, sessionId, bench, jump } = await openWithOneSet()
    jump(NEXT_DAY)
    await closeForgottenAfterDrain(store, null, rest)
    const fake = fakePort([save(sessionId, bench, new Date(START.getTime() - 60_000))])
    await createSessionNotifier({ store, port: fake.port, rest, i18n: currentI18n }).drain()
    expect(await numbers(store, sessionId)).toEqual([1])
    expect(fake.queue).toEqual([])
  })
})

describe('seti i orës që vjen pas mbylljes (V247a)', () => {
  it('i prekur para mbylljes, por i mbërritur pas saj (`delayed`): ruhet me orën e prekjes, mbarimi nuk lëviz', async () => {
    const { store, sessionId, bench, jump } = await openWithOneSet()
    jump(NEXT_DAY)
    await closeForgottenAfterDrain(store, null, rest)
    const endedAt = (await row(store, sessionId)).ended_at
    const early = new Date(START.getTime() + 500)
    const fake = fakePort([{ ...save(sessionId, bench, early), delayed: true } as NotificationAction])
    await createSessionNotifier({ store, port: fake.port, rest, i18n: currentI18n }).drain()
    expect(await numbers(store, sessionId)).toEqual([1, 2])
    expect((await row(store, sessionId)).ended_at).toBe(endedAt)
    expect(fake.queue).toEqual([])
  })
})
