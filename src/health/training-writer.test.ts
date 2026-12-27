import { addCardio, removeCardio, updateCardio } from '@/data/cardio'
import { createDatabase } from '@/data/db'
import { completeOnboarding } from '@/data/profile'
import { createLocalStore } from '@/data/store'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from '@/data/training'
import { onTrainingSaved } from '@/data/training-saved'
import { language } from '@/i18n/language'
import { HEALTH_CONSENT_KEY } from './consent'
import { createFakeHealth, type FakeHealth } from './fake-plugin'
import type { HealthPermissions } from './plugin'
import { writeTrainingToHealth } from './training-writer'

// "Mbyll stërvitjen" dhe kardio shkruhen te Health Connect (V126) përmes pikës së vetme `onTrainingSaved`, dhe
// mbyllja e seancës vazhdon edhe kur plugin-i ose dëgjuesi hedh gabim.

const USER = '11111111-1111-4111-8111-111111111111'
// E hënë 07.12.2026, 18:00, ora lokale e telefonit.
const START = new Date(2026, 11, 7, 18, 0)
const all: HealthPermissions = { steps: true, sleep: true, restingHeartRate: true, writeExercise: true }
const profile = { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }

let stop: (() => void) | null = null

/** Seanca mbyllet me një set: pa asnjë nuk mbyllet (V251b). */
async function done(store: Parameters<typeof finishWorkout>[0], sessionId: string) {
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10 })
  await finishWorkout(store, sessionId)
}

