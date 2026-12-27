import { JIM_MEALS, type PortionUnit } from './jim'
import { swapListFor } from './pdf-swaps'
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
  /** Rreshti i Listës së Vrullit për një ushqim të shtuar prej saj (V252): grupi dhe emri anglisht. */
  listed?: { group: string; nameEn: string }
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
  /** Sasia është e gatuar (ushqim i Listës ose gatim): ekrani e thotë (V252). */
  cooked: boolean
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

// Grupet e Listës vijnë nga disa burime (USDA, CIQUAL, CoFID, Livsmedelsverket), ndaj njihen me fjalë. Pjatat dhe
// pijet mbeten te "të tjerat"; radha ka rëndësi ("Vegetable fat or oil" nuk është perime).
const GROUP_AISLE: readonly [RegExp, ShopAisle][] = [
  [/dish|meal|entree|sandwich|burger|pizza|soup|baby|formula|restaurant|fast food|drink|beverage|juice|water|coffee|tea\b|beer|wine|liquor|smoothie|macaroni/i, 'other'],
  [/fats? (and|or) oil|fats and oils|salad dressing|vegetable fat|margarine|mayonnaise/i, 'pantry'],
  [/dairy|milk|cheese|yogurt|cream|butter|\beggs?\b(?!.*fish)/i, 'dairy'],
  [/baked|bread|rolls|bagel|tortilla|biscuit|pastr|bakery/i, 'bakery'],
  [/beef|pork|poultry|lamb|veal|\bgame\b|fish|seafood|sausage|meat|chicken|turkey|cold cuts|bacon|offal|frankfurter|shellfish/i, 'meat'],
  [/cereal|grain|pasta|\brice\b|oat|legume(?!.*vegetable)|pulse|beans, peas|nut|seed|sugar|honey|syrup|\bjam|spice|herb|condiment|sauce|cracker|snack|sweet|confectionery/i, 'pantry'],
  [/vegetable|fruit|potato|apple|banana|melon|berr|broccoli|lettuce|spinach|carrot|tomato|cabbage|onion|corn\b|string beans|mango|peach|pear|mushroom/i, 'produce'],
]

// Grupet ku fjalët gabojnë: emri i plotë i grupit → rafti, me përjashtime sipas emrit anglisht të ushqimit.
const NUTS = /\b(almond|walnut|hazelnut|cashew|pistachio|pecan|peanut|macadamia|pine nut|brazil nut|seed)s?\b/i
const GROUP_EXACT: Readonly<Record<string, ShopAisle | ((nameEn: string) => ShopAisle)>> = {
  'Fruits and Fruit Juices': (name) => (/\b(juice|nectar|drink)\b/i.test(name) ? 'other' : 'produce'),
  'fruits, vegetables, legumes and nuts': (name) => (NUTS.test(name) ? 'pantry' : 'produce'),
  'meat, egg and fish': (name) => (/^eggs?\b/i.test(name) ? 'dairy' : 'meat'),
  'White potatoes, baked or boiled': 'produce',
  'Vegetables on a sandwich': 'produce',
  Oatmeal: 'pantry',
  Popcorn: 'pantry',
  'Potato chips': 'pantry',
  'Tortilla, corn, other chips': 'pantry',
  'Egg rolls, dumplings, sushi': 'other',
  'Fried rice and lo/chow mein': 'other',
  'Stir-fry and soy-based sauce mixtures': 'other',
}

function aisleOfListed({ group, nameEn }: { group: string; nameEn: string }): ShopAisle {
  const exact = Object.hasOwn(GROUP_EXACT, group) ? GROUP_EXACT[group] : undefined
  if (exact) return typeof exact === 'function' ? exact(nameEn) : exact
  return GROUP_AISLE.find(([pattern]) => pattern.test(group))?.[1] ?? 'other'
}

const COOKED = /\b(cooked|roasted|baked|boiled|grilled|broiled|fried|steamed|stewed|braised|saut(e|é)ed|poached|microwaved|simmered)\b/i
// Ushqimet e PDF-së që plani i mat të gatuara (`PDF_FOODS`).
const PDF_COOKED = new Set(['pdf:brown_rice', 'pdf:wheat_pasta', 'pdf:quinoa', 'pdf:sweet_potato'])

/** A është e gatuar pesha e planit: gatimet, dhe ushqimet e Listës që blihen të papërpunuara (jo buka e pjekur). */
function isCooked(item: ShopItem, aisle: ShopAisle): boolean {
  if (item.sourceId?.startsWith('dish:') || PDF_COOKED.has(item.food)) return true
  return aisle !== 'bakery' && aisle !== 'dairy' && !!item.listed && COOKED.test(item.listed.nameEn) && !/\bdry roasted\b/i.test(item.listed.nameEn)
}

/**
 * Një vakt i ruajtur te plani i bën ushqimet e planit `food:<id>`; lista i njeh nga burimi, që orizi të mbetet oriz i
 * thatë te rafti i vet dhe të mblidhet me të njëjtin ushqim të vakteve të tjera.
 */
