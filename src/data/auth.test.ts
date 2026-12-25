import { i18nFor } from '@/i18n'
import { type AuthClient, createAuth, OWNER_KEY, signInErrorMessage } from './auth'

const KEY = 'sb-prova-auth-token'
const NOW = Date.parse('2026-12-22T10:00:00.000Z')

type Session = { user: { id: string; email?: string; app_metadata?: Record<string, unknown> }; expires_at?: number }

/** localStorage i telefonit, që mbetet mes nisjeve. */
function phoneStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  }
}
const withSession = (session: Session, extra: Record<string, string> = {}) => phoneStorage({ [KEY]: JSON.stringify(session), ...extra })

/** `supabase.auth` i imituar mbi të njëjtin storage; `refresh` është përgjigjja kur tokeni ka skaduar. */
function fakeClient(storage = phoneStorage()) {
  let listener: (event: string, session: Session | null) => void = () => {}
  const stored = () => JSON.parse(storage.getItem(KEY) ?? 'null') as Session | null
  const client = {
    refresh: null as null | (() => Promise<{ data: { session: Session | null }; error: { name: string; status?: number } | null }>),
    emit: (event: string, session: Session | null) => listener(event, session),
    getSession: vi.fn(async () => {
      const session = stored()
      if (session && client.refresh) return client.refresh()
      return { data: { session }, error: null }
    }),
    onAuthStateChange: vi.fn((callback: typeof listener) => {
      listener = callback
      return { data: { subscription: { unsubscribe: () => {} } } }
    }),
    signInWithPassword: vi.fn(async ({ email }: { email: string; password: string }) => {
      if (email === 'gabim@example.com') return { data: { user: null }, error: { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' } }
      const session = { user: { id: email.startsWith('tjeter') ? 'user-2' : 'user-1', email } }
      storage.setItem(KEY, JSON.stringify(session))
      listener('SIGNED_IN', session)
      return { data: { user: session.user }, error: null }
    }),
    signOut: vi.fn(async () => {
      storage.removeItem(KEY)
      listener('SIGNED_OUT', null)
      return { error: null }
    }),
  }
  return client satisfies AuthClient
}

const ME: Session = { user: { id: 'user-1', email: 'une@example.com' } }
const OWNER = { [OWNER_KEY]: JSON.stringify({ userId: 'user-1', email: 'une@example.com', admin: false }) }
const unreachable = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', status: 503 } })
const authOf = (storage: ReturnType<typeof phoneStorage>, client = fakeClient(storage), localOwner?: () => Promise<string | null>) => createAuth(client, { storage, sessionKey: KEY, localOwner, now: () => NOW })

describe('hyrja në llogari', () => {
  it('lexon sesionin e ruajtur në telefon, pa rrjet', async () => {
    const auth = authOf(withSession(ME))
    expect(auth.getState().status).toBe('loading')
    await auth.start()
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', email: 'une@example.com', admin: false })
    expect(await auth.session()).toBe('live')
    expect(auth.getState().live).toBe(true)
  })

  it('pa sesion: jashtë llogarisë', async () => {
    const auth = authOf(phoneStorage())
    await auth.start()
    expect(auth.getState()).toEqual({ status: 'signed_out', userId: null, email: null, admin: false, live: false })
  })

  it('hyrja e suksesshme njofton dëgjuesit', async () => {
    const auth = authOf(phoneStorage())
    await auth.start()
    const seen: string[] = []
    auth.subscribe(() => seen.push(auth.getState().status))
    expect(await auth.signIn(' une@example.com ', 'fjalekalim')).toEqual({ ok: true })
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', email: 'une@example.com', live: true })
    expect(seen).toEqual(['signed_in'])
  })

  it('kontrollon fushat para se të thërrasë serverin', async () => {
    const storage = phoneStorage()
    const client = fakeClient(storage)
    const auth = authOf(storage, client)
    expect(await auth.signIn('', 'x')).toEqual({ ok: false, message: 'Shkruaj emailin.' })
    expect(await auth.signIn('une@example.com', '')).toEqual({ ok: false, message: 'Shkruaj fjalëkalimin.' })
    expect(client.signInWithPassword).not.toHaveBeenCalled()
  })

  it('fjalëkalimi i gabuar kthehet si mesazh në shqip', async () => {
    const auth = authOf(phoneStorage())
    await auth.start()
    expect(await auth.signIn('gabim@example.com', 'x')).toEqual({
      ok: false,
      message: 'Emaili ose fjalëkalimi nuk është i saktë.',
    })
    expect(auth.getState().status).toBe('signed_out')
  })

  it('dalja fshin tekstin e padërguar të sugjerimit (V225i)', async () => {
    const storage = withSession(ME, OWNER)
    storage.setItem('vrull.feedback.draft', '{"kind":"idea","body":"diçka"}')
    const auth = authOf(storage)
    await auth.start()
    await auth.signOut()
    expect(storage.getItem('vrull.feedback.draft')).toBeNull()
  })

  it('dalja punon edhe pa internet (vetëm në telefon)', async () => {
    const storage = withSession(ME)
    const client = fakeClient(storage)
    const auth = authOf(storage, client)
    await auth.start()
    await auth.signOut()
    expect(client.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(auth.getState().status).toBe('signed_out')
  })
})

// V162: një nisje pa server nuk të nxjerr nga app-i.
describe('pronari në telefon', () => {
  it('me sesion të skaduar dhe server që nuk përgjigjet, app-i hapet menjëherë, pa pritur getSession', async () => {
    const storage = withSession({ ...ME, expires_at: NOW / 1000 - 3600 }, OWNER)
    const client = fakeClient(storage)
    client.getSession.mockImplementation(() => new Promise(() => {}))
    const auth = authOf(storage, client)
    await auth.start()
    expect(auth.getState()).toEqual({ status: 'signed_in', userId: 'user-1', email: 'une@example.com', admin: false, live: false })
    // Lajmi i bibliotekës pas ~25 s, "pa sesion", nuk e mbyll app-in.
    client.emit('INITIAL_SESSION', null)
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', live: false })
  })

  it('telefoni nga 0.53: pa pronar të ruajtur, hapet nga sesioni i ruajtur edhe kur ka skaduar', async () => {
    const storage = withSession({ user: { ...ME.user, app_metadata: { vrull_admin: true } }, expires_at: NOW / 1000 - 3600 })
    const client = fakeClient(storage)
    client.refresh = unreachable
    const auth = authOf(storage, client)
    await auth.start()
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', admin: true, live: false })
    expect(await auth.session()).toBe('unreachable')
    // Nisja tjetër: pronari është ruajtur, edhe pa sesionin.
    storage.removeItem(KEY)
    const next = authOf(storage)
    await next.start()
    expect(next.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', email: 'une@example.com' })
    expect(await next.session()).toBe('none')
  })

  it('serveri që pranon lidhjen dhe hesht: pas 12 s thuhet që nuk përgjigjet, dhe përgjigjja e vonuar e kthen sesionin', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const storage = withSession(ME, OWNER)
      const client = fakeClient(storage)
      client.refresh = () => new Promise(() => {})
      const auth = authOf(storage, client)
      await auth.start()
      let answer: string | undefined
      void auth.session().then((value) => (answer = value))
      await vi.advanceTimersByTimeAsync(11_900)
      expect(answer).toBeUndefined()
      await vi.advanceTimersByTimeAsync(200)
      expect(answer).toBe('unreachable')
      expect(auth.getState()).toMatchObject({ status: 'signed_in', live: false })
      client.emit('TOKEN_REFRESHED', ME)
      expect(auth.getState()).toMatchObject({ status: 'signed_in', live: true })
    } finally {
      vi.useRealTimers()
    }
  })

  it('telefoni që 0.53 e la te hyrja (sesioni u fshi): hapet me pronarin e të dhënave lokale', async () => {
    const auth = authOf(phoneStorage(), undefined, async () => 'user-1')
    await auth.start()
    expect(auth.getState()).toEqual({ status: 'signed_in', userId: 'user-1', email: null, admin: false, live: false })
  })

  it('sesioni që humbet gjatë punës e fik vetëm lidhjen me serverin', async () => {
    const storage = withSession(ME, OWNER)
    const client = fakeClient(storage)
    const auth = authOf(storage, client)
    await auth.start()
    await auth.session()
    client.emit('SIGNED_OUT', null)
    expect(auth.getState()).toMatchObject({ status: 'signed_in', live: false })
    client.emit('TOKEN_REFRESHED', ME)
    expect(auth.getState()).toMatchObject({ status: 'signed_in', live: true })
  })

  it('"Dil" vlen edhe me sesion të skaduar dhe server që nuk përgjigjet: pa pritje, dhe nisja tjetër mbetet jashtë', async () => {
    const storage = withSession({ ...ME, expires_at: NOW / 1000 - 60 }, OWNER)
    const client = fakeClient(storage)
    // Si te auth-js: me tokenin të skaduar dalja pret rifreskimin dhe e lë sesionin në vend.
    client.signOut.mockImplementation(async () => {
      if (storage.getItem(KEY)) await new Promise(() => {})
      return { error: null }
    })
    const auth = authOf(storage, client, async () => 'user-1')
    await auth.start()
    await auth.signOut()
    expect(auth.getState().status).toBe('signed_out')
    expect(storage.getItem(KEY)).toBeNull()

    // Një sesion që mbetet (app-i u mbyll gjatë daljes) nuk e hap: as nga telefoni, as nga lajmi i bibliotekës.
    storage.setItem(KEY, JSON.stringify(ME))
    const again = fakeClient(storage)
    const next = authOf(storage, again, async () => 'user-1')
    await next.start()
    again.emit('SIGNED_IN', ME)
    expect(next.getState().status).toBe('signed_out')
    expect(storage.getItem(KEY)).toBeNull()
    // Hyrja me dorë e hap përsëri.
    expect(await next.signIn('une@example.com', 'x')).toEqual({ ok: true })
    expect(next.getState()).toMatchObject({ status: 'signed_in', live: true })
  })

  it('"Dil" nuk pret më shumë se 4 s një server që e mban kërkesën', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const storage = withSession({ ...ME, expires_at: NOW / 1000 + 3600 }, OWNER)
      const client = fakeClient(storage)
      client.signOut.mockImplementation(() => new Promise(() => {}))
      const auth = authOf(storage, client)
      await auth.start()
      const done = auth.signOut()
      await vi.advanceTimersByTimeAsync(4_000)
      await done
      expect(auth.getState().status).toBe('signed_out')
      expect(storage.getItem(KEY)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('hyrja menjëherë pas një daljeje të ngadaltë e pret atë, që dalja e vonuar të mos fshijë sesionin e ri', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const storage = withSession({ ...ME, expires_at: NOW / 1000 + 3600 }, OWNER)
      const client = fakeClient(storage)
      // Si te auth-js: sesioni hiqet nga telefoni vetëm pas përgjigjes së serverit.
      client.signOut.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 6_000))
        storage.removeItem(KEY)
        client.emit('SIGNED_OUT', null)
        return { error: null }
      })
      const auth = authOf(storage, client)
      await auth.start()
      const left = auth.signOut()
      await vi.advanceTimersByTimeAsync(4_000)
      await left
      const entered = auth.signIn('une@example.com', 'x')
      await vi.advanceTimersByTimeAsync(10_000)
      expect(await entered).toEqual({ ok: true })
      expect(auth.getState()).toMatchObject({ status: 'signed_in', live: true })
      expect(storage.getItem(KEY)).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('"Dil" me sesion të skaduar nuk nis një dalje te serveri: ajo do të mbaronte pas hyrjes së re dhe do ta mbyllte', async () => {
    const storage = withSession({ ...ME, expires_at: NOW / 1000 - 60 }, OWNER)
    const client = fakeClient(storage)
    const auth = authOf(storage, client)
    await auth.start()
    await auth.signOut()
    expect(client.signOut).not.toHaveBeenCalled()
    expect(auth.getState().status).toBe('signed_out')
    expect(storage.getItem(KEY)).toBeNull()
  })

  it('hyrja e suksesshme e hap app-in menjëherë, edhe kur lajmi i bibliotekës vonon', async () => {
    const storage = phoneStorage()
    const client = fakeClient(storage)
    client.signInWithPassword.mockImplementation(async () => ({ data: { user: ME.user }, error: null }) as never)
    const auth = authOf(storage, client)
    await auth.start()
    expect(await auth.signIn('une@example.com', 'x')).toEqual({ ok: true })
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', live: true })
  })

  it('hyrja përsëri me një llogari tjetër refuzohet dhe të dhënat e telefonit mbeten të pronarit', async () => {
    const storage = phoneStorage(OWNER)
    const auth = authOf(storage)
    await auth.start()
    const users: (string | null)[] = []
    auth.subscribe(() => users.push(auth.getState().userId))
    const result = await auth.signIn('tjeter@example.com', 'x')
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('llogari tjetër') })
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', live: false })
    expect(users).not.toContain('user-2')
    expect(storage.getItem(KEY)).toBeNull()
    expect(await auth.session()).toBe('none')
  })

  it('një sesion i ruajtur i një llogarie tjetër nga pronari hiqet në nisje', async () => {
    const storage = withSession({ user: { id: 'user-2' } }, OWNER)
    const auth = authOf(storage)
    await auth.start()
    expect(auth.getState().userId).toBe('user-1')
    expect(storage.getItem(KEY)).toBeNull()
  })

  it('kopja e hapur pa server (V166) e bën llogarinë e saj pronar, edhe pas "Dil"', async () => {
    const storage = phoneStorage({ [OWNER_KEY]: 'out' })
    const auth = authOf(storage)
    await auth.start()
    auth.openLocal('user-1')
    expect(auth.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1', live: false })
    const next = authOf(storage)
    await next.start()
    expect(next.getState()).toMatchObject({ status: 'signed_in', userId: 'user-1' })
  })
})

