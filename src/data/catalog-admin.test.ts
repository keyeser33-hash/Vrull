import { describe, expect, it, vi } from 'vitest'
import { draftFromFood } from '@/catalog/admin'
import type { CatalogDraftRow, CatalogServerRow } from '@/catalog/server-row'
import { CatalogRemoteError, type CatalogAdminRemote, createCatalogAdmin, createSupabaseCatalogAdminRemote, culpritOf, dataFromRow } from './catalog-admin'

const data = draftFromFood({
  id: 'usda-fdc-1',
  nameEn: 'Egg',
  nameSq: 'Vezë',
  nameSqChecked: true,
  group: 'Eggs',
  source: 'usda_foundation',
  license: 'CC0-1.0',
  kcal: 143,
  proteinG: 12.6,
  carbsG: 0.7,
  fatG: 9.5,
  fiberG: 0,
  portions: [],
  alsoIn: [],
  commonRank: null,
  dish: null,
})
const draft: CatalogDraftRow = { id: 'usda-fdc-1', data, status: 'gati', created_at: '2026-12-06T10:00:00Z', updated_at: '2026-12-06T10:00:00Z' }
const row: CatalogServerRow = { ...data, id: 'usda-fdc-1', status: 'publikuar', list_version: 3, updated_at: '2026-12-06T10:00:00Z' }

function fake(patch: Partial<CatalogAdminRemote> = {}): CatalogAdminRemote {
  return {
    listDrafts: vi.fn(async () => [draft]),
    getDraft: vi.fn(async () => draft),
    saveDraft: vi.fn(async () => undefined),
    setStatus: vi.fn(async () => undefined),
    deleteDraft: vi.fn(async () => undefined),
    recentPublished: vi.fn(async () => [row]),
    getPublished: vi.fn(async () => row),
    latestVersion: vi.fn(async () => ({ version: 3, publishedAt: '2026-12-06T10:00:00Z', notes: 'Admini' })),
    publish: vi.fn(async () => 4),
    uploadPhoto: vi.fn(async () => undefined),
    removePhoto: vi.fn(async () => undefined),
    signedUrl: vi.fn(async () => 'https://x/signed'),
    ...patch,
  }
}

