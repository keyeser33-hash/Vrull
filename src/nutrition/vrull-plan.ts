import type { PortionUnit } from './jim'
import type { MealKey } from './meals'
import { type PlanMeal, stepFor } from './my-plan'
import type { Macros } from './targets'

// Plani i Vrullit (V106): pikënisja e Planit tim për ata që zgjodhën objektivat e tyre ("Të miat"), me ushqime
// të zakonshme këtu (vezë, bukë integrale, djathë i bardhë, kos, pulë, oriz, fasule, viç, patate, fruta). Vlerat për
// 100 g janë ato të Listës së Vrullit (ID e rreshtit te `catalogId`), që regjistrimi dhe kërkimi të japin të njëjtat
// numra. Plani shkallëzohet te objektivat e ditës me `scalePlan`, ndaj një plan i vetëm mbulon 1 600–3 200 kcal.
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
}

/** Grupet e listës së blerjeve, me radhën e dyqanit. */
export type VrullAisle = 'produce' | 'meat' | 'dairy' | 'bakery' | 'pantry'
export const VRULL_AISLES: readonly VrullAisle[] = ['produce', 'meat', 'dairy', 'bakery', 'pantry']

export const VRULL_FOODS = {
  egg: { catalogId: 'usda-fdc-171287', name: 'Vezë', nameEn: 'Egg, whole, raw, fresh', kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, unit: 'egg', unitGrams: 50, aisle: 'dairy' },
  wholegrain_bread: { catalogId: 'usda-fdc-335240', name: 'Bukë integrale', nameEn: 'Bread, whole-wheat, commercially prepared', kcal: 254, proteinG: 12.3, carbsG: 37.1, fatG: 3.6, unit: 'slice', unitGrams: 32, aisle: 'bakery' },
  white_cheese: { catalogId: 'usda-fdc-173420', name: 'Djathë i bardhë (feta)', nameEn: 'Cheese, feta', kcal: 265, proteinG: 14.2, carbsG: 3.9, fatG: 21.5, unit: 'gram', unitGrams: 1, aisle: 'dairy' },
  tomato: { catalogId: 'usda-fdc-170457', name: 'Domate', nameEn: 'Tomatoes, red, ripe, raw, year round average', kcal: 18, proteinG: 0.9, carbsG: 2.7, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce' },
  cucumber: { catalogId: 'usda-fdc-2346406', name: 'Kastravec', nameEn: 'Cucumber, with peel, raw', kcal: 13.9, proteinG: 0.6, carbsG: 3, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce' },
  greek_yogurt: { catalogId: 'usda-fdc-330137', name: 'Kos grek pa yndyrë', nameEn: 'Yogurt, Greek, plain, nonfat', kcal: 61, proteinG: 10.3, carbsG: 3.6, fatG: 0.4, unit: 'gram', unitGrams: 1, aisle: 'dairy' },
  oats: { catalogId: 'usda-fdc-173904', name: 'Tërshërë flokë, e thatë', nameEn: 'Cereals, oats, regular and quick, not fortified, dry', kcal: 379, proteinG: 13.2, carbsG: 57.6, fatG: 6.5, unit: 'gram', unitGrams: 1, aisle: 'pantry' },
  honey: { catalogId: 'usda-fdc-169640', name: 'Mjaltë', nameEn: 'Honey', kcal: 304, proteinG: 0.3, carbsG: 82.2, fatG: 0, unit: 'tbsp', unitGrams: 21, aisle: 'pantry' },
  apple: { catalogId: 'usda-fdc-171688', name: 'Mollë', nameEn: 'Apples, raw, with skin (Includes foods for USDA\'s Food Distribution Program)', kcal: 52, proteinG: 0.3, carbsG: 11.4, fatG: 0.2, unit: 'piece', unitGrams: 180, aisle: 'produce' },
  almonds: { catalogId: 'usda-fdc-2346393', name: 'Bajame', nameEn: 'Nuts, almonds, whole, raw', kcal: 583.6, proteinG: 21.5, carbsG: 9.3, fatG: 51.1, unit: 'gram', unitGrams: 1, aisle: 'pantry' },
  chicken_breast: { catalogId: 'usda-fdc-171477', name: 'Gjoks pule pa lëkurë, i pjekur', nameEn: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, unit: 'gram', unitGrams: 1, aisle: 'meat' },
  rice: { catalogId: 'usda-fdc-168878', name: 'Oriz i bardhë, i zier', nameEn: 'Rice, white, long-grain, regular, enriched, cooked', kcal: 130, proteinG: 2.7, carbsG: 27.8, fatG: 0.3, unit: 'gram', unitGrams: 1, aisle: 'pantry' },
  salad: { catalogId: 'usda-fdc-169249', name: 'Sallatë jeshile', nameEn: 'Lettuce, green leaf, raw', kcal: 15, proteinG: 1.4, carbsG: 1.6, fatG: 0.2, unit: 'gram', unitGrams: 1, aisle: 'produce' },
  olive_oil: { catalogId: 'usda-fdc-171413', name: 'Vaj ulliri', nameEn: 'Oil, olive, salad or cooking', kcal: 884, proteinG: 0, carbsG: 0, fatG: 100, unit: 'tbsp', unitGrams: 13.5, aisle: 'pantry' },
  beans: { catalogId: 'usda-fdc-175203', name: 'Fasule të bardha, të ziera', nameEn: 'Beans, white, mature seeds, cooked, boiled, without salt', kcal: 139, proteinG: 9.7, carbsG: 18.8, fatG: 0.4, unit: 'gram', unitGrams: 1, aisle: 'pantry' },
  beef: { catalogId: 'usda-fdc-173822', name: 'Mish viçi, i pjekur', nameEn: 'Veal, leg (top round), separable lean only, cooked, roasted', kcal: 150, proteinG: 28.1, carbsG: 0, fatG: 3.4, unit: 'gram', unitGrams: 1, aisle: 'meat' },
  potato: { catalogId: 'usda-fdc-170093', name: 'Patate e pjekur me lëkurë', nameEn: 'Potatoes, baked, flesh and skin, without salt', kcal: 93, proteinG: 2.5, carbsG: 19, fatG: 0.1, unit: 'gram', unitGrams: 1, aisle: 'produce' },
  cottage_cheese: { catalogId: 'usda-fdc-328841', name: 'Gjizë me pak yndyrë', nameEn: 'Cheese, cottage, lowfat, 2% milkfat', kcal: 84, proteinG: 11, carbsG: 4.3, fatG: 2.3, unit: 'gram', unitGrams: 1, aisle: 'dairy' },
  banana: { catalogId: 'usda-fdc-173944', name: 'Banane', nameEn: 'Bananas, raw', kcal: 89, proteinG: 1.1, carbsG: 20.2, fatG: 0.3, unit: 'piece', unitGrams: 118, aisle: 'produce' },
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
  snack_pm: [item('greek_yogurt', 200), item('oats', 30), item('honey', 1)],
  dinner: [item('beef', 150), item('potato', 250), item('beans', 100), item('salad', 80), item('olive_oil', 0.5)],
  bedtime: [item('cottage_cheese', 200)],
  pre_workout: [item('banana', 1), item('wholegrain_bread', 1), item('honey', 0.5)],
  post_workout: [item('greek_yogurt', 250), item('oats', 50), item('banana', 1)],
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
      }
    }),
  }))
}
