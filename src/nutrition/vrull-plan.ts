import type { PortionUnit } from './jim'
import type { MealKey } from './meals'
import { capMeals, errorOf, itemMaxCount, macrosOf, type PlanItem, type PlanMeal, planTotals, refine, roundToPortion, stepFor } from './my-plan'
import type { Macros } from './targets'

// Plani i Vrullit (V106): pikënisja e Planit tim për ata që zgjodhën objektivat e tyre ("Të miat"), me ushqime
// të zakonshme këtu (vezë, bukë integrale, djathë i bardhë, kos, pulë, oriz, fasule, viç, patate, fruta). Vlerat për
// 100 g janë ato të Listës së Vrullit (ID e rreshtit te `catalogId`), që regjistrimi dhe kërkimi të japin të njëjtat
// numra. Plani shkallëzohet te objektivat e ditës me `scaleVrullPlan` (tri grupe: proteina, karbohidratet, yndyra;
// perimet, molla dhe mjalti mbeten), ndaj një plan i vetëm mbulon 1 600–3 200 kcal.
// Pa UI dhe pa bazë.

export interface VrullFood extends Macros {
  /** ID e rreshtit te Lista e Vrullit (`usda-fdc-171287`). */
  catalogId: string
  /** Emri shqip, si ruhet te `foods` (burimi `template`, `vrull:<çelësi>`); ekrani e përkthen (`foodName`). */
  name: string
  /** Emri anglisht i Listës, për ikonën e ushqimit (`foodIconFromNames`). */
  nameEn: string
  unit: PortionUnit
  /** Gramët e një njësie (1 vezë 50 g, 1 fetë 32 g); 1 për gramët. */
  unitGrams: number
  /** Grupi i listës së blerjeve (V107). */
  aisle: VrullAisle
  /**
   * Gramët për blerje për çdo gram në plan, kur plani e ka ushqimin të gatuar: orizi dhe fasulet të thata (zihen
   * rreth 2,8 dhe 2,4 herë), mishi dhe patatet të papjekura (humbin rreth 25% dhe 10% të peshës).
   */
  buy?: number
  /**
   * Grupi i shkallëzimit: proteina, karbohidratet ose yndyra ndjekin objektivat; `sweet` (mjalti, molla) ndjek
   * karbohidratet vetëm poshtë, kurrë mbi planin; `fixed` (perimet) mbetet si në plan.
   */
  role: VrullRole
}

export type VrullRole = 'protein' | 'carbs' | 'sweet' | 'fat' | 'fixed'

/** Ushqimet e Vrullit që blihen të papërpunuara (`buy`): lista i jep me emrin e dyqanit. */
export const VRULL_RAW = ['rice', 'beans', 'chicken_breast', 'beef', 'potato'] as const
export type VrullRawKey = (typeof VRULL_RAW)[number]
export const isVrullRaw = (key: string | null): key is VrullRawKey => key !== null && (VRULL_RAW as readonly string[]).includes(key)

/** Grupet e listës së blerjeve, me radhën e dyqanit. */
export type VrullAisle = 'produce' | 'meat' | 'dairy' | 'bakery' | 'pantry'
export const VRULL_AISLES: readonly VrullAisle[] = ['produce', 'meat', 'dairy', 'bakery', 'pantry']

