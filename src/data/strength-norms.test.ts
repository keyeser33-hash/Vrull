import { createDatabase } from './db'
import { saveMeasurement } from './progress'
import { createLocalStore } from './store'
import { strengthAgainstNorms } from './strength-norms'

// Forca kundrejt garuesve (V121) nga baza: setet e stërvitjeve, ushtrimet sipas `library_id` (edhe nga një
// program), pesha mesatare e fundit si te Progresi, gjinia dhe viti i lindjes te `user_settings`.

const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-06T12:00:00')
const setup = () => createLocalStore(createDatabase(`strength-norms-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOW })
type Store = ReturnType<typeof setup>

async function seed(store: Store) {
  await store.put('exercises', { id: 'ex-squat', library_id: 'Barbell_Squat', name: 'Barbell Squat', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['quadriceps'] })
  await store.put('exercises', { id: 'ex-bench', library_id: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Barbell Bench Press - Medium Grip', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['chest'] })
  await store.put('exercises', { id: 'ex-curl', library_id: 'Barbell_Curl', name: 'Barbell Curl', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['biceps'] })
  await store.put('workout_sessions', { id: 'w1', status: 'completed', started_at: '2026-12-01T17:00:00', ended_at: '2026-12-01T18:30:00', run: 1, week: 1 })
  const sets: [string, number, number][] = [
    ['ex-squat', 120, 5], // e1RM 140
    ['ex-bench', 90, 5], // e1RM 105
    ['ex-curl', 40, 10],
  ]
  for (const [index, [exercise, weight, reps]] of sets.entries()) {
    await store.put('set_logs', { session_id: 'w1', exercise_id: exercise, position: index, set_number: 1, weight_kg: weight, reps, rir: 0, is_warmup: false, logged_at: `2026-12-01T17:${10 + index}:00` })
  }
  await saveMeasurement(store, '2026-12-04', { weight_kg: 79 })
  await saveMeasurement(store, '2026-12-05', { weight_kg: 81 })
}

describe('forca kundrejt garuesve nga baza', () => {
  it('e1RM ÷ mesatarja e fundit e peshës, me grupin nga profili', async () => {
    const store = setup()
    await seed(store)
    await store.put('user_settings', { sex: 'female', birth_year: 1990 })
    const result = (await strengthAgainstNorms(store, NOW))!
    // Mesatarja 7-ditore e 5 dhjetorit: (79 + 81) / 2 = 80.
    expect(result.bodyWeightKg).toBe(80)
    // Mosha 2026 − 1990 = 36: gratë 36–59.
    expect(result.group).toEqual({ sex: 'female', age: '36-59', assumedSex: false, assumedAge: false })
    expect(result.rows.map((row) => [row.lift, row.name, row.e1rmKg, row.ratio, row.band.index])).toEqual([
      // 140 / 80 = 1,75: gratë 36–59 squat 70 = 1.73, 90 = 2.05.
      ['squat', 'Barbell Squat', 140, 1.75, 4],
      // 105 / 80 = 1,31: bench 90 = 1.28.
      ['bench', 'Barbell Bench Press - Medium Grip', 105, 1.31, 5],
    ])
  })

  it('pa cilësime: burrat 18–35', async () => {
    const store = setup()
    await seed(store)
    expect((await strengthAgainstNorms(store, NOW))!.group).toEqual({ sex: 'male', age: '18-35', assumedSex: true, assumedAge: true })
  })

  it('pa peshë trupi: asgjë', async () => {
    const store = setup()
    await seed(store)
    for (const row of await store.all('body_measurements')) await store.remove('body_measurements', row.id)
    expect(await strengthAgainstNorms(store, NOW)).toBeNull()
  })
})
