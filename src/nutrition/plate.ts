import type { Macros } from './targets'

// Pjesët e pjatës (V237a): sa për qind e kalorive të vaktit vjen nga proteina (4 kcal/g), karbohidratet (4) dhe yndyra
// (9). Përqindjet janë të plota dhe mblidhen 100 (mbetja më e madhe).

export interface PlateShares {
  protein: number
  carbs: number
  fat: number
}

/** Null kur vakti nuk ka makro. */
export function plateShares(macros: Pick<Macros, 'proteinG' | 'carbsG' | 'fatG'>): PlateShares | null {
  const kcal = [macros.proteinG * 4, macros.carbsG * 4, macros.fatG * 9].map((value) => Math.max(0, value || 0))
  const total = kcal[0] + kcal[1] + kcal[2]
  if (total <= 0) return null
  const exact = kcal.map((value) => (value / total) * 100)
  const whole = exact.map(Math.floor)
  const order = exact.map((value, index) => ({ index, rest: value - whole[index] })).sort((a, b) => b.rest - a.rest)
  for (let extra = 100 - whole[0] - whole[1] - whole[2], i = 0; extra > 0; extra--, i++) whole[order[i].index] += 1
  return { protein: whole[0], carbs: whole[1], fat: whole[2] }
}
