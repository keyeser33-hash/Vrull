import type { CatalogFood } from '@/catalog/types'

/** Një rresht i Listës për provat: vetëm fushat që i duhen prova i jep vetë. */
export const catalogFood = (food: Pick<CatalogFood, 'id' | 'nameEn' | 'group'>): CatalogFood => ({
  nameSq: null,
  nameSqChecked: false,
  source: 'usda_sr_legacy',
  license: 'CC0',
  kcal: 200,
  proteinG: 20,
  carbsG: 0,
  fatG: 12,
  fiberG: null,
  portions: [],
  alsoIn: [],
  commonRank: null,
  dish: null,
  ...food,
})