describe('Admini i Listës: të dhënat', () => {
  it('pamja e përgjithshme: draftet, 200 të publikuarat e fundit dhe versioni', async () => {
    const remote = fake()
    const admin = createCatalogAdmin(remote, () => true)
    const result = await admin.overview()
    expect(result).toEqual({ ok: true, value: { drafts: [draft], published: [row], latest: { version: 3, publishedAt: '2026-12-06T10:00:00Z', notes: 'Admini' } } })
    expect(remote.recentPublished).toHaveBeenCalledWith(200)
  })

  it('pa internet çdo thirrje kthen "offline" pa prekur serverin', async () => {
    const remote = fake()
    const admin = createCatalogAdmin(remote, () => false)
    expect(await admin.overview()).toEqual({ ok: false, error: 'offline' })
    expect(await admin.save('usda-fdc-1', data, 'draft')).toEqual({ ok: false, error: 'offline' })
    expect(await admin.publish('x')).toEqual({ ok: false, error: 'offline' })
    expect(await admin.photoUrl('a/1')).toBeNull()
    expect(remote.listDrafts).not.toHaveBeenCalled()
    expect(remote.publish).not.toHaveBeenCalled()
  })

  it('ruaj, statusi, fshi dhe ngarkimi i fotos shkojnë te remote', async () => {
    const remote = fake()
    const admin = createCatalogAdmin(remote, () => true)
    expect(await admin.save('usda-fdc-1', data, 'draft')).toEqual({ ok: true, value: null })
    expect(remote.saveDraft).toHaveBeenCalledWith('usda-fdc-1', data, 'draft')
    await admin.setStatus('usda-fdc-1', 'gati')
    expect(remote.setStatus).toHaveBeenCalledWith('usda-fdc-1', 'gati')
    await admin.remove('usda-fdc-1')
    expect(remote.deleteDraft).toHaveBeenCalledWith('usda-fdc-1')
    const bytes = new ArrayBuffer(4)
    await admin.uploadPhoto('usda-fdc-1/1733480000000.jpg', bytes)
    expect(remote.uploadPhoto).toHaveBeenCalledWith('usda-fdc-1/1733480000000.jpg', bytes)
    expect(await admin.photoUrl('usda-fdc-1/1733480000000.jpg')).toBe('https://x/signed')
  })

  it('një gabim i serverit është "failed"; jo-Admini është "forbidden"', async () => {
    const admin = createCatalogAdmin(fake({ listDrafts: vi.fn(async () => Promise.reject(new Error('500'))) }), () => true)
    expect(await admin.overview()).toEqual({ ok: false, error: 'failed' })
    const other = createCatalogAdmin(fake({ getDraft: vi.fn(async () => Promise.reject(new Error('not_admin'))) }), () => true)
    expect(await other.draft('x')).toEqual({ ok: false, error: 'forbidden' })
  })

  it('publikimi: shënimi pritet në 500 shenja dhe bosh bëhet null; gabimet not_admin dhe nothing_ready', async () => {
    const remote = fake()
    const admin = createCatalogAdmin(remote, () => true)
    expect(await admin.publish('  Admini: 2 pjata  ')).toEqual({ ok: true, version: 4 })
    expect(remote.publish).toHaveBeenLastCalledWith('Admini: 2 pjata')
    await admin.publish('x'.repeat(600))
    expect(vi.mocked(remote.publish).mock.lastCall?.[0]).toHaveLength(500)
    await admin.publish('   ')
    expect(remote.publish).toHaveBeenLastCalledWith(null)
    const notAdmin = createCatalogAdmin(fake({ publish: vi.fn(async () => Promise.reject(new Error('not_admin'))) }), () => true)
    expect(await notAdmin.publish('')).toEqual({ ok: false, error: 'not_admin' })
    const nothing = createCatalogAdmin(fake({ publish: vi.fn(async () => Promise.reject(new Error('nothing_ready'))) }), () => true)
    expect(await nothing.publish('')).toEqual({ ok: false, error: 'nothing_ready' })
    const withDetail = createCatalogAdmin(fake({ publish: vi.fn(async () => Promise.reject(new CatalogRemoteError('23514', '23514', 'Failing row contains (vrull-dish-tave)'))) }), () => true)
    expect(await withDetail.publish('')).toEqual({ ok: false, error: 'failed', code: '23514', detail: 'Failing row contains (vrull-dish-tave)' })
    expect(culpritOf(['usda-fdc-1', 'vrull-dish-tave'], 'Failing row contains (vrull-dish-tave)')).toBe('vrull-dish-tave')
    expect(culpritOf(['usda-fdc-1'], 'pa id')).toBeNull()
    const broken = createCatalogAdmin(fake({ publish: vi.fn(async () => Promise.reject(new Error('boom'))) }), () => true)
    expect(await broken.publish('')).toEqual({ ok: false, error: 'failed' })
  })

  it('rreshti i publikuar kthehet në fushat e draftit', () => {
    const back = dataFromRow(row)
    expect(back).toEqual(data)
    expect(back).not.toHaveProperty('list_version')
  })
})

describe('Zbatimi me Supabase: gabimet e funksionit', () => {
  it('42501 bëhet not_admin dhe nothing_ready del nga mesazhi', async () => {
    const rpc = vi.fn()
    const remote = createSupabaseCatalogAdminRemote({ rpc } as never)
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'not_admin' } })
    await expect(remote.publish(null)).rejects.toThrow('not_admin')
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'nothing_ready' } })
    await expect(remote.publish(null)).rejects.toThrow('nothing_ready')
    rpc.mockResolvedValueOnce({ data: null, error: { code: '23514', message: 'new row violates check constraint', details: 'Failing row contains (vrull-dish-tave, ciqual).' } })
    await expect(remote.publish(null)).rejects.toMatchObject({ code: '23514', detail: 'new row violates check constraint · Failing row contains (vrull-dish-tave, ciqual).' })
    rpc.mockResolvedValueOnce({ data: 14, error: null })
    await expect(remote.publish('shënim')).resolves.toBe(14)
    expect(rpc).toHaveBeenLastCalledWith('publish_food_catalog', { notes: 'shënim' })
  })
})
