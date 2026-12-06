import type { CatalogServerRow } from '@/catalog/server-row'
import { toUpdate } from '@/catalog/updates'
import type { LocalDatabase } from './db'

// Përditësimet e Listës së Vrullit nga serveri (V134, V136; SPEC §0.3p): pas çdo sinkronizimi me internet telefoni krahason
// versionin e vet me të fundit dhe merr vetëm rreshtat e publikuar pas tij, bashkë me fotot e pjatave. Gjithçka ruhet në
// një transaksion; një gabim rrjeti lë gjendjen e ruajtur siç ishte dhe provohet sërish në sinkronizimin tjetër.

export const CATALOG_UPDATES_VERSION_KEY = 'catalog-updates-version'

/** Rrjeti i injektuar: versioni i fundit, rreshtat pas një versioni (rritës sipas versionit) dhe skedari i fotos. */
export interface CatalogUpdatesRemote {
  latestVersion(): Promise<number>
  rowsAfter(version: number): Promise<CatalogServerRow[]>
  downloadPhoto(path: string): Promise<Blob>
}

export interface CatalogUpdatesResult {
  /** Versioni i ruajtur pas thirrjes. */
  version: number
  /** Sa rreshta u ruajtën (0 = asgjë e re). */
  changed: number
}

/** Versioni i përditësimeve të ruajtura (0 kur s'ka). */
export async function storedUpdatesVersion(db: LocalDatabase): Promise<number> {
  const entry = await db._meta.get(CATALOG_UPDATES_VERSION_KEY)
  return typeof entry?.value === 'number' ? entry.value : 0
}

export async function pullCatalogUpdates(db: LocalDatabase, remote: CatalogUpdatesRemote, filesVersion: number): Promise<CatalogUpdatesResult> {
  const stored = await storedUpdatesVersion(db)
  const local = Math.max(stored, filesVersion)
  const latest = await remote.latestVersion()
  if (latest <= local) return { version: stored, changed: 0 }
  const rows = (await remote.rowsAfter(local)).filter((row) => row.status === 'publikuar' && row.list_version > local)
  if (rows.length === 0) return { version: stored, changed: 0 }

  // Fotot shkarkohen para transaksionit: një shkarkim që dështon hedh gabim dhe asgjë nuk ruhet.
  const photos = new Map<string, Blob>()
  for (const row of rows) {
    const path = row.deleted_at === null ? row.photo?.path : undefined
    if (path && !photos.has(path) && !(await db._catalog_photos.get(path))) photos.set(path, await remote.downloadPhoto(path))
  }

  const version = Math.max(...rows.map((row) => row.list_version))
  await db.transaction('rw', db._catalog_updates, db._catalog_photos, db._meta, async () => {
    for (const row of rows) {
      const keep = row.deleted_at === null ? row.photo?.path : undefined
      // Fotoja e vjetër e ushqimit (ndryshuar ose hequr) fshihet nga baza lokale.
      const old = await db._catalog_photos.where('foodId').equals(row.id).toArray()
      await db._catalog_photos.bulkDelete(old.filter((photo) => photo.path !== keep).map((photo) => photo.path))
      const blob = keep ? photos.get(keep) : undefined
      if (keep && blob) await db._catalog_photos.put({ path: keep, foodId: row.id, blob })
    }
    await db._catalog_updates.bulkPut(rows.map(toUpdate))
    await db._meta.put({ key: CATALOG_UPDATES_VERSION_KEY, value: version })
  })
  return { version, changed: rows.length }
}
