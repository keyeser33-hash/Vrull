import type { CatalogLanguage } from '@/catalog/names'
import { PORTION_RULES } from '@/catalog/portion'
import type { CatalogFood } from '@/catalog/types'
import { refreshCatalogCopies } from './foods'
import type { LocalStore } from './store'

// Kopjet e ushqimeve të Listës që përdoruesi i ka përdorur më parë (`foods` me `source = 'catalog'`) mbajnë porcionin e versionit
// që i ruajti, dhe kërkimi i tregon ato në vend të rreshtit të Listës. Kur ndryshojnë rregullat e porcionit (V174), kopjet
// rilexohen një herë nga Lista e telefonit; pa rrjet dhe pa pritur Adminin.

const RULES_KEY = 'catalog-portion-rules'

/** Kthen sa kopje u ndryshuan. `foods` jep ushqimet e Listës sipas id-ve dhe thirret vetëm kur ka kopje. */
export async function upgradeCatalogPortions(
  store: LocalStore,
  foods: (ids: ReadonlySet<string>) => Promise<CatalogFood[]>,
  language: CatalogLanguage,
): Promise<number> {
  if ((await store.readDevice(RULES_KEY)) === PORTION_RULES) return 0
  const ids = new Set((await store.all('foods')).filter((row) => row.source === 'catalog' && row.source_id).map((row) => String(row.source_id)))
  const updated = ids.size > 0 ? await refreshCatalogCopies(store, await foods(ids), language) : 0
  await store.writeDevice(RULES_KEY, PORTION_RULES)
  return updated
}
