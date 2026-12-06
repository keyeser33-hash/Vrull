import type { CatalogServerRow } from '@/catalog/server-row'
import { createDatabase } from './db'
import { pullCatalogUpdates, storedUpdatesVersion, type CatalogUpdatesRemote } from './catalog-updates'

const row = (id: string, version: number, overrides: Partial<CatalogServerRow> = {}) =>
  ({
    id, source: 'ciqual', source_id: id, license: 'etalab-2.0', name_en: id, name_sq: null, name_sq_checked: false, food_group: null, kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: null,
    portions: [], ingredients: null, recipe_source: null, also_in: [], common_rank: null, photo: null, icon: null, recipe: null, deleted_at: null, status: 'publikuar', list_version: version, updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }) as CatalogServerRow
const photo = (path: string) => ({ path, source: 'Vrull', author: null, url: null, license: 'own' as const })

// Remote i rremë: rreshtat e serverit, me numërues të thirrjeve dhe gabim që mund të ndizet.
function fake(rows: CatalogServerRow[]) {
  const state = { rows, fail: false, downloads: [] as string[] }
  const remote: CatalogUpdatesRemote = {
    latestVersion: async () => {
      if (state.fail) throw new Error('rrjeti')
      return Math.max(1, ...state.rows.map((entry) => entry.list_version))
    },
    rowsAfter: async (version) => state.rows.filter((entry) => entry.list_version > version),
    downloadPhoto: async (path) => {
      if (state.fail) throw new Error('rrjeti')
      state.downloads.push(path)
      return new Blob([path])
    },
  }
  return { state, remote }
}

describe('pullCatalogUpdates', () => {
  it('merr rreshtat pas versionit, ruan versionin dhe fotot; pa të reja nuk bën asgjë', async () => {
    const db = createDatabase(`cu-${crypto.randomUUID()}`)
    const { state, remote } = fake([row('a', 2, { photo: photo('a/1.jpg') }), row('b', 3, { deleted_at: '2026-12-02T00:00:00Z' })])
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 3, changed: 2 })
    expect(await storedUpdatesVersion(db)).toBe(3)
    expect((await db._catalog_updates.toArray()).map((entry) => [entry.id, entry.deleted])).toEqual([['a', false], ['b', true]])
    expect(await db._catalog_photos.get('a/1.jpg')).toMatchObject({ foodId: 'a' })
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 3, changed: 0 })
    expect(state.downloads).toEqual(['a/1.jpg'])
  })

  it('rreshtat me version ≤ versionit të skedarëve nuk merren', async () => {
    const db = createDatabase(`cu-${crypto.randomUUID()}`)
    const { remote } = fake([row('a', 1)])
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 0, changed: 0 })
    expect(await db._catalog_updates.count()).toBe(0)
  })

  it('gabimi i rrjetit nuk prish gjendjen e ruajtur dhe provohet sërish', async () => {
    const db = createDatabase(`cu-${crypto.randomUUID()}`)
    const { state, remote } = fake([row('a', 2)])
    await pullCatalogUpdates(db, remote, 1)
    state.rows.push(row('b', 3, { photo: photo('b/1.jpg') }))
    state.fail = true
    await expect(pullCatalogUpdates(db, remote, 1)).rejects.toThrow('rrjeti')
    expect(await storedUpdatesVersion(db)).toBe(2)
    expect(await db._catalog_updates.count()).toBe(1)
    state.fail = false
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 3, changed: 1 })
    expect(await db._catalog_photos.count()).toBe(1)
  })

  it('foto që nuk shkarkohet: rreshti ruhet, fotoja kapërcehet dhe provohet sërish', async () => {
    const db = createDatabase(`cu-${crypto.randomUUID()}`)
    const { state, remote } = fake([row('a', 2, { photo: photo('a/1.jpg') }), row('b', 2, { photo: photo('b/1.jpg') })])
    const download = remote.downloadPhoto
    remote.downloadPhoto = async (path) => {
      if (path === 'a/1.jpg') throw new Error('foto')
      return download(path)
    }
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 2, changed: 2 })
    expect(await storedUpdatesVersion(db)).toBe(2)
    expect(await db._catalog_updates.count()).toBe(2)
    expect((await db._catalog_photos.toArray()).map((entry) => entry.path)).toEqual(['b/1.jpg'])
    // Herën tjetër fotoja shkarkohet, pa rreshta të rinj.
    remote.downloadPhoto = download
    expect(await pullCatalogUpdates(db, remote, 1)).toMatchObject({ version: 2, changed: 0 })
    expect((await db._catalog_photos.toArray()).map((entry) => entry.path).sort()).toEqual(['a/1.jpg', 'b/1.jpg'])
    expect(state.downloads).toEqual(['b/1.jpg', 'a/1.jpg'])
  })

  it('fotoja e vjetër fshihet kur ndryshon ose ushqimi hiqet', async () => {
    const db = createDatabase(`cu-${crypto.randomUUID()}`)
    const { state, remote } = fake([row('a', 2, { photo: photo('a/1.jpg') }), row('b', 2, { photo: photo('b/1.jpg') })])
    await pullCatalogUpdates(db, remote, 1)
    state.rows = [row('a', 3, { photo: photo('a/2.jpg') }), row('b', 3, { deleted_at: '2026-12-03T00:00:00Z', photo: photo('b/1.jpg') })]
    await pullCatalogUpdates(db, remote, 1)
    expect((await db._catalog_photos.toArray()).map((entry) => entry.path)).toEqual(['a/2.jpg'])
  })
})
