// Disqet për anë (bordi "Seanca · tastiera", V227), pa UI: shufra olimpike 20 kg dhe disqet që ka palestra. Vetëm për ushtrimet me shufër; një peshë që disqet
// nuk e bëjnë (61 kg) ose nën shufrën nuk tregohet. Shufra mund të jetë 15, 10 kg ose 0 (pa shufër).

export const BAR_KG = 20
/** Shufrat që zgjedh përdoruesi (bordi "Seanca · tastiera"): olimpike 20, 15, 10 kg, ose pa shufër (0). */
export const BAR_OPTIONS = [20, 15, 10, 0] as const
export const isBarKg = (value: unknown): value is (typeof BAR_OPTIONS)[number] => (BAR_OPTIONS as readonly unknown[]).includes(value)
export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const

export interface PlateSplit {
  barKg: number
  perSideKg: number
  plates: number[]
}

/** Hundredat e kilogramit, që 21,25 − 20 të mos japë 1,2499999. */
const cents = (value: number) => Math.round(value * 100)

/**
 * Disqet e një ane: më pak disqe, dhe mes kombinimeve të barabarta më të mëdhenjtë së pari. Null nën shufrën ose kur
 * disqet që ka palestra (`plates`, nga më i madhi) nuk e bëjnë peshën.
 */
export function platesPerSide(totalKg: number, barKg: number = BAR_KG, plates: readonly number[] = PLATES_KG): PlateSplit | null {
  if (!Number.isFinite(totalKg) || totalKg < barKg || totalKg > 2000) return null
  const perSide = cents(totalKg - barKg) / 2
  if (!Number.isInteger(perSide)) return null
  const sizes = plates.map(cents)
  // Sa disqe duhen për çdo shumë deri te ajo e anës; Infinity kur nuk bëhet.
  const fewest = [0]
  for (let sum = 1; sum <= perSide; sum++) fewest[sum] = Math.min(Infinity, ...sizes.map((size) => (size <= sum ? fewest[sum - size] + 1 : Infinity)))
  if (fewest[perSide] === Infinity) return null
  const used: number[] = []
  for (let left = perSide; left > 0; ) {
    const index = sizes.findIndex((size) => size <= left && fewest[left - size] === fewest[left] - 1)
    used.push(plates[index])
    left -= sizes[index]
  }
  return { barKg, perSideKg: perSide / 100, plates: used }
}

/** Pesha më e madhe jo mbi `totalKg` që del me shufrën dhe disqet (V227d); null nën shufrën. */
export function loadableBelow(totalKg: number, barKg: number, plates: readonly number[]): number | null {
  if (totalKg < barKg) return null
  // Gjysma centi: një peshë e rrumbullakosur (lb → kg) nuk humbet një hap.
  const limit = Math.floor((cents(totalKg - barKg) + 1) / 2)
  const sizes = plates.map(cents)
  const made = [true]
  let best = 0
  for (let sum = 1; sum <= limit; sum++) {
    made[sum] = sizes.some((size) => size <= sum && made[sum - size])
    if (made[sum]) best = sum
  }
  return (cents(barKg) + best * 2) / 100
}