function planKey(item: ShopItem): string {
  const source = item.food.startsWith('food:') ? (item.sourceId ?? '') : ''
  if (source.startsWith('jim:')) return source.slice('jim:'.length)
  return vrullKey(source) || source.startsWith('pdf:') ? source : item.food
}

// Gatimet (V240) nuk blihen (V258a): blihen përbërësit e tyre.

/** Gatimi i një ushqimi të planit: pesha e tenxheres (e gatuar, ose shuma) dhe përbërësit me gramët brenda saj. */
export interface ShopDish {
  totalG: number
  parts: readonly ShopItem[]
}

/** Njësia me të cilën plani e numëron një ushqim, që "300 g" veza të blihen si vezë. */
function planUnit(key: string): Pick<ShopItem, 'unit' | 'unitGrams'> | null {
  const vrull = vrullKey(key)
  if (vrull) return { unit: VRULL_FOODS[vrull].unit, unitGrams: VRULL_FOODS[vrull].unitGrams }
  const jim = Object.values(JIM_MEALS).flat().find((entry) => entry.food === key)
  return jim ? { unit: jim.portion.unit, unitGrams: jim.grams / jim.portion.count } : null
}

/**
 * Një përbërës si rresht i planit. Orizi (ose mishi) i marrë nga Lista për tenxheren është i njëjti ushqim me atë të
 * Planit të Vrullit, ndaj mblidhet me të. Çelësi i një rreshti që s'është në gatim nuk ndryshon kurrë.
 */
function ingredient(part: ShopItem, share: number): ShopItem {
  const listed = Object.entries(VRULL_FOODS).find(([, food]) => food.catalogId === part.sourceId)
  const source = listed ? `vrull:${listed[0]}` : part.sourceId
  const item = { ...part, sourceId: source, grams: part.grams * share, listed: listed ? undefined : part.listed }
  return { ...item, ...planUnit(planKey(item)) }
}

/** Artikulli siç blihet: vetë, ose përbërësit e gatimit sipas pjesës së tenxheres që ha plani. */
function bought(item: ShopItem, dishes: ReadonlyMap<string, ShopDish>, inside: ReadonlySet<string> = new Set()): ShopItem[] {
  const dish = dishes.get(item.food)
  if (!dish || !(dish.totalG > 0)) return [item]
  // Një gatim brenda vetvetes (dy telefona, ndryshime të kryqëzuara) numërohet një herë.
  if (inside.has(item.food)) return []
  const share = item.grams / dish.totalG
  const seen = new Set([...inside, item.food])
  return dish.parts.flatMap((part) => (dishes.has(part.food) ? bought({ ...part, grams: part.grams * share }, dishes, seen) : [ingredient(part, share)]))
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
 * Lista për radhën e ditëve (`week`, çelësat e planit të 7 ditëve që vijnë) nga artikujt e secilit plan. Grupet sipas
 * `SHOP_AISLES`, brenda grupit sipas emrit; ushqimet pa gramë dhe pluhuri nuk hyjnë.
 */
export function shoppingList(plans: Readonly<Record<string, readonly ShopItem[]>>, week: readonly string[], dishes: ReadonlyMap<string, ShopDish> = new Map()): ShoppingLine[] {
  const totals = new Map<string, { item: ShopItem; grams: number }>()
  for (const type of week) {
    for (const planned of plans[type].flatMap((entry) => bought(entry, dishes))) {
      const item = { ...planned, food: planKey(planned) }
      if (isPowder(item) || !(item.grams > 0)) continue
      const entry = totals.get(item.food)
      if (!entry) totals.set(item.food, { item, grams: item.grams })
      else {
        entry.grams += item.grams
        // Njësia që numërohet fiton mbi gramët: "6 vezë", jo "300 g".
        if (entry.item.unit === 'gram') entry.item = item
      }
    }
  }
  const lines = [...totals.values()].map(({ item, grams }) => {
    // Plani e ka orizin, fasulet dhe mishin të gatuar; blihen të thata ose të papjekura.
    const vrull = vrullKey(item.food)
    const buy = vrull ? (VRULL_FOODS[vrull] as { buy?: number }).buy : undefined
    const aisle = item.listed ? aisleOfListed(item.listed) : aisleOf(item.food)
    return { food: item.food, name: item.name, sourceId: item.sourceId, aisle, amount: amountOf(item, buy ? grams * buy : grams), raw: buy !== undefined, cooked: isCooked(item, aisle) }
  })
  return lines.sort((a, b) => SHOP_AISLES.indexOf(a.aisle) - SHOP_AISLES.indexOf(b.aisle) || a.name.localeCompare(b.name, 'sq'))
}

/** Teksti për "Ndaj listën": titulli, pastaj çdo grup me rreshtat e tij (pa shenjat "E mora"). */
export function shoppingText(lines: readonly ShoppingLine[], words: { title: string; aisle: (aisle: ShopAisle) => string; line: (line: ShoppingLine) => string }): string {
  const groups = SHOP_AISLES.map((aisle) => ({ aisle, lines: lines.filter((line) => line.aisle === aisle) })).filter((group) => group.lines.length > 0)
  return [words.title, ...groups.map((group) => [words.aisle(group.aisle), ...group.lines.map((line) => `- ${words.line(line)}`)].join('\n'))].join('\n\n')
}
