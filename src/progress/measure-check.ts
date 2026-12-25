import { METRICS, type MetricKey } from './metrics'
import type { ShapePoint } from '@/body/body-shape'

// Kontrolli i një shtypjeje të gabuar te "Shto matjen" (V199): një vlerë shumë larg matjes së fundit pyet
// një herë para ruajtjes. Pesha: mbi 5%, ose 10% kur matja e fundit është më e vjetër se 14 ditë.
// Një perimetër: mbi 10%. Pa matje të mëparshme nuk pyet; % e yndyrës nuk kontrollohet.

const DAY_MS = 86_400_000
const RECENT_DAYS = 14

export interface Jump {
  key: MetricKey
  value: number
  before: ShapePoint
}

/** Vlerat e `values` (ato që do të ruhen te `date`) që janë shumë larg matjes së fundit para saj. */
export function measureJumps(values: Partial<Record<MetricKey, number | null>>, previous: Partial<Record<MetricKey, ShapePoint>>, date: string): Jump[] {
  return METRICS.flatMap(({ key, unit }): Jump[] => {
    const value = values[key]
    const before = previous[key]
    if (typeof value !== 'number' || !before || unit === '%') return []
    const old = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${before.date}T00:00:00Z`)) / DAY_MS > RECENT_DAYS
    const limit = unit === 'kg' && !old ? 0.05 : 0.1
    // Një hapësirë e vogël, që saktësisht 5% ose 10% të mos pyesë nga rrumbullakimi i presjes.
    return Math.abs(value - before.value) > before.value * limit + 1e-9 ? [{ key, value, before }] : []
  })
}
