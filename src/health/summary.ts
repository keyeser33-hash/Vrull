import type { HealthDay } from '@/data/db'
import { shiftDate } from '@/lib/calendar'

// Përmbledhjet e Health Connect (V126), pa UI: hapat, gjumi dhe zemra në qetësi nga `_health_days`.

const byDate = (days: HealthDay[]) => new Map(days.map((day) => [day.date, day]))
const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length

/** Datat e `count` ditëve para `today` (pa sot), nga më e vjetra. */
const before = (today: string, count: number) => Array.from({ length: count }, (_, index) => shiftDate(today, index - count))

export const STEPS_MIN_DAYS = 3
export const HEART_MIN_DAYS = 5

/** Mesatarja e hapave të 7 ditëve të plota para sotme, vetëm ditët me vlerë; null nën 3 ditë. */
export function stepsAverage(days: HealthDay[], today: string): number | null {
  const rows = byDate(days)
  const values = before(today, 7).flatMap((date) => {
    const steps = rows.get(date)?.steps
    return steps === undefined ? [] : [steps]
  })
  return values.length < STEPS_MIN_DAYS ? null : Math.round(mean(values))
}

/** Mesatarja e gjumit të 7 netëve të fundit (deri te sot, që mbaron mëngjesin e sotëm); null nën 3 net. */
export function sleepAverage(days: HealthDay[], today: string): number | null {
  const rows = byDate(days)
  const values = [...before(today, 6), today].flatMap((date) => {
    const minutes = rows.get(date)?.sleepMinutes
    return minutes === undefined ? [] : [minutes]
  })
  return values.length < STEPS_MIN_DAYS ? null : Math.round(mean(values))
}

/** Gjumi i natës së fundit si propozim për check-in-in: 15 minuta të rrumbullakosura, 0–840 (si daily_states); ose null. */
export function sleepProposal(days: HealthDay[], today: string): number | null {
  const minutes = byDate(days).get(today)?.sleepMinutes
  if (minutes === undefined) return null
  const rounded = Math.min(840, Math.round(minutes / 15) * 15)
  return rounded > 0 ? rounded : null
}

/** Zemra në qetësi e sotme dhe ndryshimi ndaj mesatares së 14 ditëve para sotme; null pa sot ose nën 5 ditë baze. */
export function restingHeartNote(days: HealthDay[], today: string): { bpm: number; diff: number } | null {
  const rows = byDate(days)
  const bpm = rows.get(today)?.restingHeartRate
  if (bpm === undefined) return null
  const base = before(today, 14).flatMap((date) => {
    const value = rows.get(date)?.restingHeartRate
    return value === undefined ? [] : [value]
  })
  if (base.length < HEART_MIN_DAYS) return null
  return { bpm, diff: Math.round(bpm - mean(base)) }
}

/** Zemra në qetësi e fundit (ditën më të re me vlerë, deri te sot). */
export function latestRestingHeart(days: HealthDay[], today: string): { bpm: number; date: string } | null {
  const latest = days.filter((day) => day.restingHeartRate !== undefined && day.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0]
  return latest ? { bpm: latest.restingHeartRate!, date: latest.date } : null
}
