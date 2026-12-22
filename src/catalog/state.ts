import type { LocalDatabase } from '@/data/db'
import { loadCommon, loadRest, type CatalogFiles } from './load'
import { buildIndex, type CatalogIndex } from './search'
import type { CatalogFood } from './types'
import { mergeCatalog, mergeCommon } from './updates'

// Gjendja e Listës së Vrullit në kujtesë (një për app-in): indeksi i kërkimit. Të zakonshmet hyjnë në kërkim sa
// ngarkohen (pak ms); pjesa tjetër shtohet kur të lexohet nga baza ose nga skedari, pa ndaluar kërkimin.

export interface CatalogState {
  index: CatalogIndex | null
  /** true kur pjesa tjetër e listës është në indeks (jo vetëm të zakonshmet). */
  complete: boolean
  /** true kur ngarkimi dështoi: kërkimi vazhdon me të zakonshmet, ose (index null) pa asgjë kur dështuan edhe ato. */
  failed: boolean
}

export interface CatalogLoader {
  getState(): CatalogState
  subscribe(listener: () => void): () => void
  /** Nis ngarkimin (një herë); kthen premtimin që mbaron kur lista është e plotë ose ka dështuar. */
  start(): Promise<void>
  /** Rilexon `_catalog_updates` dhe rindërton indeksin pa rinisur skedarët (pas një sinkronizimi me përditësime). */
  refresh(): Promise<void>
}

export function createCatalogLoader(db: LocalDatabase, files: CatalogFiles): CatalogLoader {
  let state: CatalogState = { index: null, complete: false, failed: false }
  let started: Promise<void> | null = null
  const listeners = new Set<() => void>()
  const set = (next: CatalogState) => {
    state = next
    listeners.forEach((listener) => listener())
  }
  const filesVersion = files.meta.version
  // Skedarët e ngarkuar (pa përditësime), që `refresh` t'i bashkojë sërish pa i rilexuar.
  let baseCommon: CatalogFood[] | null = null
  let baseRest: CatalogFood[] | null = null
  const readUpdates = () => db._catalog_updates.toArray().catch(() => [])
  const build = async (flags: Pick<CatalogState, 'complete' | 'failed'>) => {
    if (!baseCommon) return
    const updates = await readUpdates()
    const foods = baseRest ? mergeCatalog([...baseCommon, ...baseRest], updates, filesVersion) : mergeCommon(baseCommon, updates, filesVersion)
    set({ index: foods.length > 0 ? buildIndex(foods) : null, ...flags })
  }
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async refresh() {
      // Para se të nisë ngarkimi nuk ka çfarë të rindërtohet: `start` i lexon vetë përditësimet.
      if (!started) return
      await started
      await build({ complete: state.complete, failed: state.failed })
    },
    start() {
      started ??= (async () => {
        try {
          baseCommon = await loadCommon(files)
          await build({ complete: false, failed: false })
          baseRest = (await loadRest(db, files)).foods
          await build({ complete: true, failed: false })
        } catch {
          // Lista e plotë nuk u ngarkua (skedar ose bazë me gabim): kërkimi mbetet me ato që ka.
          baseRest = null
          // Pa të zakonshmet nuk ka indeks: gjendja thotë "dështoi" (index null), jo "po ngarkon".
          if (!baseCommon) set({ index: null, complete: false, failed: true })
          else await build({ complete: false, failed: true }).catch(() => undefined)
        }
      })()
      return started
    },
  }
}

/** Ushqimet e Listës sipas id-ve, me përditësimet e serverit që janë në telefon; pjesa e madhe lexohet vetëm kur duhet. */
export async function catalogFoods(db: LocalDatabase, files: CatalogFiles, ids: ReadonlySet<string>): Promise<CatalogFood[]> {
  const updates = await db._catalog_updates.toArray()
  const common = await loadCommon(files)
  const wanted = (foods: CatalogFood[]) => foods.filter((food) => ids.has(food.id))
  const found = wanted(mergeCommon(common, updates, files.meta.version))
  if (found.length === ids.size) return found
  return wanted(mergeCatalog([...common, ...(await loadRest(db, files)).foods], updates, files.meta.version))
}
