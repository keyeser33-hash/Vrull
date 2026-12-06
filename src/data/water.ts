import { GLASS_ML, waterTargetMl } from '@/nutrition/water'
import { dayBasics } from './nutrition'
import type { LocalStore } from './store'
import { weatherExtraOn } from './weather-days'

// Uji i ditës (V36, V2-E2-07): një gotë me një prekje te Sot, "Kthe mbrapsht" heq të fundit.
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
