// Objektivat e ushqimit (SPEC §9, Shtojca C): totalet e ditës shembull të Jimit për 180 lb
// (81,65 kg), të shkallëzuara sipas peshës.

export type DayType = 'training' | 'rest'

export interface Macros {
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
}

export const JIM_WEIGHT_KG = 81.65

export const JIM_TOTALS: Record<DayType, Macros> = {
  rest: { kcal: 3100, proteinG: 265, carbsG: 260, fatG: 110 },
  training: { kcal: 3700, proteinG: 335, carbsG: 340, fatG: 110 },
}

export function nutritionTargets(weightKg: number, dayType: DayType): Macros {
  const scale = weightKg / JIM_WEIGHT_KG
  const totals = JIM_TOTALS[dayType]
  return {
    kcal: Math.round(totals.kcal * scale),
    proteinG: Math.round(totals.proteinG * scale),
    carbsG: Math.round(totals.carbsG * scale),
    fatG: Math.round(totals.fatG * scale),
  }
}

const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)

/** Kaq matje në 7 ditë që vlera të quhet "Mesatarja e 7 ditëve" (V221c). */
export const AVERAGE_WEIGH_INS = 3

export interface DayWeight {
  kg: number
  /** Data e matjes së fundit deri në atë ditë. */
  date: string
  /** Sa matje ka në 7 ditët deri në atë ditë. */
  weighIns: number
  /** `kg` është mesatarja e 7 ditëve; përndryshe matja e fundit. */
  averaged: boolean
}

/**
 * Pesha e një dite, e njëjta kudo: mesatarja e matjeve të 7 ditëve deri në atë ditë kur janë të
 * paktën 3, përndryshe matja e fundit deri në atë ditë.
 */
export function dayWeight(measurements: readonly { date: string; weightKg: number }[], date: string): DayWeight | null {
  const today = dayNumber(date)
  const upToDate = measurements.filter((entry) => dayNumber(entry.date) <= today).sort((a, b) => b.date.localeCompare(a.date))
  if (upToDate.length === 0) return null
  const week = upToDate.filter((entry) => today - dayNumber(entry.date) < 7)
  const averaged = week.length >= AVERAGE_WEIGH_INS
  const kg = averaged ? Math.round((week.reduce((total, entry) => total + entry.weightKg, 0) / week.length) * 100) / 100 : upToDate[0].weightKg
  return { kg, date: upToDate[0].date, weighIns: week.length, averaged }
}

/** Pesha për objektivat e një dite (`dayWeight`). */
export function bodyweightForTargets(measurements: { date: string; weightKg: number }[], date: string): number | null {
  return dayWeight(measurements, date)?.kg ?? null
}

/** Pesha e Jimit vlen pa ndryshime për 160–200 lb; jashtë tyre app-i e thotë. */
export const JIM_RANGE_KG = { min: 72.6, max: 90.7 }
/** E njëjta gamë si te PDF-ja e Jimit, për tekstet me lb (V115). */
export const JIM_RANGE_LB = { min: 160, max: 200 }

/** Gama e Jimit në njësinë e zgjedhur, për tekstet. */
export const jimRange = (unit: 'kg' | 'lb') => (unit === 'lb' ? JIM_RANGE_LB : JIM_RANGE_KG)
