import { dayWeight } from '@/nutrition/targets'
import { navyBodyFat, type Sex } from '@/nutrition/calculator'
import type { ShapePoint } from '@/body/body-shape'
import type { MetricKey } from './metrics'

// Yndyra me shirit te "Shto matjen" (V239), pa UI dhe pa bazë. Formula është ajo e Objektivave (`navyBodyFat`).
// Vlerësimi vetëm propozohet: ruhet kur përdoruesi e pranon, dhe një vlerë e shkruar me dorë fiton.

export interface TapeProfile {
  sex: Sex | null
  heightCm: number | null
}

export interface TapeEstimate {
  pct: number
  /** Perimetrat e marrë nga një matje më e vjetër, me datën e tyre. */
  older: { key: MetricKey; date: string }[]
}

/**
 * Beli duhet të jetë i kësaj date; qafa (dhe vithet te gratë), që maten më rrallë, mund të jenë të matjes së fundit.
 * Null pa gjininë, gjatësinë ose një nga perimetrat, ose kur numri nuk ka kuptim.
 */
export function tapeEstimate(
  { sex, heightCm }: TapeProfile,
  values: Partial<Record<MetricKey, number | null>>,
  previous: Partial<Record<MetricKey, ShapePoint>>,
): TapeEstimate | null {
  const waistCm = values.waist_cm
  if (!sex || heightCm === null || typeof waistCm !== 'number') return null
  const older: TapeEstimate['older'] = []
  const take = (key: MetricKey) => {
    const own = values[key]
    if (typeof own === 'number') return own
    const last = previous[key]
    if (last) older.push({ key, date: last.date })
    return last?.value ?? null
  }
  const neckCm = take('neck_cm')
  const hipCm = sex === 'female' ? take('hips_cm') : null
  if (neckCm === null) return null
  const pct = navyBodyFat({ sex, heightCm, neckCm, waistCm, hipCm })
  return pct === null ? null : { pct: Math.round(pct * 10) / 10, older }
}

export const leanMassKg = (weightKg: number, bodyFatPct: number) => weightKg * (1 - bodyFatPct / 100)

/** Sa e vjetër mund të jetë pesha kundrejt ditës së yndyrës. */
const WEIGHT_DAYS = 14

/** Masa pa yndyrë në ditën e asaj yndyre, me peshën e ditës (`dayWeight`); null pa një peshë afër saj. */
export function leanMassAt(weights: readonly { date: string; weightKg: number }[], bodyFat: ShapePoint): number | null {
  const weight = dayWeight(weights, bodyFat.date)
  if (!weight || (Date.parse(`${bodyFat.date}T00:00:00Z`) - Date.parse(`${weight.date}T00:00:00Z`)) / 86_400_000 > WEIGHT_DAYS) return null
  return leanMassKg(weight.kg, bodyFat.value)
}
