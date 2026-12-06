import { type AccountBucket, type AccountRemote, createAccountRemote, deleteAccount, markAccountDeleted, takeAccountDeletedNotice, wipeLocalData } from './account'
import { createDatabase } from './db'
import { createLocalStore } from './store'

const USER = '11111111-1111-4111-8111-111111111111'

function fakeRemote(overrides: Partial<AccountRemote> = {}) {
  const calls: string[] = []
  const files: Record<AccountBucket, Record<string, { name: string; folder: boolean }[]>> = {
    'progress-photos': { [USER]: [{ name: 'a.jpg', folder: false }, { name: 'sub', folder: true }], [`${USER}/sub`]: [{ name: 'b.jpg', folder: false }] },
    'form-videos': { [USER]: [{ name: 'v.mp4', folder: false }] },
  }
  const remote: AccountRemote = {
    async list(bucket, folder) {
      calls.push(`list ${bucket} ${folder}`)
      return files[bucket][folder] ?? []
    },
    async remove(bucket, paths) {
      calls.push(`remove ${bucket} ${paths.join(',')}`)
    },
    async deleteMyAccount() {
      calls.push('rpc')
    },
    ...overrides,
  }
  return { remote, calls }
}

describe('deleteAccount', () => {
  it('rendi: skedarët e të dyja bucket-eve (edhe nën dosje), pastaj rpc, pastaj pastrimi lokal', async () => {
    const { remote, calls } = fakeRemote()
    const wipeLocal = vi.fn(async () => {
      calls.push('wipe')
    })
    const result = await deleteAccount(remote, { userId: USER, isAdmin: false, online: true, wipeLocal })
    expect(result).toEqual({ ok: true })
    expect(calls.filter((call) => !call.startsWith('list'))).toEqual([`remove progress-photos ${USER}/a.jpg,${USER}/sub/b.jpg`, `remove form-videos ${USER}/v.mp4`, 'rpc', 'wipe'])
  })

  it('pa skedarë: nuk thirret remove, rpc thirret prapë', async () => {
    const { remote, calls } = fakeRemote({ list: async () => [] })
    expect(await deleteAccount(remote, { userId: USER, isAdmin: false, online: true, wipeLocal: async () => {} })).toEqual({ ok: true })
    expect(calls).toEqual(['rpc'])
  })

  it('pa internet: asgjë nuk thirret dhe asgjë nuk pastrohet', async () => {
    const { remote, calls } = fakeRemote()
    const wipeLocal = vi.fn(async () => {})
    expect(await deleteAccount(remote, { userId: USER, isAdmin: false, online: false, wipeLocal })).toEqual({ ok: false, error: 'offline' })
    expect(calls).toEqual([])
    expect(wipeLocal).not.toHaveBeenCalled()
  })

  it('admini: refuzohet para çdo hapi', async () => {
    const { remote, calls } = fakeRemote()
    const wipeLocal = vi.fn(async () => {})
    expect(await deleteAccount(remote, { userId: USER, isAdmin: true, online: true, wipeLocal })).toEqual({ ok: false, error: 'admin' })
    expect(calls).toEqual([])
    expect(wipeLocal).not.toHaveBeenCalled()
  })

  it('gabimi admin_account nga funksioni njihet; çdo gabim tjetër është "failed" dhe baza lokale mbetet', async () => {
    const wipeLocal = vi.fn(async () => {})
    const refused = fakeRemote({ deleteMyAccount: async () => { throw new Error('admin_account') } })
    expect(await deleteAccount(refused.remote, { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'admin' })
    const storage = fakeRemote({ remove: async () => { throw new Error('storage down') } })
    expect(await deleteAccount(storage.remote, { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'failed' })
    expect(storage.calls).not.toContain('rpc')
    expect(wipeLocal).not.toHaveBeenCalled()
  })
})

describe('createAccountRemote', () => {
  it('liston faqe pas faqeje, shënon dosjet (id null) dhe kthen gabimet e Storage-it dhe rpc-së', async () => {
    const page = (start: number, count: number) => Array.from({ length: count }, (_, index) => ({ name: `f${start + index}`, id: `i${start + index}` }))
    const list = vi.fn(async (_path: string, options: { limit: number; offset: number }) => ({
      data: options.offset === 0 ? page(0, 100) : [...page(100, 1), { name: 'dosje', id: null }],
      error: null,
    }))
    const rpc = vi.fn(async () => ({ error: { message: 'admin_account' } }))
    const remote = createAccountRemote({ storage: { from: () => ({ list, remove: async () => ({ error: null }) }) }, rpc })
    const entries = await remote.list('form-videos', USER)
    expect(entries).toHaveLength(102)
    expect(entries.at(-1)).toEqual({ name: 'dosje', folder: true })
    await expect(remote.deleteMyAccount()).rejects.toThrow('admin_account')
  })
})

describe('wipeLocalData', () => {
  it('pastron tabelat, _meta, skedarët e fotove dhe videove, pastaj del', async () => {
    const db = createDatabase(`wipe-${crypto.randomUUID()}`)
    const store = createLocalStore(db, { userId: () => USER })
    await store.put('body_measurements', { date: '2026-12-01', weight_kg: 80 })
    await store.writeDevice('x', 1)
    await db._photo_files.put({ id: 'p', data: new ArrayBuffer(1), type: 'image/jpeg', uploaded: 1, storagePath: 'p' })
    await db._video_files.put({ id: 'v', data: null, type: 'video/mp4', uploaded: 1, removed: 0, storagePath: 'v' })
    const signOut = vi.fn(async () => {})
    await wipeLocalData(db, signOut)
    expect(await db.body_measurements.count()).toBe(0)
    expect(await db._meta.count()).toBe(0)
    expect(await db._photo_files.count()).toBe(0)
    expect(await db._video_files.count()).toBe(0)
    expect(signOut).toHaveBeenCalledOnce()
  })
})

describe('shenja "Llogaria u fshi"', () => {
  it('lexohet një herë', () => {
    expect(takeAccountDeletedNotice()).toBe(false)
    markAccountDeleted()
    expect(takeAccountDeletedNotice()).toBe(true)
    expect(takeAccountDeletedNotice()).toBe(false)
  })
})
