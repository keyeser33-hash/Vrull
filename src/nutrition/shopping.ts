import type { PortionUnit } from './jim'
import { swapListFor } from './pdf-swaps'
import type { DayType } from './targets'
import { VRULL_AISLES, VRULL_FOODS, type VrullAisle, vrullKey } from './vrull-plan'

// Lista e blerjeve (V107): gramët e Planit tim për 7 ditët që vijnë, të mbledhur sipas ushqimit, të ndarë sipas dyqanit
// dhe të rrumbullakosur për blerje. Pa UI dhe pa bazë; ekrani te `routes/shopping-list.tsx`, leximi te `data/shopping.ts`.

export type ShopAisle = VrullAisle | 'other'
/** Grupet e listës, me radhën e dyqanit; "të tjerat" në fund. */
export const SHOP_AISLES: readonly ShopAisle[] = [...VRULL_AISLES, 'other']

/** Një artikull i Planit tim (`MyPlanItem`), me ato që i duhen listës. */
export interface ShopItem {
  /** Çelësi i ushqimit: `vrull:egg`, `salmon`, `pdf:…`, `food:<id>`. */
  food: string
  name: string
  sourceId: string | null
  grams: number
  unit: PortionUnit
  unitGrams: number
}

export type ShoppingAmount =
  | { kind: 'count'; count: number; unit: 'egg' | 'piece' | 'can' }
  | { kind: 'loaf'; loaves: number; slices: number }
  | { kind: 'mass'; grams: number }

export interface ShoppingLine {
  food: string
  name: string
  sourceId: string | null
  aisle: ShopAisle
  amount: ShoppingAmount
  /** Sasia është para gatimit (oriz i thatë, mish i papjekur): ekrani e quan me emrin e dyqanit. */
  raw: boolean
}

/** Sa feta ka një bukë. */
export const SLICES_PER_LOAF = 20

// Ushqimet e Jimit që nuk janë të një grupi me kosh: hartë e vogël sipas dyqanit.
const JIM_AISLE: Record<string, ShopAisle> = {
  cantaloupe: 'produce',
  pineapple: 'produce',
  apple: 'produce',
  broccoli: 'produce',
  greens: 'produce',
  tuna: 'meat',
  salmon: 'meat',
  egg: 'dairy',
  egg_white: 'dairy',
  american_cheese: 'dairy',
  cottage_cheese: 'dairy',
  wheat_bread: 'bakery',
  oatmeal: 'pantry',
  olive_oil: 'pantry',
  light_mayo: 'pantry',
  peanut_butter: 'pantry',
  jam: 'pantry',
  dressing: 'pantry',
  clif_bar: 'pantry',
  gummies: 'pantry',
}
const SWAP_AISLE = { meat: 'meat', dairy: 'dairy', grain: 'pantry', vegetable: 'produce', fruit: 'produce', fastCarb: 'pantry' } as const

/** Pluhuri i proteinës dhe lugët matëse nuk blihen në këtë listë (suplementet kanë vendin e tyre). */
const isPowder = (item: ShopItem) => item.food === 'protein' || item.unit === 'scoop' || item.unit === 'scoopShake'

const BREAD = new Set(['wheat_bread', 'vrull:wholegrain_bread'])
const isBread = (item: ShopItem) => BREAD.has(item.food) || (item.food.startsWith('pdf:') && /bread/.test(item.food) && item.unit === 'slice')

export function aisleOf(food: string): ShopAisle {
  const vrull = vrullKey(food)
  if (vrull) return VRULL_FOODS[vrull].aisle
  if (Object.hasOwn(JIM_AISLE, food)) return JIM_AISLE[food]
  const list = swapListFor(food)
  return list && food.startsWith('pdf:') ? SWAP_AISLE[list] : 'other'
}

// Gabimi i pikës lundruese nuk e çon një sasi të plotë (200 g) te hapi tjetër.
const ceil = (value: number) => Math.ceil(value - 1e-6)

/** Gramët për blerje: 50 g deri 500 g, 100 g mbi to; asnjëherë 0. */
export function roundGrams(grams: number): number {
  const step = grams > 500 ? 100 : 50
  return Math.max(step, ceil(grams / step) * step)
}

function amountOf(item: ShopItem, grams: number): ShoppingAmount {
  const unitGrams = item.unitGrams > 0 ? item.unitGrams : 1
  if (item.unit === 'slice' && isBread(item)) {
    const slices = Math.max(1, ceil(grams / unitGrams))
    return { kind: 'loaf', loaves: Math.ceil(slices / SLICES_PER_LOAF), slices }
  }
  // Copat e vogla (karamelet) mbeten në gramë; vezët, frutat dhe kanoçet numërohen dhe rrumbullakosen lart.
  const countable = item.unit === 'egg' || item.unit === 'can' || (item.unit === 'piece' && unitGrams >= 5) || item.unit === 'large'
  if (countable) {
    const unit = item.unit === 'egg' ? 'egg' : item.unit === 'can' ? 'can' : 'piece'
    return { kind: 'count', count: Math.max(1, ceil(grams / unitGrams)), unit }
  }
  return { kind: 'mass', grams: roundGrams(grams) }
}

/**
 * Lista për radhën e ditëve (`week`, llojet e 7 ditëve që vijnë) nga artikujt e planit për çdo lloj dite. Grupet sipas
 * `SHOP_AISLES`, brenda grupit sipas emrit; ushqimet pa gramë dhe pluhuri nuk hyjnë.
 */
export function shoppingList(plans: Record<DayType, readonly ShopItem[]>, week: readonly DayType[]): ShoppingLine[] {
  const totals = new Map<string, { item: ShopItem; grams: number }>()
  for (const type of week) {
    for (const item of plans[type]) {
      if (isPowder(item) || !(item.grams > 0)) continue
      const entry = totals.get(item.food)
      if (entry) entry.grams += item.grams
      else totals.set(item.food, { item, grams: item.grams })
    }
  }
  const lines = [...totals.values()].map(({ item, grams }) => {
    // Plani e ka orizin, fasulet dhe mishin të gatuar; blihen të thata ose të papjekura.
    const vrull = vrullKey(item.food)
    const buy = vrull ? (VRULL_FOODS[vrull] as { buy?: number }).buy : undefined
    return { food: item.food, name: item.name, sourceId: item.sourceId, aisle: aisleOf(item.food), amount: amountOf(item, buy ? grams * buy : grams), raw: buy !== undefined }
  })
  return lines.sort((a, b) => SHOP_AISLES.indexOf(a.aisle) - SHOP_AISLES.indexOf(b.aisle) || a.name.localeCompare(b.name, 'sq'))
}

/** Teksti për "Ndaj listën": titulli, pastaj çdo grup me rreshtat e tij (pa shenjat "E mora"). */
export function shoppingText(lines: readonly ShoppingLine[], words: { title: string; aisle: (aisle: ShopAisle) => string; line: (line: ShoppingLine) => string }): string {
  const groups = SHOP_AISLES.map((aisle) => ({ aisle, lines: lines.filter((line) => line.aisle === aisle) })).filter((group) => group.lines.length > 0)
  return [words.title, ...groups.map((group) => [words.aisle(group.aisle), ...group.lines.map((line) => `- ${words.line(line)}`)].join('\n'))].join('\n\n')
}
