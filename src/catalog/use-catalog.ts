import { useEffect, useSyncExternalStore } from 'react'
import { db } from '@/data/app-data'
import { catalogFiles } from './files'
import type { CatalogIndex } from './search'
import { createCatalogLoader } from './state'
import type { CatalogFood } from './types'
import { onCatalogUpdated } from './updated'

// Lista e Vrullit për ekranet: `useCatalog()` nis ngarkimin kur hapet një ekran që kërkon dhe kthen gjendjen e indeksit.
export const catalogLoader = createCatalogLoader(db, catalogFiles)

// Pas përditësimeve të reja nga serveri indeksi rindërtohet pa rinisur skedarët.
onCatalogUpdated(() => void catalogLoader.refresh())

export function useCatalog() {
  useEffect(() => {
    void catalogLoader.start()
  }, [])
  return useSyncExternalStore(catalogLoader.subscribe, catalogLoader.getState)
}

/** Ushqimet e zakonshme të Listës sapo të jenë gati, për leximin pa AI (V177); bosh kur lista nuk u ngarkua. */
export function commonFoods(): Promise<readonly CatalogFood[]> {
  void catalogLoader.start()
  const ready = () => {
    const { index, failed } = catalogLoader.getState()
    return index ? index.foods.filter((food) => food.commonRank !== null) : failed ? [] : null
  }
  return new Promise((resolve) => {
    const now = ready()
    if (now) return resolve(now)
    const stop = catalogLoader.subscribe(() => {
      const foods = ready()
      if (!foods) return
      stop()
      resolve(foods)
    })
  })
}

/** Indeksi i gjithë Listës, si te ekrani i kërkimit; kur pjesa tjetër nuk ngarkohet, ajo që ka. */
export async function fullIndex(): Promise<CatalogIndex> {
  await catalogLoader.start()
  return catalogLoader.getState().index ?? { foods: [], haystack: [] }
}
