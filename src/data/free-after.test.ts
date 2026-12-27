import { type LibraryExercise, loadLibrary } from '@/program/library'
import { achievementsView } from './achievements'
import { createDatabase } from './db'
import { sessionSnapshot } from './free-session'
import { addSet, historyOverview, pastSession } from './history'
import { completeOnboarding } from './profile'
import { isAddedAfter } from './session-days'
import { createLocalStore, type LocalStore } from './store'
import { exerciseFromLibrary, finishWorkout, saveSet, sessionSummary, startWorkout, trainingHistory, trainingSnapshot } from './training'
import { weekGoalsView } from './weekly-goals'
import { freeAfterRow, saveFreeAfter } from './workout-after'

// Stërvitja e lirë e shënuar për një ditë të shkuar dhe "Shto set" te një stërvitje e mbyllur (V241d, e). Nëntor 2026:
// e diel 1, e hënë 9.

let clock = new Date(2026, 10, 9, 10, 0)
const pass = (minutes = 2) => (clock = new Date(clock.getTime() + minutes * 60_000))
let library: LibraryExercise[]
let store: LocalStore

beforeAll(async () => {
  library = await loadLibrary()
})
beforeEach(async () => {
  clock = new Date(2026, 10, 1, 10, 0)
  store = createLocalStore(createDatabase(`free-after-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
  clock = new Date(2026, 10, 9, 10, 0)
})

const exercise = (name: string) => exerciseFromLibrary(store, library.find((item) => item.name === name)!)
const filled = async (name: string, weightKg: number, reps: number) => {
  const row = (await freeAfterRow(store, await exercise(name)))!
  return { ...row, sets: row.sets.map((set) => ({ ...set, weightKg, reps })) }
}

describe('një stërvitje e lirë për një ditë të shkuar', () => {
  it('rreshti nis me 3 sete dhe peshën bosh; herën tjetër me setet e herës së fundit', async () => {
    const first = (await freeAfterRow(store, await exercise('Barbell Curl')))!
    expect(first.sets).toEqual(Array(3).fill({ weightKg: null, reps: 8, seconds: null }))
    await saveFreeAfter(store, '2026-11-05', [{ ...first, sets: [{ weightKg: 30, reps: 10, seconds: null }, { weightKg: 32.5, reps: 8, seconds: null }] }])
    expect((await freeAfterRow(store, first.exercise.id))!.sets).toEqual([
      { weightKg: 30, reps: 10, seconds: null },
      { weightKg: 32.5, reps: 8, seconds: null },
    ])
  })

  it('ruhet e mbyllur te dita e saj, pa slot; treguesi i programit dhe seanca e sotme nuk preken', async () => {
    const before = (await trainingSnapshot(store))!.pointer
    const id = (await saveFreeAfter(store, '2026-11-05', [await filled('Barbell Curl', 30, 10), await filled('Hammer Curls', 14, 12)]))!
    expect(await store.get('workout_sessions', id)).toMatchObject({ program_id: null, date: '2026-11-05', status: 'completed' })
    const sets = await store.where('set_logs', 'session_id', id)
    expect(sets).toHaveLength(6)
    expect(sets.every((set) => set.slot_id === null)).toBe(true)
    expect(new Set(sets.map((set) => set.position)).size).toBe(2)
    expect((await trainingSnapshot(store))!.pointer).toEqual(before)
    expect((await sessionSnapshot(store))!.session).toBeNull()
    const summary = (await sessionSummary(store, id))!
    expect(summary).toMatchObject({ free: true, addedAfter: false, workSets: 6, durationSeconds: null })
    expect((await historyOverview(store)).byDate['2026-11-05'].sessions).toBe(1)
  })

  it('numërohet te vargu i javëve dhe arritjet, ndryshe nga një import', async () => {
    const save = async (date: string) => (await saveFreeAfter(store, date, [await filled('Barbell Curl', 30, 10)]))!
    const own = await save('2026-11-05')
    expect(isAddedAfter((await store.get('workout_sessions', own))!)).toBe(false)
    const counted = async () => (await achievementsView(store)).achievements.find((entry) => entry.key === 'sessions_25')!.progress.current
    expect(await counted()).toBe(1)
    // I njëjti rresht pa shënimin është import.
    await store.put('workout_sessions', { id: own, run: null })
    expect(isAddedAfter((await store.get('workout_sessions', own))!)).toBe(true)
    expect(await counted()).toBe(0)
    await store.put('workout_sessions', { id: own, run: 1 })
    // Sot e hënë: stërvitja e shënuar për sot hyn te java.
    await save('2026-11-09')
    expect((await weekGoalsView(store)).training.done + ((await weekGoalsView(store)).training.free ?? 0)).toBeGreaterThan(0)
  })

  it('te Historiku bie te java e programit që kishte nisur atë ditë, edhe kur e para e javës tjetër u bë po atë javë', async () => {
    for (const day of [9, 10, 11, 12, 13]) {
      clock = new Date(2026, 10, day, 18, 0)
      const sessionId = await startWorkout(store)
      const [slot] = (await trainingSnapshot(store))!.plan.slots
      await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 60, reps: 10 })
      pass()
      await finishWorkout(store, sessionId)
    }
    const id = (await saveFreeAfter(store, '2026-11-11', [await filled('Barbell Curl', 30, 10)]))!
    const { weeks } = await historyOverview(store)
    expect(weeks.map((week) => week.done)).toEqual([1, 4])
    expect(weeks.map((week) => week.sessions.some((session) => session.id === id))).toEqual([false, true])
  })

  it('pa asnjë set të plotë nuk ruan asgjë', async () => {
    const row = (await freeAfterRow(store, await exercise('Barbell Curl')))!
    expect(await saveFreeAfter(store, '2026-11-05', [row])).toBeNull()
    expect(await store.all('workout_sessions')).toEqual([])
  })
})

describe('"Shto set" te një stërvitje e mbyllur', () => {
  /** Një stërvitje e programit me `count` sete te ushtrimi i parë. */
  async function closed(count: number) {
    const sessionId = await startWorkout(store)
    const [slot] = (await trainingSnapshot(store))!.plan.slots
    for (let setNumber = 1; setNumber <= count; setNumber++) {
      pass()
      await saveSet(store, { sessionId, slot, setNumber, weightKg: 60, reps: 10 })
    }
    pass()
    await finishWorkout(store, sessionId)
    return { sessionId, slot }
  }

  it('plotëson planin kur i mungonte një set, pastaj është shtesë; mbyllja dhe rekordet rillogariten', async () => {
    const { sessionId, slot } = await closed(3)
    pass(60 * 24)
    const sets = async () => (await store.where('set_logs', 'session_id', sessionId)).sort((a, b) => Number(a.set_number) - Number(b.set_number))
    // Një ushtrim me një set më pak se plani.
    await store.remove('set_logs', (await sets()).at(-1)!.id)
    await addSet(store, sessionId, slot.exerciseId, { weightKg: 60, reps: 9, rir: null })
    await addSet(store, sessionId, slot.exerciseId, { weightKg: 80, reps: 5, rir: null })
    const rows = await sets()
    expect(rows.map((row) => row.slot_id)).toEqual([slot.slotId, slot.slotId, slot.slotId, null])
    const past = (await pastSession(store, sessionId))!
    expect(past.exercises[0].sets.map((set) => [set.setNumber, set.weightKg, set.reps])).toEqual([[1, 60, 10], [2, 60, 10], [3, 60, 9], [4, 80, 5]])
    expect((await sessionSummary(store, sessionId))!.workSets).toBe(4)
    const session = (await store.get('workout_sessions', sessionId))!
    expect(rows.every((row) => String(row.logged_at) < String(session.ended_at))).toBe(true)
    expect((await trainingHistory(store)).sets.filter((set) => set.extra)).toMatchObject([{ weightKg: 80 }])
  })

  it('vetëm te një stërvitje e mbyllur, te një ushtrim i saj dhe me vlera që vlejnë', async () => {
    const { sessionId, slot } = await closed(1)
    await expect(addSet(store, sessionId, slot.exerciseId, { weightKg: 60, reps: 0, rir: null })).rejects.toThrow()
    await expect(addSet(store, sessionId, await exercise('Hammer Curls'), { weightKg: 60, reps: 5, rir: null })).rejects.toThrow()
    pass(60 * 24)
    const open = await startWorkout(store)
    await expect(addSet(store, open, slot.exerciseId, { weightKg: 60, reps: 5, rir: null })).rejects.toThrow()
  })
})
