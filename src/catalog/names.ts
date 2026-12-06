import type { CatalogFood, CatalogSource } from './types'

// Si del emri i një ushqimi të listës te ekrani (SPEC §0.3h): në anglisht emri i burimit; në shqip emri shqip, dhe kur është
// i pakontrolluar (`name_sq_checked` false) prapë vetëm emri shqip (V98); pa emër shqip, emri anglisht.

export type CatalogLanguage = 'sq' | 'en'

export function catalogNames(language: CatalogLanguage, food: Pick<CatalogFood, 'nameEn' | 'nameSq'> & { nameSqChecked?: boolean } & { dish?: unknown }): { name: string; aside: string | null; asideLang?: CatalogLanguage } {
  // Pjata shqiptare (V65): emri shqip dhe anglishti dalin gjithmonë krahas, në cilëndo gjuhë (byrek ka kuptim edhe për një lexues anglisht).
  if (food.dish && food.nameSq && food.nameSq !== food.nameEn) return language === 'sq' ? { name: food.nameSq, aside: food.nameEn, asideLang: 'en' } : { name: food.nameEn, aside: food.nameSq, asideLang: 'sq' }
  if (language === 'en' || !food.nameSq) return { name: food.nameEn, aside: null }
  // Emri shqip del vetëm (V98): anglishtja e burimit krahas ("Egg, whole, raw") ishte anglisht në ekranin shqip.
  return { name: food.nameSq, aside: null }
}

/** Emri që ruhet te ushqimet e përdoruesit kur ushqimi shtohet (një emër, në gjuhën e atij çasti). */
export const catalogSavedName = (language: CatalogLanguage, food: Pick<CatalogFood, 'nameEn' | 'nameSq'>) => (language === 'sq' && food.nameSq ? food.nameSq : food.nameEn)

/** Burimi i shkurtër i etiketës: tre datasetet e USDA-së janë një "USDA"; pjatat shqiptare "Vrull, recetë". */
export type SourceLabel = 'usda' | 'ciqual' | 'cofid' | 'livsmedelsverket' | 'dish'

export const sourceLabelOf = (source: CatalogSource): SourceLabel => (source.startsWith('usda') ? 'usda' : source === 'vrull_recipe' ? 'dish' : (source as SourceLabel))

/** Burimi nga ID e ushqimit të listës ("ciqual-22000" → ciqual); null kur ID nuk është e listës. */
export function sourceLabelOfId(id: string): SourceLabel | null {
  if (id.startsWith('usda-fdc-')) return 'usda'
  if (id.startsWith('ciqual-')) return 'ciqual'
  if (id.startsWith('cofid-')) return 'cofid'
  if (id.startsWith('livsmedelsverket-')) return 'livsmedelsverket'
  if (id.startsWith('vrull-dish-')) return 'dish'
  return null
}
