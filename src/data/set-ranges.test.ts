import type { Prescription } from '@/program/types'
import { createDatabase } from './db'
import { trainingProgress } from './progress'
import { setRanges } from './set-ranges'
import { createLocalStore } from './store'

// Çelësi i intervalit (V218b): vetëm herët me të njëjtin intensitet të recetës krahasohen.

const setup = () => createLocalStore(createDatabase(`ranges-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-09-28T12:00:00') })

/** Një program me një ushtrim dhe një recetë; `set` shton një seancë të javës me një set. */
async function programme(prescription: Prescription) {
  const store = setup()
  const exercise = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['chest'] })
  const program = await store.put('programs', { name: 'Provë' })
  const block = await store.put('program_blocks', { program_id: program.id, position: 0, name: 'Faza 1', weeks: 12 })
  const day = await store.put('program_days', { program_id: program.id, position: 0, name: 'Dita' })
  const slot = await store.put('program_slots', { program_id: program.id, day_id: day.id, position: 0, exercise_id: exercise.id, sets: 1, rest_seconds: 90 })
  await store.put('slot_prescriptions', { program_id: program.id, slot_id: slot.id, block_id: null, week: null, prescription })
  const set = async (date: string, week: number, weightKg: number, reps: number) => {
    const session = await store.put('workout_sessions', { program_id: program.id, block_id: block.id, day_id: day.id, week, run: 1, date, status: 'completed', started_at: `${date}T17:00:00`, ended_at: `${date}T18:00:00` })
    return store.put('set_logs', { session_id: session.id, slot_id: slot.id, exercise_id: exercise.id, set_number: 1, weight_kg: weightKg, reps, is_warmup: false, logged_at: `${date}T17:10:00` })
  }
  const rangeOfWeek = async (week: number) => {
    const row = await set('2026-09-01', week, 50, 5)
    return (await setRanges(store, await store.all('workout_sessions')))(row)
  }
  return { store, set, rangeOfWeek }
}

const REPS = { min: 8, max: 10 }

describe('çelësi i intervalit', () => {
  it.each<[string, Prescription, string | null]>([
    ['shkalla', { type: 'rep_ladder', ladder: [REPS] }, '8-10'],
    ['me kohë', { type: 'timed', seconds: 45 }, null],
    ['përqindje', { type: 'percent_1rm', weeks: [{ percent: 85, reps: 5 }] }, '5@85%'],
    ['përqindje me AMRAP', { type: 'percent_1rm', weeks: [{ percent: 85, reps: 5, amrap: true }] }, '5@85%+'],
    // Pesha e linear-it rritet vetëm kur përsëritjet mbyllen: rritja e saj është përparimi vetë, jo recetë tjetër.
    ['progresion', { type: 'linear', startKg: 40, incrementKg: 2.5, reps: 5, failuresBeforeDeload: 3, deloadPercent: 10 }, '5'],
    ['RPE', { type: 'rpe', reps: REPS, rpe: 8 }, '8-10@rpe8'],
    ['RIR', { type: 'rir', reps: REPS, rir: { min: 1, max: 2 } }, '8-10@1-2'],
  ])('%s', async (_, prescription, key) => {
    const { rangeOfWeek } = await programme(prescription)
    expect((await rangeOfWeek(1))?.key ?? null).toBe(key)
  })

  it('5/3/1 me 1RM konstante: javët me përqindje të ndryshme nuk krahasohen, ndryshimi është 0%', async () => {
    const waves = [{ percent: 85, reps: 5 }, { percent: 90, reps: 3 }, { percent: 95, reps: 1 }, { percent: 60, reps: 5 }]
    const { store, set } = await programme({ type: 'percent_1rm', weeks: [...waves, ...waves, ...waves] })
    const dates = ['2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28']
    for (const [index, date] of dates.entries()) {
      const { percent, reps } = waves[index % 4]
      await set(date, index + 1, percent, reps)
    }
    const [row] = (await trainingProgress(store, new Date('2026-09-28T12:00:00'))).strength
    expect(row.change?.delta).toBe(0)
  })
})
