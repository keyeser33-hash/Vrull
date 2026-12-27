import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { type ImportedWorkout, parseWorkoutCsv } from '@/files/workout-csv'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { createDatabase } from './db'
import { exerciseCatalog } from './exercises'
import { isAddedAfter } from './session-days'
import { createLocalStore, type LocalStore } from './store'
import { alreadyImported, defaultChoices, importedSummary, importWorkouts, matchName, matchNames, removeImport } from './workout-import'

// Importi nga Hevy dhe Strong te baza lokale (V236b): përputhja e emrave, dyfishimi, "Hiqe importin" dhe 5 000 sete.

const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date(2026, 10, 8, 12, 0)

const phone = () => {
  const store = createLocalStore(createDatabase(`import-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOW })
  return store
}

let library: LibraryExercise[]
beforeAll(async () => {
  library = await loadLibrary()
})

const CSV = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-10-05 18:00:00,Push,1h,Bench Press (Barbell),W,40,10,0,0,,Mirë,
2026-10-05 18:00:00,Push,1h,Bench Press (Barbell),1,80,5,0,0,,Mirë,8
2026-10-05 18:00:00,Push,1h,Zzyzx Press,1,20,12,0,0,,Mirë,
2026-10-07 18:00:00,Pull,50m,Bench Press (Barbell),1,82.5,5,0,0,,,
2026-10-07 18:00:00,Pull,50m,Zzyzx Press,D,15,12,0,0,,,
`

const workoutsOf = (text: string): ImportedWorkout[] => {
  const result = parseWorkoutCsv(text, 'kg')
  if (!result.ok) throw new Error(result.problem)
  return result.workouts
}

async function run(store: LocalStore, workouts: ImportedWorkout[], progress?: (done: number, total: number) => void) {
  const { matches } = await matchNames(store, workouts)
  return importWorkouts(store, workouts, matches, defaultChoices(matches), library, progress)
}

const counts = async (store: LocalStore) => ({
  sessions: (await store.all('workout_sessions')).length,
  sets: (await store.all('set_logs')).length,
  exercises: (await store.all('exercises')).length,
})

describe('përputhja e emrave', () => {
  it('gjen emrat e shpeshtë dhe lë pa propozim ata që s’i ngjajnë asgjëje', async () => {
    const { items } = await exerciseCatalog(phone())
    const found = (name: string) => {
      const match = matchName(name, items)
      return [match.exact?.name ?? null, match.proposal?.name ?? null]
    }
    expect(found('Barbell Squat')).toEqual(['Barbell Squat', null])
    expect(found('Squat (Barbell)')).toEqual(['Barbell Squat', null])
    expect(found('Bench Press (Dumbbell)')).toEqual(['Dumbbell Bench Press', null])
    expect(found('Bench Press (Barbell)')).toEqual([null, 'Barbell Bench Press - Medium Grip'])
    expect(found('Bicep Curl (Dumbbell)')).toEqual(['Dumbbell Bicep Curl', null])
    expect(found('Zzyzx Press (Machine)')[0]).toBeNull()
    expect(found('Qwertyuiop')).toEqual([null, null])
    expect(matchName('Qwertyuiop (Cable)', items).equipment).toBe('cable')
  })
})

describe('importi', () => {
  it('shton seanca të lira që njihen si të shkruara më pas, dhe i njëjti skedar dy herë nuk shton asgjë', async () => {
    const store = phone()
    const workouts = workoutsOf(CSV)
    expect(await run(store, workouts)).toEqual({ workouts: 2, sets: 5, exercises: 2 })

    const sessions = await store.all('workout_sessions')
    expect(sessions.every(isAddedAfter)).toBe(true)
    expect(sessions.map((row) => [row.program_id, row.status, row.date]).sort()).toEqual([[null, 'completed', '2026-10-05'], [null, 'completed', '2026-10-07']])
    const first = sessions.find((row) => row.date === '2026-10-05')!
    expect(first).toMatchObject({ started_at: new Date(2026, 9, 5, 18, 0).toISOString(), ended_at: new Date(2026, 9, 5, 19, 0).toISOString(), notes: 'Push\nMirë' })
    const sets = (await store.where('set_logs', 'session_id', first.id)).sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
    expect(sets.map((row) => [row.set_number, row.is_warmup, row.weight_kg, row.reps, row.rir, row.position])).toEqual([
      [1, true, 40, 10, null, 0],
      [2, false, 80, 5, 2, 0],
      [1, false, 20, 12, null, 1],
    ])
    expect((await store.all('set_logs')).filter((row) => row.technique === 'drop_set')).toHaveLength(1)
    const exercises = await store.all('exercises')
    expect(exercises.map((row) => [row.name, row.library_id]).sort()).toEqual([['Barbell Bench Press - Medium Grip', 'Barbell_Bench_Press_-_Medium_Grip'], ['Zzyzx Press', null]])

    const before = await counts(store)
    expect(await alreadyImported(store, workouts)).toBe(2)
    expect(await run(store, workouts)).toEqual({ workouts: 0, sets: 0, exercises: 0 })
    expect(await counts(store)).toEqual(before)
  })

  it('"Hiqe importin" heq pikërisht rreshtat e tij, edhe ushtrimet që s’i përdor asgjë tjetër, dhe importi mund të bëhet sërish', async () => {
    const store = phone()
    const own = await store.put('workout_sessions', { program_id: null, date: '2026-11-01', status: 'completed', started_at: NOW.toISOString(), ended_at: NOW.toISOString() })
    const workouts = workoutsOf(CSV)
    await run(store, workouts)
    const bench = (await store.all('exercises')).find((row) => row.library_id)!
    await store.put('set_logs', { session_id: own.id, exercise_id: bench.id, position: 0, set_number: 1, weight_kg: 60, reps: 5, is_warmup: false, logged_at: NOW.toISOString() })
    expect(await importedSummary(store)).toEqual({ workouts: 2, sets: 5 })

    await removeImport(store)
    expect(await counts(store)).toEqual({ sessions: 1, sets: 1, exercises: 1 })
    expect(await importedSummary(store)).toBeNull()

    expect(await run(store, workouts)).toEqual({ workouts: 2, sets: 5, exercises: 1 })
    expect(await counts(store)).toEqual({ sessions: 3, sets: 6, exercises: 2 })
    expect(await importedSummary(store)).toEqual({ workouts: 2, sets: 5 })
  })

  it('"(Assisted)" nuk merr kurrë një ushtrim me peshë si propozim', async () => {
    const { items } = await exerciseCatalog(phone())
    for (const name of ['Triceps Dip (Assisted)', 'Pull Up (Assisted)', 'Chest Dip (Assisted)']) {
      const { proposal } = matchName(name, items)
      expect(proposal?.name ?? 'assisted', name).toMatch(/assisted/i)
    }
  })

  it('titulli i stërvitjes mbetet si rreshti i parë i shënimit', async () => {
    const store = phone()
    await run(store, workoutsOf(CSV))
    const notes = (await store.all('workout_sessions')).map((row) => row.notes).sort()
    expect(notes).toEqual(['Pull', 'Push\nMirë'])
  })

  it('një stërvitje e mbyllur me të njëjtin fillim nuk shtohet, edhe kur s’ka ardhur nga importi (eksporti i Vrull)', async () => {
    const store = phone()
    const started = new Date(2026, 9, 5, 18, 0, 0, 420).toISOString()
    const own = await store.put('workout_sessions', { program_id: null, date: '2026-10-05', status: 'completed', started_at: started, ended_at: started })
    await store.put('set_logs', { session_id: own.id, exercise_id: crypto.randomUUID(), position: 0, set_number: 1, weight_kg: 80, reps: 5, is_warmup: false, logged_at: started })
    const workouts = workoutsOf(CSV)
    expect(await alreadyImported(store, workouts)).toBe(1)
    expect(await run(store, workouts)).toMatchObject({ workouts: 1, sets: 2 })
    await removeImport(store)
    expect(await counts(store)).toMatchObject({ sessions: 1, sets: 1 })
  })

  it('një import i vrarë në mes nuk lë stërvitje pa sete', async () => {
    const db = createDatabase(`import-${crypto.randomUUID()}`)
    const store = createLocalStore(db, { userId: () => USER, now: () => NOW })
    const broken = vi.spyOn(db.set_logs, 'bulkPut').mockImplementation(() => {
      throw new Error('vdiq')
    })
    await expect(run(store, workoutsOf(CSV))).rejects.toThrow('vdiq')
    expect(await db.workout_sessions.toArray()).toEqual([])
    broken.mockRestore()
  })

  it('çdo skedar ka shënimin e vet te reminders, që sinkronizimi i dy telefonave t’i mbajë të dy', async () => {
    const store = phone()
    const other = `Date,Workout Name,Exercise Name,Set Order,Weight,Reps
2026-09-01 10:00:00,Legs,Barbell Squat,1,100,5
`
    await run(store, workoutsOf(CSV))
    await run(store, workoutsOf(other))
    const reminders = (await store.all('user_settings'))[0].reminders as Record<string, unknown>
    expect(Object.keys(reminders).filter((key) => key.startsWith('workout_import:'))).toHaveLength(2)
    expect(await importedSummary(store)).toEqual({ workouts: 3, sets: 6 })
    await removeImport(store)
    expect(await counts(store)).toMatchObject({ sessions: 0, sets: 0 })
    expect(await importedSummary(store)).toBeNull()
  })

  it('5 000 sete hyjnë me pjesë, me ecurinë', async () => {
    const store = phone()
    const header = 'Date,Workout Name,Exercise Name,Set Order,Weight,Reps\n'
    const lines = Array.from({ length: 5000 }, (_, index) => {
      const day = new Date(2024, 0, 1 + Math.floor(index / 20))
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
      return `${date} 18:00:00,A,Bench Press (Barbell),${(index % 20) + 1},60,8`
    })
    const workouts = workoutsOf(header + lines.join('\n'))
    const steps: number[] = []
    const started = performance.now()
    const result = await run(store, workouts, (done) => steps.push(done))
    console.info(`5 000 sete: ${Math.round(performance.now() - started)} ms`)
    expect(result).toEqual({ workouts: 250, sets: 5000, exercises: 1 })
    expect(steps[0]).toBe(0)
    expect(steps.at(-1)).toBe(5000)
    expect(steps.length).toBeGreaterThan(5)
    expect((await counts(store)).sets).toBe(5000)
  }, 60_000)
})
