import type { Table } from 'dexie'
import type { HealthDay } from '@/data/db'
import { foodDate, foodDayChange } from '@/nutrition/food-day'
import { shiftDate } from '@/lib/calendar'
import type { HealthConnectPlugin, HealthPermissions } from './plugin'
import { notifyHealthDays } from './store'

// Leximi nga Health Connect në `_health_days` (V126): për çdo ditë ushqimi (V46) hapat (shuma), gjumi (seancat që mbarojnë
// brenda ditës, minutat totale) dhe zemra në qetësi (mesatarja e mostrave), vetëm me lejet e dhëna. Një ditë e kaluar që
// u lexua pas mbarimit me të njëjtat leje nuk lexohet më; sot jo më shpesh se çdo 15 minuta. Kur bashkësia e lejeve
// ndryshon (një leje jepet më vonë) ditët rilexohen; leja e hequr fshin fushën e saj (pa asnjë leje: gjithë tabelën).
// Asnjë gabim i plugin-it nuk del jashtë.

export const TODAY_REFRESH_MS = 15 * 60_000
export const HEALTH_DAYS = 14

type DaysTable = Pick<Table<HealthDay, string>, 'get' | 'put' | 'bulkGet' | 'toArray' | 'clear' | 'delete'>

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

/** Sa para mesnatës ("dita e ushqimit") kërkohet gjumi: Health Connect mund t'i filtrojë seancat sipas fillimit, jo mbivendosjes. */
const SLEEP_LOOKBACK_MS = 24 * 3_600_000

const READ_KEYS = ['steps', 'sleep', 'restingHeartRate'] as const

/** Çelësi i lejeve të leximit të dhëna, që ruhet te rreshti. */
export const grantsKey = (granted: Partial<HealthPermissions>) => READ_KEYS.filter((key) => granted[key]).join(',')

/** Minutat e bashkimit të intervaleve (seancat e dy app-eve që mbivendosen, p.sh. Samsung Health dhe një tjetër, numërohen një herë). */
function mergedMinutes(sessions: { start: string; end: string }[]): number {
  const spans = sessions
    .map((session) => ({ start: Date.parse(session.start), end: Date.parse(session.end) }))
    .filter((span) => Number.isFinite(span.start) && Number.isFinite(span.end) && span.end > span.start)
    .sort((a, b) => a.start - b.start)
  let total = 0
  let current: { start: number; end: number } | null = null
  for (const span of spans) {
    if (current && span.start <= current.end) current.end = Math.max(current.end, span.end)
    else {
      if (current) total += current.end - current.start
      current = { ...span }
    }
  }
  if (current) total += current.end - current.start
  return total / 60_000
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
      // Nga 24 orë para fillimit: nata fillon para ditës dhe nuk dimë nëse Health Connect filtron sipas mbivendosjes apo fillimit.
      const { sessions } = await plugin.readSleep({ start: new Date(range.start.getTime() - SLEEP_LOOKBACK_MS).toISOString(), end })
      // Seanca i përket ditës ku mbaron (nata që mbaron mëngjesin e kësaj dite); intervalet që mbivendosen bashkohen.
      const minutes = mergedMinutes(sessions.filter((session) => session.end >= start && session.end < end))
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

/** Fshin nga rreshtat fushat pa leje; rreshti pa asnjë fushë hiqet. True kur ndryshoi diçka. */
async function dropUngranted(table: DaysTable, granted: HealthPermissions): Promise<boolean> {
  let changed = false
  for (const row of await table.toArray()) {
    const next: HealthDay = { ...row }
    if (!granted.steps) delete next.steps
    if (!granted.sleep) delete next.sleepMinutes
    if (!granted.restingHeartRate) delete next.restingHeartRate
    if (next.steps === row.steps && next.sleepMinutes === row.sleepMinutes && next.restingHeartRate === row.restingHeartRate) continue
    changed = true
    if (next.steps === undefined && next.sleepMinutes === undefined && next.restingHeartRate === undefined) await table.delete(row.date)
    else await table.put(next)
  }
  return changed
}

/**
 * Rifreskon `_health_days` për `days` ditët e fundit (parazgjedhur 14). `permissions`: lejet që zbatohen (aplikacioni jep ato
 * të përdoruesit të lidhur); pa to merren nga plugin-i. Pa asnjë leje tabela pastrohet. Nuk hedh kurrë gabim.
 */
export async function refreshHealthDays(
  table: DaysTable,
  plugin: HealthConnectPlugin,
  { now, wakeTime, days = HEALTH_DAYS, permissions }: { now: Date; wakeTime: string; days?: number; permissions?: HealthPermissions },
): Promise<void> {
  try {
    const granted = permissions ?? (await plugin.permissions())
    // Leja e hequr: çfarë u lexua me të nuk qëndron te telefoni dhe ekranet njoftohen.
    const grants = grantsKey(granted)
    if (grants === '') {
      const had = (await table.toArray()).length > 0
      await table.clear()
      if (had) notifyHealthDays()
      return
    }
    let changed = await dropUngranted(table, granted)
    const today = foodDate(now, wakeTime)
    for (let back = days - 1; back >= 0; back -= 1) {
      const date = shiftDate(today, -back)
      const range = foodDayRange(date, wakeTime)
      const existing = await table.get(date)
      if (existing) {
        const readAt = Date.parse(existing.readAt)
        // Me të njëjtat leje: dita e kaluar e lexuar pas mbarimit nuk rilexohet, sot jo më shpesh se çdo 15 minuta.
        if (existing.grants === grants) {
          if (back > 0 && readAt >= range.end.getTime()) continue
          if (back === 0 && now.getTime() - readAt < TODAY_REFRESH_MS && now.getTime() >= readAt) continue
        }
      }
      const read = await readDay(plugin, granted, range, now)
      // Fusha pa leje ose me lexim të dështuar mbetet siç ishte; një ditë me gabim nuk shënohet e lexuar (rilexohet herën tjetër).
      const pick = (field: keyof Fields) => (read[field] && (!read.failed || read[field].value !== undefined) ? read[field].value : existing?.[field])
      const row: HealthDay = { date, readAt: read.failed ? (existing?.readAt ?? new Date(0).toISOString()) : now.toISOString() }
      const grantsRead = read.failed ? existing?.grants : grants
      if (grantsRead !== undefined) row.grants = grantsRead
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
