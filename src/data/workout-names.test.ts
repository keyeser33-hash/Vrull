import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { parseWorkoutCsv } from '@/files/workout-csv'
import { currentI18n } from '@/i18n'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { createDatabase } from './db'
import { csvFiles } from './export-csv'
import { freeWorkouts } from './free-session'
import { myCardPayload } from './friends'
import { historyOverview, pastSession, renameWorkout } from './history'
import { createLocalStore, type LocalStore } from './store'
import { onTrainingSaved, type TrainingSaved } from './training-saved'
import { freeDayName } from './training'
import { defaultChoices, importWorkouts, matchNames } from './workout-import'

// Emri i një stërvitjeje të lirë (V263a): i importuari dhe ai i "Emërtoje", kudo ku del emri i ditës, jo te Miqtë.

const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date(2026, 10, 8, 12, 0)
const phone = () => createLocalStore(createDatabase(`names-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOW })

let library: LibraryExercise[]
beforeAll(async () => {
  library = await loadLibrary()
})

async function imported(store: LocalStore, title: string, note = '') {
  const csv = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-10-05 18:00:00,${title},1h,Bench Press (Barbell),1,80,5,0,0,,${note},
2026-10-05 18:00:00,${title},1h,Bench Press (Barbell),2,85,3,0,0,,${note},
`
  const result = parseWorkoutCsv(csv, 'kg')
  if (!result.ok) throw new Error(result.problem)
  const { matches } = await matchNames(store, result.workouts)
  await importWorkouts(store, result.workouts, matches, defaultChoices(matches), library)
  return (await store.all('workout_sessions'))[0].id
}

describe('emri i stërvitjes së importuar (V263a)', () => {
  it('është titulli i app-it tjetër, te historiku, seanca, "Përsërite" dhe eksporti', async () => {
    const store = phone()
    const id = await imported(store, 'Push A', 'Lodhur')
    const [session] = (await historyOverview(store)).sessions
    expect(session).toMatchObject({ dayName: 'Push A', givenName: 'Push A', muscleName: 'free:chest' })
    expect((await pastSession(store, id))?.dayName).toBe('Push A')
    expect(await freeDayName(store, id)).toBe('Push A')
    expect((await freeWorkouts(store))[0].dayName).toBe('Push A')
    const [workouts] = await csvFiles(store, currentI18n(), 'kg')
    const line = String(workouts.data).split('\n')[1]
    expect(line).toContain(',Push A,')
    expect(line.trimEnd().endsWith(',Lodhur')).toBe(true)
  })

  it('pa titull, shënimi nuk bëhet emër', async () => {
    const store = phone()
    const id = await imported(store, '', 'Lodhur')
    expect((await store.get('workout_sessions', id))?.notes).toBe('\nLodhur')
    expect(await freeDayName(store, id)).toBe('free:chest')
  })

  it('ndryshohet dhe hiqet me "Emërtoje", pa e humbur shënimin e importit dhe pa e shkruar te Health Connect', async () => {
    const store = phone()
    const id = await imported(store, 'Push A', 'Lodhur')
    const saved: TrainingSaved[] = []
    const off = onTrainingSaved((event) => saved.push(event))
    await renameWorkout(store, id, ' Gjoksi i rëndë ')
    expect((await store.get('workout_sessions', id))?.notes).toBe('Gjoksi i rëndë\nLodhur')
    await renameWorkout(store, id, '')
    expect((await store.get('workout_sessions', id))?.notes).toBe('\nLodhur')
    expect(await freeDayName(store, id)).toBe('free:chest')
    await Promise.resolve()
    expect(saved).toEqual([])
    off()
  })

  it('te Miqtë mbetet emri nga muskujt', async () => {
    const store = phone()
    await store.put('workout_sessions', {
      id: 'own', program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed', date: '2026-11-07',
      started_at: '2026-11-07T17:00:00.000Z', ended_at: '2026-11-07T18:00:00.000Z', notes: null,
    })
    await store.put('exercises', { id: 'bench', library_id: null, name: 'Bench', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['pectoralis_major_sternocostal'], secondary_muscles: [] })
    await store.put('set_logs', { session_id: 'own', slot_id: null, exercise_id: 'bench', position: 0, set_number: 1, weight_kg: 60, reps: 8, is_warmup: false, logged_at: '2026-11-07T17:05:00.000Z' })
    // Krijuar para mbylljes (`created_at` i store-it është NOW): e bërë te Vrull, jo e shtuar më pas.
    await store.put('workout_sessions', { id: 'own', ended_at: '2026-11-08T12:00:00.000Z' })
    const saved: TrainingSaved[] = []
    const off = onTrainingSaved((event) => saved.push(event))
    await renameWorkout(store, 'own', 'Sekrete')
    await vi.waitFor(() => expect(saved).toHaveLength(1))
    off()
    const [session] = (await myCardPayload(store)).sessions
    expect(session).toMatchObject({ dayName: 'Gjoks', freeName: 'free:chest' })
  })
})
