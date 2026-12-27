import type { Macros } from './targets'

// Pjesët e pjatës (V237a): sa për qind e kalorive të vaktit vjen nga proteina (4 kcal/g), karbohidratet (4) dhe yndyra
// (9). Kur kaloritë e vaktit janë dukshëm mbi shumën e tyre (alkool, kalori të shënuara pa makro), teprica është pjesë më
// vete (V260c). Përqindjet janë të plota dhe mblidhen 100 (mbetja më e madhe).

export interface PlateShares {
  protein: number
  carbs: number
  fat: number
  other: number
}

/** Vlerat e katalogut s'dalin gjithmonë 4/4/9: nën këto dy kufij teprica nuk numërohet. */
const OTHER_MIN_SHARE = 0.15
const OTHER_MIN_KCAL = 20

/** Null kur vakti nuk ka makro dhe as kalori që ia vlen. */
export function plateShares(macros: Pick<Macros, 'proteinG' | 'carbsG' | 'fatG'> & { kcal?: number }): PlateShares | null {
  const parts = [macros.proteinG * 4, macros.carbsG * 4, macros.fatG * 9].map((value) => Math.max(0, value || 0))
  const counted = parts[0] + parts[1] + parts[2]
  // Vetëm pije të forta: kalori pa asnjë makro, e gjithë pjata është pjesë më vete.
  if (counted <= 0) return (macros.kcal || 0) > OTHER_MIN_KCAL ? { protein: 0, carbs: 0, fat: 0, other: 100 } : null
  const rest = (macros.kcal || 0) - counted
  const other = rest > counted * OTHER_MIN_SHARE && rest > OTHER_MIN_KCAL ? rest : 0
  const exact = [...parts, other].map((value) => (value / (counted + other)) * 100)
  const whole = exact.map(Math.floor)
  const order = exact.map((value, index) => ({ index, left: value - whole[index] })).sort((a, b) => b.left - a.left)
  for (let extra = 100 - whole.reduce((sum, value) => sum + value, 0), i = 0; extra > 0; extra--, i++) whole[order[i].index] += 1
  return { protein: whole[0], carbs: whole[1], fat: whole[2], other: whole[3] }
}