async function setup(plugin: FakeHealth | null, listener?: 'writer' | 'throws') {
  let clock = START
  const db = createDatabase(`health-writer-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => clock })
  await completeOnboarding(store, profile, () => clock)
  // Çdo shkrim i nisur nga dëgjuesi, që prova ta presë.
  const writes: Promise<boolean>[] = []
  stop =
    listener === 'throws'
      ? onTrainingSaved(() => {
          throw new Error('dëgjuesi ra')
        })
      : onTrainingSaved((event) => {
          const write = writeTrainingToHealth(plugin, store, event)
          writes.push(write)
          return write
        })
  return { db, store, writes, advanceMinutes: (minutes: number) => (clock = new Date(clock.getTime() + minutes * 60_000)) }
}

beforeEach(() => {
  // USER e ka shtypur "Lidhe" në këtë telefon.
  window.localStorage.setItem(HEALTH_CONSENT_KEY, USER)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  window.localStorage.removeItem(HEALTH_CONSENT_KEY)
  stop?.()
  stop = null
  vi.restoreAllMocks()
  language.set('sq')
})

describe('stërvitjet te Health Connect', () => {
  it('"Mbyll stërvitjen" shkruan seancën: forcë, emri i ditës, fillimi dhe mbarimi, id-ja e seancës', async () => {
    const plugin = createFakeHealth({ granted: all })
    const { store, advanceMinutes } = await setup(plugin)
    const sessionId = await startWorkout(store)
    advanceMinutes(55)
    await done(store, sessionId)
    await vi.waitFor(() => expect(plugin.state.written).toHaveLength(1))
    expect(plugin.state.written[0]).toEqual({
      id: sessionId,
      type: 'strength',
      title: 'Gjoks, triceps, pulpa',
      start: START.toISOString(),
      end: new Date(START.getTime() + 55 * 60_000).toISOString(),
    })
  })

  it('emri i ditës sipas gjuhës së app-it', async () => {
    language.set('en')
    const plugin = createFakeHealth({ granted: all })
    const { store, advanceMinutes } = await setup(plugin)
    const sessionId = await startWorkout(store)
    advanceMinutes(40)
    await done(store, sessionId)
    await vi.waitFor(() => expect(plugin.state.written).toHaveLength(1))
    expect(plugin.state.written[0].title).toBe('Chest, triceps, calves')
  })

  it('kardio shkruhet me llojin e vet dhe ndryshimi e përditëson të njëjtin rresht', async () => {
    const plugin = createFakeHealth({ granted: all })
    const { store } = await setup(plugin)
    const id = await addCardio(store, '2026-12-07', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' }, START)
    await vi.waitFor(() => expect(plugin.state.written).toHaveLength(1))
    expect(plugin.state.written[0]).toEqual({ id, type: 'running', title: 'Vrapim', start: new Date(START.getTime() - 30 * 60_000).toISOString(), end: START.toISOString() })
    await updateCardio(store, id, { kind: 'run', minutes: 45, distanceKm: 7, intensity: 'vigorous' })
    await vi.waitFor(() => expect(plugin.state.written[0].start).toBe(new Date(START.getTime() - 45 * 60_000).toISOString()))
    expect(plugin.state.written).toHaveLength(1)
  })

  it('fshirja e kardios fshin ExerciseSession-in me të njëjtën id; gabimi vetëm regjistrohet', async () => {
    const plugin = createFakeHealth({ granted: all })
    const { db, store } = await setup(plugin)
    const id = await addCardio(store, '2026-12-07', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' }, START)
    await vi.waitFor(() => expect(plugin.state.written).toHaveLength(1))
    await removeCardio(store, id)
    await vi.waitFor(() => expect(plugin.state.deleted).toEqual([id]))
    expect(plugin.state.written).toEqual([])
    expect((await db.cardio_logs.get(id))?.deleted_at).not.toBeNull()
    vi.spyOn(plugin, 'deleteExercise').mockRejectedValue(new Error('SecurityException'))
    const other = await addCardio(store, '2026-12-07', { kind: 'walk', minutes: 20, distanceKm: null, intensity: 'moderate' }, START)
    await expect(removeCardio(store, other)).resolves.toBeUndefined()
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled())
  })

  it('një llogari tjetër në telefon (pa "Lidhe") nuk shkruan dhe nuk fshin', async () => {
    window.localStorage.setItem(HEALTH_CONSENT_KEY, 'dikush-tjeter')
    const plugin = createFakeHealth({ granted: all })
    const { store, writes } = await setup(plugin)
    const id = await addCardio(store, '2026-12-07', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' }, START)
    await removeCardio(store, id)
    await vi.waitFor(() => expect(writes).toHaveLength(2))
    expect(await Promise.all(writes)).toEqual([false, false])
    expect(plugin.state.written).toEqual([])
    expect(plugin.state.deleted).toEqual([])
  })

  it('pa lejen e shkrimit ose pa kohëzgjatje të matur nuk shkruhet asgjë', async () => {
    const noWrite = createFakeHealth({ granted: { ...all, writeExercise: false } })
    const write = vi.spyOn(noWrite, 'writeExercise')
    const first = await setup(noWrite)
    const sessionId = await startWorkout(first.store)
    first.advanceMinutes(50)
    await done(first.store, sessionId)
    await vi.waitFor(() => expect(first.writes).toHaveLength(1))
    expect(await first.writes[0]).toBe(false)
    expect(write).not.toHaveBeenCalled()
    stop?.()
    const plugin = createFakeHealth({ granted: all })
    const status = vi.spyOn(plugin, 'status')
    const second = await setup(plugin)
    // Fillimi dhe mbyllja në të njëjtin minutë: si "E bëra, po e shënoj".
    await done(second.store, await startWorkout(second.store))
    await vi.waitFor(() => expect(second.writes).toHaveLength(1))
    expect(await second.writes[0]).toBe(false)
    expect(status).not.toHaveBeenCalled()
    expect(plugin.state.written).toEqual([])
  })

  it('mbyllja vazhdon kur plugin-i hedh gabim: seanca mbyllet dhe treguesi kalon te stërvitja tjetër', async () => {
    const plugin = createFakeHealth({ granted: all })
    const write = vi.spyOn(plugin, 'writeExercise').mockRejectedValue(new Error('SecurityException'))
    const { db, store, advanceMinutes } = await setup(plugin)
    const sessionId = await startWorkout(store)
    advanceMinutes(55)
    await expect(done(store, sessionId)).resolves.toBeUndefined()
    expect(await db.workout_sessions.get(sessionId)).toMatchObject({ status: 'completed' })
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(2)
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled())
  })

  it('mbyllja dhe kardio vazhdojnë kur vetë dëgjuesi hedh gabim', async () => {
    const { db, store, advanceMinutes } = await setup(null, 'throws')
    const sessionId = await startWorkout(store)
    advanceMinutes(55)
    await expect(done(store, sessionId)).resolves.toBeUndefined()
    expect(await db.workout_sessions.get(sessionId)).toMatchObject({ status: 'completed' })
    const id = await addCardio(store, '2026-12-07', { kind: 'walk', minutes: 20, distanceKm: null, intensity: 'moderate' }, START)
    expect(await db.cardio_logs.get(id)).toMatchObject({ minutes: 20 })
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalledTimes(2))
  })

  it('në web (pa plugin) nuk bën asgjë', async () => {
    const { store, advanceMinutes } = await setup(null)
    const sessionId = await startWorkout(store)
    advanceMinutes(55)
    await done(store, sessionId)
    expect(await writeTrainingToHealth(null, store, { kind: 'session', sessionId, dayId: null, startedAt: START.toISOString(), endedAt: new Date(START.getTime() + 55 * 60_000).toISOString() })).toBe(false)
  })
})
