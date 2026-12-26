import { foodDate } from '@/nutrition/food-day'
import { GLASS_ML, waterTargetMl } from '@/nutrition/water'
import { dayBasics } from './nutrition'
import { readProfile } from './profile'
import type { LocalStore } from './store'
import { weatherExtraOn } from './weather-days'

// Uji i ditës (V36, V2-E2-07): një gotë me një prekje te Sot dhe te Ushqimi; fleta e ujit heq secilën gotë (V203).
// Rreshtat: `water_logs` (ml dhe ora), të sinkronizuar.

export interface WaterDay {
  date: string
  totalMl: number
  /** Null pa peshë. */
  targetMl: number | null
  /** Rreshti i fundit i ditës, për "Kthe mbrapsht". */
  lastId: string | null
  /** Pjesa e objektivit nga vapa (V127), 0 pa shtesë. */
  weatherExtraMl: number
}

/** Objektivi përfshin shtesën e motit që ka ruajtur telefoni për atë datë (V127, `_weather_days`); pa rrjet. */
export async function waterDay(store: LocalStore, date: string): Promise<WaterDay> {
  const [rows, { dayType, weightKg }, weatherExtraMl] = await Promise.all([store.where('water_logs', 'date', date), dayBasics(store, date), weatherExtraOn(store, date)])
  const sorted = [...rows].sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
  return {
    date,
    totalMl: sorted.reduce((total, row) => total + Number(row.ml ?? 0), 0),
    targetMl: weightKg === null ? null : waterTargetMl(weightKg, dayType, weatherExtraMl),
    lastId: sorted.at(-1)?.id ?? null,
    weatherExtraMl: weightKg === null ? 0 : Math.max(0, weatherExtraMl),
  }
}

/** Shton një gotë (ose sasinë e dhënë) dhe kthen id-në e rreshtit. */
export async function addWater(store: LocalStore, date: string, at: Date = new Date(), ml = GLASS_ML): Promise<string> {
  const row = await store.put('water_logs', { date, ml, logged_at: at.toISOString() })
  return row.id
}

export async function undoWater(store: LocalStore, id: string) {
  await store.remove('water_logs', id)
}

export interface WaterLog {
  id: string
  ml: number
  /** Kur u pi, ISO. */
  at: string
}

/** Gotat e ditës, më të rejat lart (fleta e ujit, V203). */
export async function waterLogs(store: LocalStore, date: string): Promise<WaterLog[]> {
  const rows = await store.where('water_logs', 'date', date)
  return rows.map((row) => ({ id: row.id, ml: Number(row.ml ?? 0), at: String(row.logged_at) })).sort((a, b) => b.at.localeCompare(a.at))
}

/**
 * Ora e një gote të shtuar për `date`: tani, kur dita e ushqimit është ajo; për një ditë tjetër, ora e tanishme brenda
 * asaj dite të ushqimit (V46): para ndërrimit të ditës, bie pas mesnatës së nesërme.
 */
export async function waterTime(store: LocalStore, date: string, now: Date = store.now()): Promise<Date> {
  const { wakeTime } = await readProfile(store)
  if (foodDate(now, wakeTime) === date) return now
  const at = new Date(`${date}T00:00:00`)
  at.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds())
  if (foodDate(at, wakeTime) !== date) at.setDate(at.getDate() + 1)
  return at
}

/** "Zhbëj" pas heqjes së një gote: kthehet i njëjti rresht. */
export async function restoreWater(store: LocalStore, id: string) {
  await store.put('water_logs', { id }, { revive: true })
}
