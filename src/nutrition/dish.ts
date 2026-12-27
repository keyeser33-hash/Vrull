import { macrosFor, sumMacros } from './jim'
import type { Macros } from './targets'

// Gatimi (V240): një gjellë me përbërës. Uji dhe avullimi ndryshojnë peshën, ndaj vlerat për 100 g dalin nga pesha e
// gjellës së gatuar; pa të, nga shuma e përbërësve. Logjikë e pastër.

export interface DishPart {
  per100: Macros
  grams: number
}

export interface DishValues {
  /** Pesha mbi të cilën llogariten vlerat: e gatuar, ose shuma e përbërësve. */
  totalG: number
  weighed: boolean
  per100: Macros
  portionG: number | null
  perPortion: Macros | null
}

export function dishValues(parts: readonly DishPart[], cookedG: number | null, servings: number | null): DishValues | null {
  const raw = parts.reduce((sum, part) => sum + part.grams, 0)
  if (parts.length === 0 || raw <= 0) return null
  const totalG = cookedG ?? raw
  const whole = sumMacros(parts.map((part) => macrosFor(part.per100, part.grams)))
  const per = (grams: number): Macros => ({ kcal: (whole.kcal * grams) / totalG, proteinG: (whole.proteinG * grams) / totalG, carbsG: (whole.carbsG * grams) / totalG, fatG: (whole.fatG * grams) / totalG })
  const portionG = servings ? totalG / servings : null
  return { totalG, weighed: cookedG !== null, per100: per(100), portionG, perPortion: portionG === null ? null : per(portionG) }
}

/** Numri i porcioneve kur gramët janë shumëfish i gjysmës së porcionit (150 g me porcion 50 g = 3), përndryshe null. */
export function servingCount(grams: number, servingG: number | null): number | null {
  if (!servingG || servingG <= 0) return null
  const count = grams / servingG
  const halves = Math.round(count * 2)
  return halves > 0 && Math.abs(count * 2 - halves) < 0.001 ? halves / 2 : null
}

/** Porcionet që mbeten kur u hëngër pjesa `eatenShare` e tenxheres, me një shifër pas presjes. */
export function portionsLeft(servings: number, eatenShare: number): number {
  return Math.max(0, Math.round(servings * (1 - eatenShare) * 10) / 10)
}
