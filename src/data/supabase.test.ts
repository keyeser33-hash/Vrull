import { fetchWithPause, supabase, SUPABASE_SESSION_KEY } from './supabase'

// Projekti i ndalur (V162): Supabase përgjigjet me 540, që auth-js nuk e njeh si kalimtar.
describe('klienti i Supabase', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('540 (projekti i ndalur) bëhet 503, me trupin e njëjtë; përgjigjet e tjera kalojnë siç janë', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    fetchSpy.mockResolvedValueOnce(new Response('Project paused', { status: 540 }))
    const paused = await fetchWithPause('https://x.invalid/auth/v1/token')
    expect(paused.status).toBe(503)
    expect(await paused.text()).toBe('Project paused')
    const fine = new Response('{}', { status: 200 })
    fetchSpy.mockResolvedValueOnce(fine)
    expect(await fetchWithPause('https://x.invalid/rest/v1/')).toBe(fine)
  })

  it('një server që e pranon lidhjen dhe hesht nuk e mban app-in: hyrja lëshohet pas 15 s, të dhënat pas 60 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        (_input, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
      )
      const ended: Record<string, string> = {}
      const ask = (path: string) => void fetchWithPause(`https://x.invalid${path}`).catch((error: Error) => (ended[path] = error.name))
      ask('/auth/v1/token')
      ask('/rest/v1/foods')
      ask('/storage/v1/object/photos/a.jpg')
      ask('/functions/v1/ai')
      await vi.advanceTimersByTimeAsync(14_900)
      expect(ended).toEqual({})
      await vi.advanceTimersByTimeAsync(200)
      // AbortError: biblioteka e të dhënave nuk e provon përsëri vetë (një TimeoutError do ta provonte katër herë).
      expect(ended).toEqual({ '/auth/v1/token': 'AbortError' })
      await vi.advanceTimersByTimeAsync(45_000)
      expect(ended).toEqual({ '/auth/v1/token': 'AbortError', '/rest/v1/foods': 'AbortError' })
      // Fotot dhe AI-ja mund të zgjasin: atje kufirin e vendos ekrani i tyre.
      expect(fetchSpy.mock.calls.slice(2).every(([, init]) => init?.signal === undefined)).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('çelësi i sesionit mbetet ai që supabase-js përdorte vetë, që hyrjet e vjetra të mos humbasin', () => {
    expect(SUPABASE_SESSION_KEY).toBe('sb-hxwkyhfqcadtipkpopnq-auth-token')
    expect((supabase.auth as unknown as { storageKey: string }).storageKey).toBe(SUPABASE_SESSION_KEY)
  })

  it('me projektin e ndalur, një token i skaduar nuk fshihet nga telefoni', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('paused', { status: 540 }))
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) }
    const token = JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 1_000, user: { id: 'u' } })
    values.set('prova', token)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    try {
      const client = createClient('https://x.invalid', 'sb_publishable_prova', { global: { fetch: fetchWithPause }, auth: { storage, storageKey: 'prova', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })
      const session = client.auth.getSession()
      await vi.advanceTimersByTimeAsync(60_000)
      expect((await session).data.session).toBeNull()
      expect(values.get('prova')).toBe(token)
      await client.auth.stopAutoRefresh()
    } finally {
      vi.useRealTimers()
    }
  })
})
