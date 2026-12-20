import { sessionCoachNote } from './coach-note'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { activeProgram, finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { workoutWeights } from './week-weights'

// Shënimi i trajnerit në telefon (V158): Shortcut to Size me orën e fiksuar, si te provat e seancës.

const USER = '11111111-1111-4111-8111-111111111111'
const profile = { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }

async function setup() {
  let clock = new Date(2026, 10, 2, 18, 0)
  const store = createLocalStore(createDatabase(`coach-note-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, profile, () => clock)
  return { store, days: (count: number) => (clock = new Date(clock.getTime() + count * 86_400_000)) }
}

type Store = Awaited<ReturnType<typeof setup>>['store']

/** Stërvitja e radhës me setet e dhëna të Bench Press (sloti i parë). */
async function benchWorkout(store: Store, sets: [weightKg: number, reps: number][]) {
  const sessionId = await startWorkout(store)
  const [bench] = (await trainingSnapshot(store))!.plan.slots
  for (const [index, [weightKg, reps]] of sets.entries()) await saveSet(store, { sessionId, slot: bench, setNumber: index + 1, weightKg, reps })
  await finishWorkout(store, sessionId)
  return sessionId
}

/** Pesha e javës e Bench Press për Stërvitjen 1 të javës së dhënë të bllokut të treguesit. */
async function benchWeek(store: Store, week: number) {
  const loaded = (await activeProgram(store))!
  const dayId = [...loaded.engine.days].sort((a, b) => a.position - b.position)[0].id
  const weights = await workoutWeights(store, { blockId: loaded.pointer.blockId, week, dayId })
  return [...weights.values()][0]
}

describe('shënimi i trajnerit pas mbylljes', () => {
  it('Faza 1 · Java 2: Bench Press +2,5 kg nga herën e kaluar, dhe pesha e Javës 3 nga motori', async () => {
    const { store, days } = await setup()
    for (let day = 0; day < 4; day++) await skipWorkout(store) // Java 0
    await benchWorkout(store, [[60, 13]])
    for (let day = 0; day < 3; day++) await skipWorkout(store)
    days(7)
    const sessionId = await benchWorkout(store, [
      [62.5, 11],
      [62.5, 10],
    ])
    const note = await sessionCoachNote(store, sessionId)
    expect(note?.progress).toEqual({ kind: 'weight', exerciseId: expect.any(String), deltaKg: 2.5, exerciseName: 'Bench Press' })
    // E njëjta peshë që do të thonë Sot dhe seanca për Stërvitjen 1 të Javës 3.
    const week3 = await benchWeek(store, 3)
    expect(week3.weightKg).not.toBeNull()
    expect(note?.next).toEqual({ exerciseName: 'Bench Press', weightKg: week3.weightKg, target: week3.target })
  })

  it('seanca e parë: pa rreshtin e përparimit; herën tjetër është Java 1 e Fazës 1, pas Javës 0', async () => {
    const { store } = await setup()
    const sessionId = await benchWorkout(store, [[50, 12]])
    const note = await sessionCoachNote(store, sessionId)
    expect(note?.progress).toBeNull()
    expect(note?.next).toMatchObject({ exerciseName: 'Bench Press', target: { kind: 'reps' } })
    expect(note?.next?.weightKg).toBeGreaterThan(0)
  })

  it('kur dita u bë sërish, shënimi i seancës së vjetër nuk thotë "Herën tjetër"', async () => {
    const { store, days } = await setup()
    for (let day = 0; day < 4; day++) await skipWorkout(store)
    const first = await benchWorkout(store, [[60, 13]])
    for (let day = 0; day < 3; day++) await skipWorkout(store)
    days(7)
    await benchWorkout(store, [[62.5, 11]])
    // Java 1 ishte hera e parë e Bench Press me peshë pas Javës 0 pa sete: asnjë rresht.
    expect(await sessionCoachNote(store, first)).toBeNull()
  })

  it('seanca e kapërcyer ose që nuk ekziston: null', async () => {
    const { store } = await setup()
    await skipWorkout(store)
    const skipped = (await store.all('workout_sessions')).find((row) => row.status === 'skipped')
    expect(skipped).toBeDefined()
    expect(await sessionCoachNote(store, skipped!.id)).toBeNull()
    expect(await sessionCoachNote(store, crypto.randomUUID())).toBeNull()
  })
})
