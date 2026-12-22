import { createFakeLocalMusic } from '@/music-local/fake'
import { createFakeWatch } from '@/watch/fake-plugin'
import { createFakeRemote } from '@/test/fake-remote'
import { type AccountBucket, type AccountRemote, ACCOUNT_PHONE_KEYS, adoptAccount, clearAccountPhoneKeys, createAccountRemote, deleteAccount, markAccountDeleted, takeAccountDeletedNotice, wipeLocalData } from './account'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { createSync, NetworkError } from './sync'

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
    async checkDeleteMyAccount() {
      calls.push('check')
    },
    ...overrides,
  }
  return { remote, calls }
}

describe('deleteAccount', () => {
  it('rendi: kontrolli, skedarët e të dyja bucket-eve (edhe nën dosje), pastaj rpc, pastaj pastrimi lokal', async () => {
    const { remote, calls } = fakeRemote()
    const wipeLocal = vi.fn(async () => {
      calls.push('wipe')
    })
    const result = await deleteAccount(remote, { userId: USER, isAdmin: false, online: true, wipeLocal })
    expect(result).toEqual({ ok: true })
    expect(calls.filter((call) => !call.startsWith('list'))).toEqual(['check', `remove progress-photos ${USER}/a.jpg,${USER}/sub/b.jpg`, `remove form-videos ${USER}/v.mp4`, 'rpc', 'wipe'])
  })

  it('pa skedarë: nuk thirret remove, rpc thirret prapë', async () => {
    const { remote, calls } = fakeRemote({ list: async () => [] })
    expect(await deleteAccount(remote, { userId: USER, isAdmin: false, online: true, wipeLocal: async () => {} })).toEqual({ ok: true })
    expect(calls).toEqual(['check', 'rpc'])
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

  it('serveri që nuk përgjigjet te kontrolli: "unreachable", sepse asgjë nuk është fshirë ende; më vonë mbetet "failed"', async () => {
    const wipeLocal = vi.fn(async () => {})
    const remoteWith = (status: number) => createAccountRemote({ storage: { from: () => { throw new Error('nuk arrihet') } }, rpc: async () => ({ error: { message: 'x' }, status }) })
    for (const status of [0, 503]) expect(await deleteAccount(remoteWith(status), { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'unreachable' })
    expect(await deleteAccount(remoteWith(404), { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'failed' })
    const later = fakeRemote({ deleteMyAccount: async () => { throw new NetworkError('x') } })
    expect(await deleteAccount(later.remote, { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'failed' })
    expect(wipeLocal).not.toHaveBeenCalled()
  })

  it('kontrolli dështon (admin pa shenjën te sesioni, funksioni mungon te serveri): asnjë skedar nuk fshihet', async () => {
    const wipeLocal = vi.fn(async () => {})
    const admin = fakeRemote({ checkDeleteMyAccount: async () => { throw new Error('admin_account') } })
    expect(await deleteAccount(admin.remote, { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'admin' })
    expect(admin.calls).toEqual([])
    const missing = fakeRemote({ checkDeleteMyAccount: async () => { throw new Error('Could not find the function public.delete_my_account') } })
    expect(await deleteAccount(missing.remote, { userId: USER, isAdmin: false, online: true, wipeLocal })).toEqual({ ok: false, error: 'failed' })
    expect(missing.calls).toEqual([])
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
    await expect(remote.checkDeleteMyAccount()).rejects.toThrow('admin_account')
    expect(rpc.mock.calls).toEqual([['delete_my_account', { check_only: false }], ['delete_my_account', { check_only: true }]])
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

describe('ora gjatë pastrimit të llogarisë', () => {
  it('wipeLocalData thërret WatchPlugin.clearAll; një gabim i plugin-it nuk e ndalon daljen', async () => {
    const db = createDatabase(`wipe-${crypto.randomUUID()}`)
    const watch = createFakeWatch({ samples: { s1: [[1, 120]] } })
    const signOut = vi.fn(async () => {})
    await wipeLocalData(db, signOut, watch)
    expect(watch.state.clearedAll).toBe(1)
    expect(watch.state.samples).toEqual({})
    const broken = createFakeWatch({ failing: true })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await wipeLocalData(db, signOut, broken)
    expect(signOut).toHaveBeenCalledTimes(2)
  })

  it('adoptAccount e pastron orën vetëm kur pronari ndryshon', async () => {
    const db = createDatabase(`adopt-${crypto.randomUUID()}`)
    const watch = createFakeWatch()
    await adoptAccount(db, { previousOwner: USER, userId: USER, watch })
    expect(watch.state.clearedAll).toBe(0)
    await adoptAccount(db, { previousOwner: USER, userId: '22222222-2222-4222-8222-222222222222', watch })
    expect(watch.state.clearedAll).toBe(1)
  })
})

describe('adoptAccount (telefon i përbashkët)', () => {
  const OTHER = '22222222-2222-4222-8222-222222222222'

  /** Telefoni me të dhënat e llogarisë A të marra nga serveri (pronari = A) dhe kopjet e saj në localStorage. */
  async function phoneOfA() {
    const db = createDatabase(`adopt-${crypto.randomUUID()}`)
    const storeA = createLocalStore(db, { userId: () => USER })
    await completeOnboarding(storeA, { weightKg: 80, trainingDays: [1, 3, 5], trainingTime: '17:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T09:00:00Z'))
    await storeA.put('cycle_logs', { start_date: '2026-11-24', end_date: null })
    await db._photo_files.put({ id: 'p', data: new ArrayBuffer(1), type: 'image/jpeg', uploaded: 1, storagePath: 'p' })
    const syncA = createSync({ db, remote: createFakeRemote(), userId: () => USER })
    expect(await syncA.run()).toMatchObject({ status: 'ok' })
    const storage = new Map<string, string>(ACCOUNT_PHONE_KEYS.map((key) => [key, 'A']))
    storage.set('vrull.theme', 'oled')
    const phoneStorage = { removeItem: (key: string) => void storage.delete(key) }
    return { db, syncA, storage, phoneStorage }
  }

  it('hyn llogaria B: rreshtat dhe kopjet e A zhduken, B mbetet e hyrë dhe sinkronizimi i saj nis nga e para', async () => {
    const { db, syncA, storage, phoneStorage } = await phoneOfA()
    // Serveri i B-së (RLS: B sheh vetëm rreshtat e vet).
    const remoteB = createFakeRemote()
    remoteB.serverWrite('body_measurements', { id: '33333333-3333-4333-8333-333333333333', user_id: OTHER, date: '2026-12-02', weight_kg: 61, created_at: '2026-12-02T08:00:00Z', updated_at: '2026-12-02T08:00:00Z', deleted_at: null })

    expect(await adoptAccount(db, { previousOwner: await syncA.pulledFor(), userId: OTHER, storage: phoneStorage })).toBe(true)
    expect(await db.user_settings.count()).toBe(0)
    expect(await db.cycle_logs.count()).toBe(0)
    expect(await db.body_measurements.count()).toBe(0)
    expect(await db._photo_files.count()).toBe(0)
    expect([...storage.keys()]).toEqual(['vrull.theme'])

    // B s'del nga llogaria: store-i i saj shkruan, dhe sinkronizimi merr të dhënat e saj e dërgon vetëm të sajat.
    const storeB = createLocalStore(db, { userId: () => OTHER })
    await storeB.put('body_measurements', { date: '2026-12-03', weight_kg: 60 })
    const syncB = createSync({ db, remote: remoteB, userId: () => OTHER })
    expect(await syncB.pulledFor()).toBeNull()
    expect(await syncB.run()).toMatchObject({ status: 'ok', rejected: 0 })
    expect(await syncB.pulledFor()).toBe(OTHER)
    expect((await db.body_measurements.toArray()).map((row) => row.user_id)).toEqual([OTHER, OTHER])
    expect(remoteB.rows('body_measurements').every((row) => row.user_id === OTHER)).toBe(true)
    expect(remoteB.rows('cycle_logs')).toEqual([])
  })

  it('i njëjti pronar, ose pronar i panjohur (null), ose pa përdorues: asgjë s\'preket', async () => {
    const { db, storage, phoneStorage } = await phoneOfA()
    const rows = await db.user_settings.count()
    expect(await adoptAccount(db, { previousOwner: USER, userId: USER, storage: phoneStorage })).toBe(false)
    expect(await adoptAccount(db, { previousOwner: null, userId: OTHER, storage: phoneStorage })).toBe(false)
    expect(await adoptAccount(db, { previousOwner: USER, userId: null, storage: phoneStorage })).toBe(false)
    expect(await db.user_settings.count()).toBe(rows)
    expect(await db.cycle_logs.count()).toBe(1)
    expect(storage.size).toBe(ACCOUNT_PHONE_KEYS.length + 1)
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

describe('clearAccountPhoneKeys', () => {
  it('heq kopjet e llogarisë (foto, kartat e miqve, shporta, njësia) dhe lë parapëlqimet e telefonit', () => {
    for (const key of [...ACCOUNT_PHONE_KEYS, 'th-theme', 'th-language']) window.localStorage.setItem(key, 'x')
    clearAccountPhoneKeys()
    for (const key of ACCOUNT_PHONE_KEYS) expect(window.localStorage.getItem(key)).toBeNull()
    expect(window.localStorage.getItem('th-theme')).toBe('x')
    expect(window.localStorage.getItem('th-language')).toBe('x')
    window.localStorage.clear()
  })

  it('pëlqimi për Health Connect është një nga kopjet e llogarisë (një llogari tjetër e sheh "Lidhe")', () => {
    expect(ACCOUNT_PHONE_KEYS).toContain('vrull.health.user')
  })
})

describe('muzika ime gjatë pastrimit të llogarisë (V137)', () => {
  const track = { uri: 'content://m/1', title: 'Kënga', artist: null, durationMs: 1000, order: 0, addedAt: '2026-12-06T10:00:00Z', missing: false }

  it('wipeLocalData fshin listën, ndalon luajtësin dhe liron të gjitha lejet e qëndrueshme', async () => {
    const db = createDatabase(`wipe-${crypto.randomUUID()}`)
    await db._music_tracks.put(track)
    const music = createFakeLocalMusic()
    await wipeLocalData(db, async () => {}, null, music)
    expect(await db._music_tracks.count()).toBe(0)
    expect(music.calls).toEqual(['stop', 'releaseAll'])
    expect(music.releasedAll).toBe(true)
  })

  it('një gabim i plugin-it nuk e ndalon daljen', async () => {
    const db = createDatabase(`wipe-${crypto.randomUUID()}`)
    const music = createFakeLocalMusic()
    music.stop = async () => {
      throw new Error('x')
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const signOut = vi.fn(async () => {})
    await wipeLocalData(db, signOut, null, music)
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('hyn një llogari tjetër: lista pastrohet; me të njëjtin pronar mbetet', async () => {
    const db = createDatabase(`wipe-${crypto.randomUUID()}`)
    await db._music_tracks.put(track)
    const music = createFakeLocalMusic()
    expect(await adoptAccount(db, { previousOwner: USER, userId: USER, music, watch: null })).toBe(false)
    expect(await db._music_tracks.count()).toBe(1)
    expect(await adoptAccount(db, { previousOwner: USER, userId: '22222222-2222-4222-8222-222222222222', music, watch: null })).toBe(true)
    expect(await db._music_tracks.count()).toBe(0)
    expect(music.calls).toEqual(['stop', 'releaseAll'])
  })
})