export const VRULL_FOODS = {
  egg: { catalogId: 'usda-fdc-171287', name: 'Vezë', nameEn: 'Egg, whole, raw, fresh', kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, unit: 'egg', unitGrams: 50, aisle: 'dairy', role: 'protein' },
  wholegrain_bread: { catalogId: 'usda-fdc-335240', name: 'Bukë integrale', nameEn: 'Bread, whole-wheat, commercially prepared', kcal: 254, proteinG: 12.3, carbsG: 37.1, fatG: 3.6, unit: 'slice', unitGrams: 32, aisle: 'bakery', role: 'carbs' },
  white_cheese: { catalogId: 'usda-fdc-173420', name: 'Djathë i bardhë (feta)', nameEn: 'Cheese, feta', kcal: 265, proteinG: 14.2, carbsG: 3.9, fatG: 21.5, unit: 'gram', unitGrams: 1, aisle: 'dairy', role: 'protein' },
  tomato: { catalogId: 'usda-fdc-170457', name: 'Domate', nameEn: 'Tomatoes, red, ripe, raw, year round average', kcal: 18, proteinG: 0.9, carbsG: 2.7, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce', role: 'fixed' },
  cucumber: { catalogId: 'usda-fdc-2346406', name: 'Kastravec', nameEn: 'Cucumber, with peel, raw', kcal: 13.9, proteinG: 0.6, carbsG: 3, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce', role: 'fixed' },
  greek_yogurt: { catalogId: 'usda-fdc-330137', name: 'Kos grek pa yndyrë', nameEn: 'Yogurt, Greek, plain, nonfat', kcal: 61, proteinG: 10.3, carbsG: 3.6, fatG: 0.4, unit: 'gram', unitGrams: 1, aisle: 'dairy', role: 'protein' },
  oats: { catalogId: 'usda-fdc-173904', name: 'Tërshërë flokë, e thatë', nameEn: 'Cereals, oats, regular and quick, not fortified, dry', kcal: 379, proteinG: 13.2, carbsG: 57.6, fatG: 6.5, unit: 'gram', unitGrams: 1, aisle: 'pantry', role: 'carbs' },
  honey: { catalogId: 'usda-fdc-169640', name: 'Mjaltë', nameEn: 'Honey', kcal: 304, proteinG: 0.3, carbsG: 82.2, fatG: 0, unit: 'tbsp', unitGrams: 21, aisle: 'pantry', role: 'sweet' },
  apple: { catalogId: 'usda-fdc-171688', name: 'Mollë', nameEn: 'Apples, raw, with skin (Includes foods for USDA\'s Food Distribution Program)', kcal: 52, proteinG: 0.3, carbsG: 11.4, fatG: 0.2, unit: 'piece', unitGrams: 180, aisle: 'produce', role: 'sweet' },
  almonds: { catalogId: 'usda-fdc-2346393', name: 'Bajame', nameEn: 'Nuts, almonds, whole, raw', kcal: 583.6, proteinG: 21.5, carbsG: 9.3, fatG: 51.1, unit: 'gram', unitGrams: 1, aisle: 'pantry', role: 'fat' },
  chicken_breast: { catalogId: 'usda-fdc-171477', name: 'Gjoks pule pa lëkurë, i pjekur', nameEn: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, unit: 'gram', unitGrams: 1, aisle: 'meat', role: 'protein', buy: 1.33 },
  rice: { catalogId: 'usda-fdc-168878', name: 'Oriz i bardhë, i zier', nameEn: 'Rice, white, long-grain, regular, enriched, cooked', kcal: 130, proteinG: 2.7, carbsG: 27.8, fatG: 0.3, unit: 'gram', unitGrams: 1, aisle: 'pantry', role: 'carbs', buy: 0.36 },
  salad: { catalogId: 'usda-fdc-169249', name: 'Sallatë jeshile', nameEn: 'Lettuce, green leaf, raw', kcal: 15, proteinG: 1.4, carbsG: 1.6, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce', role: 'fixed' },
  olive_oil: { catalogId: 'usda-fdc-171413', name: 'Vaj ulliri', nameEn: 'Oil, olive, salad or cooking', kcal: 884, proteinG: 0, carbsG: 0, fatG: 100, unit: 'tbsp', unitGrams: 13.5, aisle: 'pantry', role: 'fat' },
  beans: { catalogId: 'usda-fdc-175203', name: 'Fasule të bardha, të ziera', nameEn: 'Beans, white, mature seeds, cooked, boiled, without salt', kcal: 139, proteinG: 9.7, carbsG: 18.8, fatG: 0.4, unit: 'gram', unitGrams: 1, aisle: 'pantry', role: 'carbs', buy: 0.42 },
  beef: { catalogId: 'usda-fdc-173822', name: 'Mish viçi, i pjekur', nameEn: 'Veal, leg (top round), separable lean only, cooked, roasted', kcal: 150, proteinG: 28.1, carbsG: 0, fatG: 3.4, unit: 'gram', unitGrams: 1, aisle: 'meat', role: 'protein', buy: 1.35 },
  potato: { catalogId: 'usda-fdc-170093', name: 'Patate e pjekur me lëkurë', nameEn: 'Potatoes, baked, flesh and skin, without salt', kcal: 93, proteinG: 2.5, carbsG: 19, fatG: 0.1, unit: 'gram', unitGrams: 1, aisle: 'produce', role: 'carbs', buy: 1.1 },
  cottage_cheese: { catalogId: 'usda-fdc-328841', name: 'Gjizë me pak yndyrë', nameEn: 'Cheese, cottage, lowfat, 2% milkfat', kcal: 84, proteinG: 11, carbsG: 4.3, fatG: 2.3, unit: 'gram', unitGrams: 1, aisle: 'dairy', role: 'protein' },
  banana: { catalogId: 'usda-fdc-173944', name: 'Banane', nameEn: 'Bananas, raw', kcal: 89, proteinG: 1.1, carbsG: 20.2, fatG: 0.3, unit: 'piece', unitGrams: 118, aisle: 'produce', role: 'carbs' },
} satisfies Record<string, VrullFood>

export type VrullFoodKey = keyof typeof VRULL_FOODS

/** Prefiksi i artikujve të Planit të Vrullit te Plani im dhe te `foods.source_id` (`vrull:egg`). */
export const VRULL_PREFIX = 'vrull:'

export const isVrullKey = (food: string): food is VrullFoodKey => Object.hasOwn(VRULL_FOODS, food)

/** Çelësi i Planit të Vrullit nga `vrull:<çelësi>`, ose null. */
export function vrullKey(sourceId: string | null | undefined): VrullFoodKey | null {
  if (!sourceId?.startsWith(VRULL_PREFIX)) return null
  const key = sourceId.slice(VRULL_PREFIX.length)
  return isVrullKey(key) ? key : null
}

interface VrullItem {
  food: VrullFoodKey
  /** Sasia në njësinë e ushqimit: 2 vezë, 2 feta, 150 g. */
  count: number
}

const item = (food: VrullFoodKey, count: number): VrullItem => ({ food, count })

/**
 * Vaktet e planit bazë, rreth 2 400 kcal dhe 150 g proteinë në ditën e pushimit me 5 vakte. Vaktet që përdoruesi
 * nuk i ka (3 ose 4 vakte, V68) mbeten jashtë dhe shkallëzimi i ndan kaloritë te të tjerat.
 */
export const VRULL_MEALS: Partial<Record<MealKey, VrullItem[]>> = {
  breakfast_1: [item('egg', 2), item('wholegrain_bread', 2), item('white_cheese', 40), item('tomato', 120), item('cucumber', 100)],
  breakfast_2: [item('greek_yogurt', 150), item('oats', 40)],
  snack_am: [item('apple', 1), item('almonds', 20)],
  lunch: [item('chicken_breast', 150), item('rice', 200), item('salad', 80), item('olive_oil', 1)],
  snack_pm: [item('greek_yogurt', 150), item('oats', 30), item('honey', 1)],
  dinner: [item('beef', 150), item('potato', 250), item('beans', 100), item('salad', 80), item('olive_oil', 0.5)],
  bedtime: [item('cottage_cheese', 200)],
  pre_workout: [item('banana', 1), item('wholegrain_bread', 1), item('honey', 0.5)],
  post_workout: [item('greek_yogurt', 200), item('oats', 50), item('banana', 1)],
}

/** Plani i Vrullit për vaktet e dhëna, në gramët e planit bazë (para shkallëzimit). */
export function vrullPlan(meals: readonly MealKey[]): PlanMeal[] {
  return meals.map((meal) => ({
    meal,
    items: (VRULL_MEALS[meal] ?? []).map(({ food, count }) => {
      const def: VrullFood = VRULL_FOODS[food]
      const { kcal, proteinG, carbsG, fatG } = def
      return {
        food: `${VRULL_PREFIX}${food}`,
        unit: def.unit,
        per100: { kcal, proteinG, carbsG, fatG },
        grams: Math.round(count * def.unitGrams * 100) / 100,
        count,
        ...stepFor(def.unit, def.unitGrams),
        // Frutat lëvizin me gjysma (½ banane), që planet e vogla të mos mbeten me një frut të plotë në çdo vakt.
        ...(def.unit === 'piece' ? { step: 0.5 } : {}),
      }
    }),
  }))
}

/**
 * Kufijtë e një artikulli kundrejt planit bazë: mishi, vezët dhe kosi 0,4–2,5×, karbohidratet 0,3–2,5×, mjalti
 * dhe molla deri te sasia e planit, yndyra 0,3–2,5×. `BALANCE` i mban proteinat dhe karbohidratet afër njëra-tjetrës.
 */
const BALANCE = 0.5

const LIMITS: Record<Exclude<VrullRole, 'fixed'>, { min: number; max: number }> = {
  protein: { min: 0.4, max: 2.5 },
  carbs: { min: 0.3, max: 2.5 },
  sweet: { min: 0.3, max: 1 },
  fat: { min: 0.3, max: 2.5 },
}

/** Grupi i një artikulli të planit; një ushqim jashtë Vrullit mbetet si është. */
export const vrullRole = (item: Pick<PlanItem, 'food'>): VrullRole => {
  const key = vrullKey(item.food)
  return key ? VRULL_FOODS[key].role : 'fixed'
}

/**
 * Shkallëzon Planin e Vrullit te objektivat e ditës (V106): tre faktorë, një për ushqimet me proteinë, një për
 * karbohidratet dhe një për yndyrën, brenda kufijve të `LIMITS`; perimet, molla dhe mjalti nuk lëvizin. Kështu mishi
 * dhe orizi lëvizin bashkë sa lejojnë objektivat, dhe mjalti nuk rritet për të mbushur kaloritë. Pastaj rrumbullakimi dhe hapat e vegjël
 * (`refine`) vetëm te tri grupet.
 */
export function scaleVrullPlan(meals: readonly PlanMeal[], target: Macros): { meals: PlanMeal[]; totals: Macros } {
  const zero = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  const sums: Record<VrullRole, Macros> = { protein: { ...zero }, carbs: { ...zero }, sweet: { ...zero }, fat: { ...zero }, fixed: { ...zero } }
  for (const item of meals.flatMap((meal) => meal.items)) {
    const macros = macrosOf(item)
    const sum = sums[vrullRole(item)]
    sum.kcal += macros.kcal
    sum.proteinG += macros.proteinG
    sum.carbsG += macros.carbsG
    sum.fatG += macros.fatG
  }
  // Faktorët me gabimin më të vogël (`errorOf`: proteina, kaloritë, pastaj yndyra dhe karbohidratet) brenda kufijve,
  // me hapa 0,05: totali është linear te faktorët, ndaj kërkimi është i lirë.
  const { protein, carbs, sweet, fat, fixed } = sums
  const at = (p: number, c: number, f: number): Macros => {
    const s = Math.min(c, LIMITS.sweet.max)
    const part = (key: keyof Macros) => fixed[key] + protein[key] * p + carbs[key] * c + sweet[key] * s + fat[key] * f
    return { kcal: part('kcal'), proteinG: part('proteinG'), carbsG: part('carbsG'), fatG: part('fatG') }
  }
  const range = ({ min, max }: { min: number; max: number }) => Array.from({ length: Math.round((max - min) / 0.05) + 1 }, (_, index) => Math.round((min + index * 0.05) * 100) / 100)
  let best = { p: 1, c: 1, f: 1, error: Infinity }
  for (const p of protein.kcal > 0 ? range(LIMITS.protein) : [1])
    for (const c of carbs.kcal > 0 ? range(LIMITS.carbs) : [1])
      for (const f of fat.kcal > 0 ? range(LIMITS.fat) : [1]) {
        // Një peshë e vogël për grupet në të njëjtin shkallëzim, që plani të mbetet i ekuilibruar (jo mish i pakët
        // me oriz të shumtë) kur objektivat lejojnë.
        const error = errorOf(at(p, c, f), target) + BALANCE * Math.log(p / c) ** 2
        if (error < best.error) best = { p, c, f, error }
      }
  const { p, c, f } = best
  const factor: Record<VrullRole, number> = { protein: p, carbs: c, sweet: Math.min(c, LIMITS.sweet.max), fat: f, fixed: 1 }
  const scaled = capMeals(meals.map((meal) => ({
    meal: meal.meal,
    items: meal.items.map((item) => {
      const by = factor[vrullRole(item)]
      return Math.abs(by - 1) < 1e-9 ? { ...item } : { ...item, ...roundToPortion(item.grams * by, item) }
    }),
  })))
  // Hapat e vegjël mbeten brenda kufijve të artikullit kundrejt planit bazë, dhe brenda ±30% të porcionit të
  // shkallëzuar (ose një hapi), që sasitë të mbeten të shpërndara si në plan (jo një fetë bukë dhe dy banane).
  const counts = (list: readonly PlanMeal[]) => new Map(list.flatMap((meal) => meal.items.map((item): [string, number] => [`${meal.meal}|${item.food}`, item.count])))
  const base = counts(meals)
  const first = counts(scaled)
  refine(scaled, target, (item, count, meal) => {
    const role = vrullRole(item)
    const key = `${meal}|${item.food}`
    const from = base.get(key)
    const start = first.get(key)
    if (role === 'fixed' || from === undefined || start === undefined || count > itemMaxCount(item) + 1e-9) return false
    const near = Math.abs(count - start) <= Math.max(item.step, start * 0.3) + 1e-9
    return near && count >= from * LIMITS[role].min - 1e-9 && count <= from * LIMITS[role].max + 1e-9
  })
  return { meals: scaled, totals: planTotals(scaled) }
}
