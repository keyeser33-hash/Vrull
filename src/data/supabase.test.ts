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
