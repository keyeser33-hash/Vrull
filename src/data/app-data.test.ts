import { renderHook } from '@testing-library/react'

// Planifikuesi i sinkronizimit te app-i (app-data.ts): një shkrim në një tabelë e nis sinkronizimin 2 s
// më vonë; një vlerë vetëm e telefonit (`writeDevice`, p.sh. "Seanca e parë më e lehtë") s'ka çfarë të
// dërgojë dhe nuk e nis. Moduli i vërtetë, me hyrjen e imituar dhe `sync.run` të zëvendësuar: asnjë
// kërkesë rrjeti.

const USER = '11111111-1111-4111-8111-111111111111'
const SIGNED_IN = vi.hoisted(() => ({ status: 'signed_in', userId: '11111111-1111-4111-8111-111111111111' }))

vi.mock('./auth', () => ({
  createAuth: () => ({
    getState: () => SIGNED_IN,
    subscribe: () => () => {},
    start: async () => {},
  }),
}))

const awards = vi.hoisted(() => ({ award: vi.fn(async () => [] as string[]) }))
vi.mock('./achievements', async (importOriginal) => ({ ...(await importOriginal<typeof import('./achievements')>()), awardAchievements: awards.award }))

const watchMock = vi.hoisted(() => ({ plugin: null as unknown }))
vi.mock('@/watch/native', () => ({ watchPlugin: () => watchMock.plugin }))

afterEach(() => {
  vi.useRealTimers()
})

it('shkrimi në tabelë nis sinkronizimin; vlera e telefonit jo', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  const { scheduler, store, sync } = await import('./app-data')
  const run = vi.spyOn(sync, 'run').mockResolvedValue({ status: 'ok', at: new Date().toISOString(), pushed: 0, pulled: 0, rejected: 0 })
  // Vetëm orët e planifikuesit: IndexedDB në memorie ecën me `setImmediate`.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  scheduler.start()
  try {
    // Sinkronizimi i nisjes.
    await vi.advanceTimersByTimeAsync(0)
    expect(run).toHaveBeenCalledTimes(1)

    await store.writeDevice('lighter-first-session', { date: '2026-11-09', on: false })
    await vi.advanceTimersByTimeAsync(2500)
    expect(run).toHaveBeenCalledTimes(1)

    await store.put('body_measurements', { date: '2026-11-09', weight_kg: 80 })
    await vi.advanceTimersByTimeAsync(1999)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(run).toHaveBeenCalledTimes(2)
    expect(fetchSpy).not.toHaveBeenCalled()
  } finally {
    scheduler.stop()
  }
})

it('arritjet në hapje presin marrjen e parë të tabelës së tyre, pastaj jepen një herë (SPEC §0.3c)', async () => {
  const { db, scheduler, sync, useDataUpgrades } = await import('./app-data')
  const { tablePulledKey } = await import('./sync')
  vi.spyOn(sync, 'run').mockResolvedValue({ status: 'ok', at: new Date().toISOString(), pushed: 0, pulled: 0, rejected: 0 })
  await db._meta.delete(tablePulledKey('achievements'))
  awards.award.mockClear()
  const { unmount } = renderHook(() => useDataUpgrades(true))
  await scheduler.syncNow()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(awards.award).not.toHaveBeenCalled()
  // Sinkronizimi e mori tabelën: dhënia ndodh pas tij, një herë.
  await db._meta.put({ key: tablePulledKey('achievements'), value: USER })
  await scheduler.syncNow()
  await vi.waitFor(() => expect(awards.award).toHaveBeenCalledTimes(1))
  await scheduler.syncNow()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(awards.award).toHaveBeenCalledTimes(1)
  unmount()
})

it('trainingSaved (session) ruan përmbledhjen e zemrës te _session_hr dhe pastron mostrat; kardio jo', async () => {
  const { createFakeWatch } = await import('@/watch/fake-plugin')
  const { trainingSaved } = await import('./training-saved')
  const { db } = await import('./app-data')
  const at = 1_800_000_000_000
  const samples = [120, 130, 140, 150, 160, 170].map((bpm, index) => [at + index * 10_000, bpm] as [number, number])
  const watch = createFakeWatch({ samples: { s1: samples, s2: samples } })
  watchMock.plugin = watch
  trainingSaved({ kind: 'session', sessionId: 's1', dayId: null, startedAt: null, endedAt: new Date(at).toISOString() })
  await vi.waitFor(async () => expect(await db._session_hr.get('s1')).toMatchObject({ avg: 145, max: 170, count: 6 }))
  expect(watch.state.cleared).toEqual(['s1'])
  trainingSaved({ kind: 'removed', id: 's2' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(await db._session_hr.get('s2')).toBeUndefined()
  watchMock.plugin = null
})

// V225i (f4): pa internet thirrjet me seancë dështojnë menjëherë, pa pyetur sesionin dhe pa asnjë kërkesë
// (postgrest-js do ta provonte çdo kërkesë tri herë me pritje).
it('pa internet thirrjet me seancë dështojnë menjëherë, me "unreachable"', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  fetchSpy.mockClear()
  const { friendsRemote, feedbackRemote } = await import('./app-data')
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  try {
    await expect(friendsRemote.cards()).rejects.toThrow('unreachable')
    await expect(friendsRemote.removed()).rejects.toThrow('unreachable')
    await expect(feedbackRemote.list()).rejects.toThrow('unreachable')
    expect(fetchSpy).not.toHaveBeenCalled()
  } finally {
    online.mockRestore()
  }
})
