import { useEffect, useSyncExternalStore } from 'react'
import { db } from '@/data/app-data'
import { catalogFiles } from './files'
import { createCatalogLoader } from './state'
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
