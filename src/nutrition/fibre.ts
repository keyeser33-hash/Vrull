import { type VrullFoodKey, vrullKey } from './vrull-plan'

// Fibra (V246), pa UI dhe pa bazë. Ditari s'ka kolonë fibre: vlera lexohet nga ushqimi kur shfaqet, për 100 g. Një
// shënim pa vlerë (ose pa gramë, si makrot e shpejta) numërohet dhe thuhet, që shuma të mos duket e plotë.

/** Fibra për 100 g e ushqimeve të Planit të Vrullit, nga Lista (rreshti i tyre te `foods` s'e mban). */
export const VRULL_FIBRE: Record<VrullFoodKey, number | null> = {
  egg: 0,
  wholegrain_bread: 6,
  white_cheese: 0,
  tomato: 1.2,
  cucumber: null,
  greek_yogurt: null,
  oats: 10.1,
  honey: 0.2,
  apple: 2.4,
  almonds: 10.8,
  chicken_breast: 0,
  rice: 0.4,
  salad: 1.3,
  olive_oil: 0,
  beans: 6.3,
  beef: 0,
  potato: 2.2,
  cottage_cheese: null,
  banana: 2.6,
}

/** Fibra për 100 g e një rreshti të `foods`; null kur s'dihet. */
export function fibrePer100(food: Readonly<Record<string, unknown>> | undefined): number | null {
  if (!food) return null
  if (typeof food.fiber_g === 'number' || (typeof food.fiber_g === 'string' && food.fiber_g !== '')) return Number(food.fiber_g)
  const key = food.source === 'template' ? vrullKey(String(food.source_id ?? '')) : null
  return key ? VRULL_FIBRE[key] : null
}

export const fibreFor = (per100: number | null, grams: number | null) => (per100 === null || grams === null ? null : (per100 * grams) / 100)

/**
 * Fibra për 100 g e një gatimi (V259e): vetëm kur të gjithë përbërësit e kanë, që shuma të mos duket e plotë kur s'është
 * (V246); përndryshe null. Një shifër pas presjes, si kolona.
 */
export function dishFibre(parts: readonly { per100: number | null; grams: number }[], totalG: number): number | null {
  if (parts.length === 0 || !(totalG > 0) || parts.some((part) => part.per100 === null)) return null
  const value = parts.reduce((sum, part) => sum + part.per100! * part.grams, 0) / totalG
  return Math.min(100, Math.round(value * 10) / 10)
}

export interface FibreLine {
  name: string | null
  sourceId: string | null
  grams: number | null
  per100: number | null
}

export interface DayFibre {
  /** Null kur asnjë shënim nuk e ka vlerën. */
  grams: number | null
  /** Shënimet pa vlerë. */
  missing: number
  /** Deri në tre emra të ndryshëm prej tyre. */
  names: { name: string; sourceId: string | null }[]
  /** Ka edhe emra të tjerë përveç atyre. */
  more: boolean
}

export function dayFibre(lines: readonly FibreLine[]): DayFibre {
  let grams: number | null = null
  let missing = 0
  const unknown = new Map<string, string | null>()
  for (const line of lines) {
    const value = fibreFor(line.per100, line.grams)
    if (value !== null) grams = (grams ?? 0) + value
    else {
      missing += 1
      if (line.name !== null && !unknown.has(line.name)) unknown.set(line.name, line.sourceId)
    }
  }
  const names = [...unknown].slice(0, 3).map(([name, sourceId]) => ({ name, sourceId }))
  return { grams, missing, names, more: unknown.size > names.length }
}
