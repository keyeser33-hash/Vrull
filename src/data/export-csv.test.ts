import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/files/csv'
import { parseWorkoutCsv } from '@/files/workout-csv'
import { currentI18n } from '@/i18n'
import { createDatabase } from './db'
import { csvFiles } from './export-csv'
import { createLocalStore } from './store'

// Tre skedarët CSV (V236a) nga baza lokale.

const NOW = new Date(2026, 10, 8, 12, 0)
const store = () => createLocalStore(createDatabase(`csv-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => NOW })

describe('CSV', () => {
  it('stërvitjet me kolonat e Strong-ut, ushqimi dhe matjet, në njësinë e zgjedhur', async () => {
    const s = store()
    const curl = await s.put('exercises', { name: 'Curl, EZ "bar"', equipment: 'ez_bar', tracking: 'weight_reps' })
    const session = await s.put('workout_sessions', { program_id: null, status: 'completed', date: '2026-11-05', started_at: new Date(2026, 10, 5, 18, 0).toISOString(), ended_at: new Date(2026, 10, 5, 19, 5).toISOString(), notes: 'Krahë\ndy\nrreshta' })
    const set = (number: number, extra: Record<string, unknown>) =>
      s.put('set_logs', { session_id: session.id, exercise_id: curl.id, position: 0, set_number: number, weight_kg: 30, reps: 10, is_warmup: false, technique: 'none', logged_at: new Date(2026, 10, 5, 18, number).toISOString(), ...extra })
    await set(1, { is_warmup: true, weight_kg: 10 })
    await set(2, { rir: 2 })
    await set(3, { technique: 'drop_set', segments: [{ weight_kg: 20, reps: 8 }] })
    const food = await s.put('foods', { name: 'Kos, i plotë' })
    await s.put('diary_entries', { date: '2026-11-05', meal: 'lunch', food_id: food.id, grams: 150.5, kcal: 92.3, protein_g: 5.2, carbs_g: 7, fat_g: 4.8, logged_at: NOW.toISOString() })
    await s.put('body_measurements', { date: '2026-11-05', weight_kg: 88.4, waist_cm: 90.5 })

    const [workouts, diary, body] = await csvFiles(s, currentI18n(), 'kg')
    expect([workouts.name, diary.name, body.name]).toEqual(['vrull-workouts-2026-11-08.csv', 'vrull-food-2026-11-08.csv', 'vrull-measurements-2026-11-08.csv'])
    const rows = parseCsv(workouts.data)
    expect(rows[0]).toEqual(['Workout #', 'Date', 'Workout Name', 'Duration (sec)', 'Exercise Name', 'Set Order', 'Weight (kg)', 'Reps', 'RPE', 'Distance (meters)', 'Seconds', 'Notes', 'Workout Notes'])
    expect(rows.slice(1).map((row) => [row[5], row[6], row[7], row[8]])).toEqual([['W', '10', '10', ''], ['1', '30', '10', '8'], ['2', '30', '10', ''], ['D', '20', '8', '']])
    expect(rows[1].slice(1, 5)).toEqual(['2026-11-05 18:00:00', expect.any(String), '3900', 'Curl, EZ "bar"'])
    // Rreshti i parë i shënimit të një stërvitjeje të lirë është emri i saj (V263a).
    expect([rows[1][2], rows[1][12]]).toEqual(['Krahë', 'dy\nrreshta'])
    expect(parseCsv(diary.data)[1]).toEqual(['2026-11-05', 'Dreka', 'Kos, i plotë', '150.5', '', '92.3', '5.2', '7', '4.8'])
    expect(parseCsv(body.data)[1].slice(0, 7)).toEqual(['2026-11-05', '88.4', '', '', '', '', '90.5'])

    // Vrull e lexon vetë eksportin e vet.
    const back = parseWorkoutCsv(workouts.data)
    expect(back.ok && back.workouts[0].exercises[0].sets.map((entry) => [entry.kind, entry.weightKg, entry.reps])).toEqual([['warmup', 10, 10], ['normal', 30, 10], ['normal', 30, 10], ['drop', 20, 8]])

    const [pounds] = await csvFiles(s, currentI18n(), 'lb')
    expect(parseCsv(pounds.data)[0][6]).toBe('Weight (lbs)')
    expect(parseCsv(pounds.data)[2][6]).toBe('66.1')
  })

  it('pa të dhëna mbetet vetëm kreu', async () => {
    for (const file of await csvFiles(store(), currentI18n(), 'kg')) expect(parseCsv(file.data)).toHaveLength(1)
  })
})
