import type { Table } from 'dexie'
import type { HealthDay } from '@/data/db'
import { foodDate, foodDayChange } from '@/nutrition/food-day'
import { shiftDate } from '@/lib/calendar'
import type { HealthConnectPlugin, HealthPermissions } from './plugin'
import { notifyHealthDays } from './store'

// Leximi nga Health Connect në `_health_days` (V126): për çdo ditë ushqimi (V46) hapat (shuma), gjumi (seancat që mbarojnë
// brenda ditës, minutat totale) dhe zemra në qetësi (mesatarja e mostrave), vetëm me lejet e dhëna. Një ditë e kaluar që
// u lexua pas mbarimit nuk lexohet më; sot jo më shpesh se çdo 15 minuta. Asnjë gabim i plugin-it nuk del jashtë.

export const TODAY_REFRESH_MS = 15 * 60_000
export const HEALTH_DAYS = 14

type DaysTable = Pick<Table<HealthDay, string>, 'get' | 'put' | 'bulkGet'>

/** Çasti lokal i një ore ("HH:MM") në një datë; `shift` ditë më vonë. */
function atTime(date: string, time: string, shift = 0): Date {
  const [year, month, day] = shiftDate(date, shift).split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

/** Dita e ushqimit si interval [fillimi, fundi) çastesh; fillimi është ora e ndërrimit të ditës (V108). */
export function foodDayRange(date: string, wakeTime: string): { start: Date; end: Date } {
  const change = foodDayChange(wakeTime)
  return { start: atTime(date, change), end: atTime(date, change, 1) }
}

const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length

type Fields = Pick<HealthDay, 'steps' | 'sleepMinutes' | 'restingHeartRate'>
type Read = { [K in keyof Fields]?: { value: Fields[K] } } & { failed: boolean }

/** Një lexim i ditës: një fushë ekziston vetëm kur leja është dhënë dhe leximi mbaroi (`value` mund të jetë bosh = pa të dhëna). */
async function readDay(plugin: HealthConnectPlugin, granted: HealthPermissions, range: { start: Date; end: Date }, until: Date): Promise<Read> {
  const start = range.start.toISOString()
  const end = new Date(Math.min(range.end.getTime(), until.getTime())).toISOString()
  const read: Read = { failed: false }
  if (granted.steps) {
    try {
      const { steps } = await plugin.readSteps({ start, end })
      read.steps = { value: steps > 0 ? Math.round(steps) : undefined }
    } catch {
      read.failed = true
    }
  }
  if (granted.sleep) {
    try {
      const { sessions } = await plugin.readSleep({ start, end })
      // Seanca i përket ditës ku mbaron (nata që mbaron mëngjesin e kësaj dite).
      const minutes = sessions
        .filter((session) => session.end >= start && session.end < end)
        .reduce((total, session) => total + Math.max(0, (Date.parse(session.end) - Date.parse(session.start)) / 60_000), 0)
      read.sleepMinutes = { value: minutes > 0 ? Math.round(minutes) : undefined }
    } catch {
      read.failed = true
    }
  }
  if (granted.restingHeartRate) {
    try {
      const { samples } = await plugin.readRestingHeartRate({ start, end })
      read.restingHeartRate = { value: samples.length > 0 ? Math.round(average(samples.map((sample) => sample.bpm))) : undefined }
    } catch {
      read.failed = true
    }
  }
  return read
}

/** Rifreskon `_health_days` për `days` ditët e fundit (parazgjedhur 14). Nuk hedh kurrë gabim. */
export async function refreshHealthDays(
  table: DaysTable,
  plugin: HealthConnectPlugin,
  { now, wakeTime, days = HEALTH_DAYS }: { now: Date; wakeTime: string; days?: number },
): Promise<void> {
  try {
    const granted = await plugin.permissions()
    if (!granted.steps && !granted.sleep && !granted.restingHeartRate) return
    const today = foodDate(now, wakeTime)
    let changed = false
    for (let back = days - 1; back >= 0; back -= 1) {
      const date = shiftDate(today, -back)
      const range = foodDayRange(date, wakeTime)
      const existing = await table.get(date)
      if (existing) {
        const readAt = Date.parse(existing.readAt)
        if (back > 0 && readAt >= range.end.getTime()) continue
        if (back === 0 && now.getTime() - readAt < TODAY_REFRESH_MS && now.getTime() >= readAt) continue
      }
      const read = await readDay(plugin, granted, range, now)
      // Fusha pa leje ose me lexim të dështuar mbetet siç ishte; një ditë me gabim nuk shënohet e lexuar (rilexohet herën tjetër).
      const pick = (field: keyof Fields) => (read[field] && (!read.failed || read[field].value !== undefined) ? read[field].value : existing?.[field])
      const row: HealthDay = { date, readAt: read.failed ? (existing?.readAt ?? new Date(0).toISOString()) : now.toISOString() }
      const steps = pick('steps')
      const sleepMinutes = pick('sleepMinutes')
      const restingHeartRate = pick('restingHeartRate')
      if (steps !== undefined) row.steps = steps
      if (sleepMinutes !== undefined) row.sleepMinutes = sleepMinutes
      if (restingHeartRate !== undefined) row.restingHeartRate = restingHeartRate
      if (read.failed && steps === undefined && sleepMinutes === undefined && restingHeartRate === undefined) continue
      await table.put(row)
      changed = true
    }
    if (changed) notifyHealthDays()
  } catch {
    // Gabimi i plugin-it ose i bazës nuk del jashtë: ditët ekzistuese mbeten.
  }
}
