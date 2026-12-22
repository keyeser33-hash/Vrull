import { renderHook, waitFor } from '@testing-library/react'
import type { ExportFile } from './export'

// Nisja pa server (V162, V163, V166), me modulin e vërtetë `app-data`, auth-js të vërtetë dhe `fetch` që përgjigjet si
// projekti i ndalur i Supabase-it (540). Te 0.53.2 kjo nisje çonte te hyrja, dhe hyrja kërkon serverin.

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const SESSION_KEY = 'sb-hxwkyhfqcadtipkpopnq-auth-token'

const expired = () =>
  JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 1_000, user: { id: ME, email: 'une@example.com', app_metadata: {} } })

const settings = (userId: string) => ({
  id: crypto.randomUUID(),
  user_id: userId,
  onboarded_at: '2026-11-08T08:00:00.000Z',
  created_at: '2026-11-08T08:00:00.000Z',
  updated_at: '2026-11-08T08:00:00.000Z',
  deleted_at: null,
})

let stop: (() => void) | undefined

/** Një nisje e app-it: moduli i ngarkuar nga fillimi, me të njëjtin telefon (localStorage dhe IndexedDB). */
async function launch() {
  vi.resetModules()
  const app = await import('./app-data')
  stop = () => {
    app.scheduler.stop()
    app.db.close()
  }
  return app
}

