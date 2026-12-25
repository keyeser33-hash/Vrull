import { JIM_MEALS, type PortionUnit } from './jim'
import { VRULL_FOODS, type VrullFoodKey, vrullKey } from './vrull-plan'

// Porcioni i një ushqimi të planit (V204): njësia që tregon plani ("2 vezë", "1 fetë", "1 lugë gjelle"), që ushqimi ta
// mbajë edhe te kërkimi, ditari dhe kutia. Vjen nga `source_id` (`jim:`, `vrull:`); ushqimet që plani i mat me gramë nuk
// kanë porcion, përveç domates dhe patates që numërohen (gramët si `commonPortion` i Listës). PDF-ja i jep të gjitha me
// gramë. Pa UI dhe pa bazë; teksti vjen nga katalogu (`food.serving.*`).

export type ServingName = Exclude<PortionUnit, 'gram' | 'large' | 'scoopShake'> | 'apple' | 'banana' | 'tomato' | 'potato'

export interface PlanServing {
  name: ServingName
  grams: number
}

/** Nën këtë peshë njësia është thërrime (një karamele 2,3 g) dhe nuk bëhet porcion. */
const CRUMB_G = 5

/** Ushqimet që plani i mat me gramë, por njeriu i numëron (V204): kutia pyeste "Sa domate hëngre?". */
const COUNTED: Partial<Record<VrullFoodKey, PlanServing>> = {
  tomato: { name: 'tomato', grams: 123 },
  potato: { name: 'potato', grams: 173 },
}

function named(food: string, unit: PortionUnit, grams: number): PlanServing | null {
  if (unit === 'gram' || grams < CRUMB_G) return null
  if (food === 'apple') return { name: 'apple', grams }
  if (food === 'banana') return { name: 'banana', grams }
  if (unit === 'large') return null
  return { name: unit === 'scoopShake' ? 'scoop' : unit, grams }
}

export function planServing(sourceId: string | null | undefined): PlanServing | null {
  if (!sourceId) return null
  const vrull = vrullKey(sourceId)
  if (vrull) {
    const food = VRULL_FOODS[vrull]
    return COUNTED[vrull] ?? named(vrull, food.unit, food.unitGrams)
  }
  if (!sourceId.startsWith('jim:')) return null
  const key = sourceId.slice('jim:'.length)
  const item = Object.values(JIM_MEALS).flat().find((entry) => entry.food === key)
  return item ? named(key, item.portion.unit, item.grams / item.portion.count) : null
}
