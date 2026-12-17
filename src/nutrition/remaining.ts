import type { Macros } from './targets'

// Sa mbetet gjatë shtimit të ushqimit (V150, SPEC §0.3s): objektivat e ditës − të shënuarat − shporta. Logjikë e pastër, pa UI.

export type DayRemaining = {
  /** Kalori të mbetura (negative kur kalohet objektivi), rrumbullakuar një herë në fund. */
  kcal: number
  proteinG: number
  /** Kaloritë mbi objektiv, ose null kur ka ende vend. */
  overKcal: number | null
  /** Proteina u mbyll (mbetja ≤ 0). */
  proteinClosed: boolean
}

type Amount = Pick<Macros, 'kcal' | 'proteinG'>

export function dayRemaining(targets: Amount | null, totals: Amount, basket: Amount): DayRemaining | null {
  if (!targets) return null
  const kcal = Math.round(targets.kcal - totals.kcal - basket.kcal)
  const proteinG = Math.round(targets.proteinG - totals.proteinG - basket.proteinG)
  return { kcal, proteinG, overKcal: kcal < 0 ? -kcal : null, proteinClosed: proteinG <= 0 }
}