describe('nisja pa server', () => {
  let paused: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    window.localStorage.clear()
    paused = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Project paused', { status: 540 }))
  })
  afterEach(async () => {
    const { db } = await import('./app-data')
    for (const table of db.tables) await table.clear()
    stop?.()
    vi.restoreAllMocks()
  })

  async function phoneWithData(owner: string) {
    const { db } = await launch()
    await db.user_settings.put({ ...settings(owner), _dirty: 0 } as never)
    await db._meta.put({ key: 'sync:pulled', value: owner })
    stop?.()
  }

  it('me token të skaduar app-i është gati menjëherë, dhe të dhënat nuk dërgohen me çelësin publik', async () => {
    await phoneWithData(ME)
    window.localStorage.setItem(SESSION_KEY, expired())
    const app = await launch()
    await app.startData()
    expect(app.auth.getState()).toMatchObject({ status: 'signed_in', userId: ME, email: 'une@example.com', live: false })
    const { result } = renderHook(() => app.useAppPhase())
    await waitFor(() => expect(result.current).toBe('ready'))
    const urls = paused.mock.calls.map(([input]: unknown[]) => String(input))
    expect(urls.filter((url: string) => url.includes('/rest/v1/'))).toEqual([])
  })

  it('telefoni që 0.53 e la te hyrja hapet; pas "Dil" nuk hapet më vetë', async () => {
    await phoneWithData(ME)
    const app = await launch()
    await app.startData()
    expect(app.auth.getState()).toMatchObject({ status: 'signed_in', userId: ME })
    await app.auth.signOut()
    stop?.()
    const next = await launch()
    await next.startData()
    expect(next.auth.getState().status).toBe('signed_out')
  })

  it('kopja hap app-in pa server; të dhënat e një llogarie tjetër pastrohen (V166)', async () => {
    await phoneWithData(OTHER)
    window.localStorage.setItem('vrull.owner', 'out')
    const app = await launch()
    await app.startData()
    const file = { app: 'Vrull', version: '0.53.2', exported_at: '2026-12-22T10:00:00.000Z', user_id: ME, tables: { user_settings: [settings(ME)] } } as unknown as ExportFile
    expect(await app.copyReplacesPhone(file)).toBe(true)
    await app.openFromCopy(file)
    expect(app.auth.getState()).toMatchObject({ status: 'signed_in', userId: ME, live: false })
    expect((await app.db.user_settings.toArray()).map((row) => row.user_id)).toEqual([ME])
    const { result } = renderHook(() => app.useAppPhase())
    await waitFor(() => expect(result.current).toBe('ready'))
  })

  it('kopja që nuk hapet dot (p.sh. pa vend) nuk i fshin të dhënat e llogarisë tjetër', async () => {
    await phoneWithData(OTHER)
    window.localStorage.setItem('vrull.owner', 'out')
    const app = await launch()
    await app.startData()
    const file = { app: 'Vrull', version: '0.53.2', exported_at: '2026-12-22T10:00:00.000Z', user_id: ME, tables: { user_settings: [settings(ME)] } } as unknown as ExportFile
    vi.spyOn(app.db.user_settings, 'bulkPut').mockRejectedValueOnce(new Error('QuotaExceededError'))
    await expect(app.openFromCopy(file)).rejects.toThrow('QuotaExceededError')
    expect((await app.db.user_settings.toArray()).map((row) => row.user_id)).toEqual([OTHER])
    expect(await app.sync.pulledFor()).toBe(OTHER)
    expect(app.auth.getState().status).toBe('signed_out')
  })

  it('fshirja e llogarisë me server të ndalur thotë që serveri nuk përgjigjet, jo "Hyr përsëri"', async () => {
    await phoneWithData(ME)
    const app = await launch()
    await app.startData()
    const session = vi.spyOn(app.auth, 'session').mockResolvedValue('unreachable')
    expect(await app.deleteMyAccount()).toEqual({ ok: false, error: 'unreachable' })
    session.mockResolvedValue('none')
    expect(await app.deleteMyAccount()).toEqual({ ok: false, error: 'signed_out' })
  })

  it('Miqtë dallojnë sesionin e mbaruar nga serveri që nuk përgjigjet (V180)', async () => {
    await phoneWithData(ME)
    const app = await launch()
    await app.startData()
    app.scheduler.stop()
    const { serverDown } = await import('./server-state')
    serverDown.set(false)
    const session = vi.spyOn(app.auth, 'session').mockResolvedValue('none')
    await expect(app.friendsRemote.cards()).rejects.toThrow('signed_out')
    expect(serverDown.get()).toBe(false)
    // Rifreskimi i sesionit nuk mori përgjigje: nuk ka pse të hyhet përsëri.
    session.mockResolvedValue('unreachable')
    await expect(app.friendsRemote.cards()).rejects.toThrow('unreachable')
    expect(serverDown.get()).toBe(true)
  })

  it('me projektin e ndalur kutia, kufiri i AI-së dhe ftesa thonë "pa përgjigje", jo një gabim të AI-së (V180)', async () => {
    const app = await launch()
    const { serverDown } = await import('./server-state')
    const request = { text: '200 g pulë', language: 'sq', history: [] } as unknown as Parameters<typeof app.boxRemote.parse>[0]
    const invite = { code: 'ABCDEFGH', email: 'a@example.com', password: '12345678', name: 'Arbri' }
    serverDown.set(false)
    expect(await app.boxRemote.parse(request)).toEqual({ ok: false, error: 'offline' })
    expect(serverDown.get()).toBe(true)
    serverDown.set(false)
    expect(await app.aiAdminRemote.list()).toEqual({ ok: false, error: 'offline' })
    serverDown.set(false)
    expect(await app.friendsRemote.redeem(invite)).toEqual({ ok: false, problem: 'unreachable' })
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(await app.friendsRemote.redeem(invite)).toEqual({ ok: false, problem: 'offline' })
    online.mockRestore()
  })

  it('sonda që gjen serverin nuk kthehet pas nga sinkronizimi që niset (V180)', async () => {
    const app = await launch()
    const { serverDown } = await import('./server-state')
    const done = { at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 }
    const run = vi.spyOn(app.sync, 'run').mockResolvedValueOnce({ status: 'unreachable', ...done })
    await app.scheduler.syncNow()
    expect(serverDown.get()).toBe(true)
    let finish = () => {}
    run.mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve({ status: 'ok', ...done }))))
    paused.mockImplementation(async () => new Response('{}', { status: 200 }))
    await app.aiAdminRemote.list()
    expect(app.scheduler.getStatus()).toMatchObject({ syncing: true, last: { status: 'unreachable' } })
    expect(serverDown.get()).toBe(false)
    finish()
    await waitFor(() => expect(app.scheduler.getStatus()).toMatchObject({ syncing: false, last: { status: 'ok' } }))
    expect(serverDown.get()).toBe(false)
  })
})
