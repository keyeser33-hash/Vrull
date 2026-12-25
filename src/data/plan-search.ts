import { catalogSavedName, type CatalogLanguage, sourceLabelOfId } from '@/catalog/names'
import { commonPortion, searchCatalog, type CatalogIndex } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { matchingGrams } from '@/nutrition/my-plan'
import { foldedName, saveCatalogFood } from './foods'
import { type MyPlanItem, userFoodItem } from './my-plan'
import type { LocalStore } from './store'

// "Shto ushqim" dhe "Ndërro" te Plani im (V204): me një kërkim të shkruar edhe Lista e Vrullit, pa rrjet. Ushqimi i
// zgjedhur ruhet te ushqimet e përdoruesit dhe hyn te plani si `food:<id>`. Një emër del një herë në gjithë fletën.

const CATALOG = 'catalog:'
const CATALOG_LIMIT = 10

/** Rreshtat e Listës si artikuj plani: porcioni që mban proteinën ose kaloritë e `item`, përndryshe ai i zakonshëm. */
export function catalogPlanOptions(index: CatalogIndex | null, item: MyPlanItem | null, query: string, language: CatalogLanguage): MyPlanItem[] {
  if (!index || !query.trim()) return []
  return searchCatalog(index, query, { limit: CATALOG_LIMIT })
    .filter((food) => food.kcal > 0)
    .map((food) => planItemOf(food, item, language))
}

function planItemOf(food: CatalogFood, item: MyPlanItem | null, language: CatalogLanguage): MyPlanItem {
  const per100 = { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG }
  const grams = item ? matchingGrams(item, per100) : commonPortion(food, language).grams
  return { ...userFoodItem({ id: food.id, name: catalogSavedName(language, food), sourceId: food.id, per100 }, grams), food: `${CATALOG}${food.id}` }
}

export const isCatalogOption = (option: MyPlanItem) => option.food.startsWith(CATALOG)

/** Zgjedhja nga fleta: rreshti i Listës ruhet tani si ushqim i përdoruesit (`food:<id>`), të tjerat mbeten siç janë. */
export async function pickPlanOption(store: LocalStore, option: MyPlanItem, index: CatalogIndex | null, language: CatalogLanguage): Promise<MyPlanItem> {
  if (!isCatalogOption(option)) return option
  const food = index?.foods.find((entry) => `${CATALOG}${entry.id}` === option.food)
  if (!food) return option
  return { ...option, food: `food:${await saveCatalogFood(store, food, language)}` }
}

/** Ushqim i përdoruesit që nuk është kopje e Listës: ka vlerat e veta dhe nuk fshihet nga një emër i njëjtë. */
export const isOwnValues = (option: MyPlanItem) => option.food.startsWith('food:') && sourceLabelOfId(option.sourceId ?? '') === null

/** Seksionet me radhën e tyre, secili emër (pa theksa, shkronja të mëdha dhe kllapa) vetëm herën e parë; të tuat mbeten. */
export function uniqueByName(sections: readonly (readonly MyPlanItem[])[], shown: (option: MyPlanItem) => string, taken: readonly string[] = []): MyPlanItem[][] {
  const seen = new Set(taken.map(foldedName))
  return sections.map((options) =>
    options.filter((option) => {
      const name = foldedName(shown(option))
      const repeated = seen.has(name)
      seen.add(name)
      return !repeated || isOwnValues(option)
    }),
  )
}