describe('mesazhet e gabimeve të hyrjes', () => {
  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'Emaili ose fjalëkalimi nuk është i saktë.'],
    [{ message: 'Invalid login credentials', status: 400 }, 'Emaili ose fjalëkalimi nuk është i saktë.'],
    [{ code: 'email_not_confirmed', status: 400 }, 'Llogaria nuk është konfirmuar ende.'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'Shumë përpjekje radhazi. Prit pak minuta dhe provo përsëri.'],
    // Telefoni ka rrjet (navigator.onLine), por kërkesa nuk mori përgjigje: faji nuk është te rrjeti i përdoruesit.
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'Serveri nuk po përgjigjet. Provo përsëri pas pak.'],
    [{ status: 503 }, 'Serveri nuk po përgjigjet. Provo përsëri pas pak.'],
    [{ name: 'AuthRetryableFetchError', status: 503 }, 'Serveri nuk po përgjigjet. Provo përsëri pas pak.'],
    [{ status: 418 }, 'Hyrja nuk u krye. Provo përsëri.'],
  ])('%o', (error, message) => {
    expect(signInErrorMessage(error)).toBe(message)
  })

  it('në anglisht', () => {
    expect(signInErrorMessage({ code: 'invalid_credentials', status: 400 }, i18nFor('en'))).toBe('The email or password is not correct.')
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(signInErrorMessage({ status: 0 })).toBe('Hyrja kërkon internet. Lidhu dhe provo përsëri.')
    expect(signInErrorMessage({ status: 0 }, i18nFor('en'))).toBe('Signing in needs the internet. Connect and try again.')
    online.mockRestore()
  })

  it('admini vjen nga app_metadata e sesionit (V42)', async () => {
    const auth = authOf(withSession({ user: { id: 'user-1', email: 'une@example.com', app_metadata: { vrull_admin: true } } }))
    await auth.start()
    expect(auth.getState()).toMatchObject({ status: 'signed_in', admin: true })
  })
})
