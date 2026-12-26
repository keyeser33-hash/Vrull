// Hyrja në llogari (SPEC §3, §3a, V162). Llogaritë i krijon admini ose një ftesë, ndaj app-i ka vetëm hyrjen.
//
// Dy gjëra të ndara: pronari në telefon (`vrull.owner`), që hap app-in menjëherë dhe pa server, dhe sesioni me serverin
// (`live`), që e duan vetëm sinkronizimi, fotot, miqtë dhe AI-ja. Një sesion që skadon, refuzohet ose fshihet nga
// biblioteka e fik vetëm `live`; app-i del nga llogaria vetëm me "Dil" ose me fshirjen e llogarisë.

import { currentI18n, type I18n } from '@/i18n'
import { FEEDBACK_DRAFT_KEY } from './feedback'
import { safeStorage } from '@/lib/safe-storage'

export type AuthStatus = 'loading' | 'signed_out' | 'signed_in'

export interface AuthState {
  status: AuthStatus
  userId: string | null
  email: string | null
  /** Admini (V42): app_metadata.vrull_admin, që e vendos vetëm serveri. Vetëm për të treguar faqen e Adminit. */
  admin: boolean
  /** Ka një sesion me serverin (V162). Pa të app-i punon me të dhënat e telefonit dhe asgjë nuk dërgohet. */
  live: boolean
}

interface SessionLike {
  user: { id: string; email?: string | null; app_metadata?: Record<string, unknown> }
}

interface AuthErrorLike {
  code?: string
  status?: number
  name?: string
  message?: string
}

/** Pjesa e `supabase.auth` që përdor app-i. */
export interface AuthClient {
  getSession(): Promise<{ data: { session: SessionLike | null }; error?: AuthErrorLike | null }>
  onAuthStateChange(callback: (event: string, session: SessionLike | null) => void): unknown
  signInWithPassword(credentials: { email: string; password: string }): Promise<{ data?: { user?: SessionLike['user'] | null }; error: AuthErrorLike | null }>
  signOut(options: { scope: 'local' }): Promise<{ error: AuthErrorLike | null }>
}

export interface AuthOptions {
  /** Ku ruhet pronari (parazgjedhja: localStorage). */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  /** Çelësi ku Supabase ruan sesionin te i njëjti `storage`. */
  sessionKey?: string
  /** Pronari i të dhënave lokale, për një telefon që vjen nga 0.53 (pa `vrull.owner`) dhe e ka humbur sesionin. */
  localOwner?: () => Promise<string | null>
  now?: () => number
}

/** Gjendja e sesionit para një kërkese: gati, serveri nuk përgjigjet, ose duhet hyrë përsëri. */
export type SessionState = 'live' | 'unreachable' | 'none'

export type SignInResult = { ok: true } | { ok: false; message: string }

/** Gabimi i hyrjes me fjalë, në gjuhën e tanishme të app-it. */
export function signInErrorMessage(error: AuthErrorLike, { t }: I18n = currentI18n()): string {
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message ?? '')) {
    return t('auth.wrongCredentials')
  }
  if (error.code === 'email_not_confirmed') return t('auth.notConfirmed')
  if (error.status === 429 || error.code === 'over_request_rate_limit') return t('auth.tooManyAttempts')
  if ((error.status ?? 0) >= 500) return t('auth.serverDown')
  // Me rrjet, një kërkesë pa përgjigje është server që hesht (kufiri i `fetchWithPause`), jo mungesë interneti.
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return t(navigator.onLine ? 'auth.serverDown' : 'auth.offline')
  return t('auth.failed')
}

interface Owner {
  userId: string
  email: string | null
  admin: boolean
}

/** Pronari në telefon: JSON i `Owner`, ose `out` pas "Dil", që asnjë sesion i mbetur të mos e hapë më app-in. */
export const OWNER_KEY = 'vrull.owner'
const OUT = 'out'
/** Sesioni që skadon brenda kësaj kohe rifreskohet para daljes; pa server kjo do ta mbante daljen rreth 25 s. */
const EXPIRY_MARGIN_MS = 120_000
/** Sa pret "Dil" përgjigjen e serverit; dalja në telefon ndodh gjithsesi. */
const SIGN_OUT_WAIT_MS = 4_000
/** Sa pritet rifreskimi i sesionit para se të thuhet "Serveri nuk përgjigjet"; përgjigjja e vonuar vjen prapë si lajm nga biblioteka. */
const SESSION_WAIT_MS = 12_000
/** Sa e pret hyrja një dalje që ende flet me serverin: ajo e fshin sesionin në fund, edhe atë të hyrjes së re. */
const LEAVING_WAIT_MS = 20_000

const LOADING: AuthState = { status: 'loading', userId: null, email: null, admin: false, live: false }
const SIGNED_OUT: AuthState = { ...LOADING, status: 'signed_out' }

/** Përgjigjja, ose null kur nuk vjen brenda kohës a dështon. */
async function within<T>(answer: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const waited = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)))
  try {
    return await Promise.race([answer.catch(() => null), waited])
  } finally {
    clearTimeout(timer)
  }
}

const parse = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}

const ownerOf = (user: SessionLike['user']): Owner => ({ userId: user.id, email: user.email ?? null, admin: user.app_metadata?.vrull_admin === true })

export function createAuth(client: AuthClient, options: AuthOptions = {}) {
  const storage = options.storage ?? safeStorage
  const now = options.now ?? (() => Date.now())
  let state = LOADING
  // Pas "Dil" asnjë sesion nuk pranohet derisa dikush të hyjë me dorë.
  let out = false
  let leaving: Promise<unknown> | null = null
  const listeners = new Set<() => void>()

  function setState(next: AuthState) {
    if ((Object.keys(next) as (keyof AuthState)[]).every((key) => next[key] === state[key])) return
    state = next
    listeners.forEach((listener) => listener())
  }

  function open(owner: Owner, live: boolean) {
    storage.setItem(OWNER_KEY, JSON.stringify(owner))
    setState({ status: 'signed_in', ...owner, live })
  }

  function savedOwner(): Owner | null {
    const saved = parse(storage.getItem(OWNER_KEY)) as Partial<Owner> | null
    return typeof saved?.userId === 'string' ? { userId: saved.userId, email: typeof saved.email === 'string' ? saved.email : null, admin: saved.admin === true } : null
  }

  const storedSession = () => (options.sessionKey ? (parse(storage.getItem(options.sessionKey)) as { user?: SessionLike['user']; expires_at?: number } | null) : null)
  const forgetSession = () => options.sessionKey && storage.removeItem(options.sessionKey)

  /** Çdo lajm nga biblioteka: një sesion hap ose e bën `live`; pa sesion bie vetëm `live`. */
  function apply(session: SessionLike | null) {
    if (session && !out) {
      const owner = ownerOf(session.user)
      // Një llogari tjetër nuk e merr telefonin e pronarit (V163): të dhënat e tij do të pastroheshin. `signIn` e mbyll atë sesion.
      if (state.status === 'signed_in' && state.userId !== owner.userId) return
      open(owner, true)
    } else if (state.status === 'signed_in') setState({ ...state, live: false })
    else if (state.status === 'loading') setState(SIGNED_OUT)
  }

  return {
    /** Hap app-in me pronarin e telefonit, pa pritur serverin, dhe ndjek sesionin në sfond. */
    async start() {
      out = storage.getItem(OWNER_KEY) === OUT
      const saved = savedOwner()
      const stored = storedSession()
      if (out) {
        // Dalja u ndërpre (app-i u mbyll) ose serveri nuk u përgjigj: sesioni i mbetur hiqet.
        forgetSession()
        setState(SIGNED_OUT)
      } else if (saved) {
        if (stored?.user && stored.user.id !== saved.userId) forgetSession()
        open(saved, false)
      } else if (typeof stored?.user?.id === 'string') {
        open(ownerOf(stored.user), false)
      } else {
        const { data } = await client.getSession()
        if (data.session) apply(data.session)
        else {
          const userId = await options.localOwner?.().catch(() => null)
          if (userId) open({ userId, email: null, admin: false }, false)
          else setState(SIGNED_OUT)
        }
      }
      client.onAuthStateChange((_event, session) => apply(session))
    },

    /**
     * Sesioni para një kërkese: rifreskon tokenin kur ka skaduar dhe thotë pse mungon. Kërkesat pa të do të shkonin me
     * çelësin publik dhe serveri do t'i refuzonte ose do të kthente bosh.
     */
    async session(): Promise<SessionState> {
      if (state.status !== 'signed_in') return 'none'
      const answer = await within(client.getSession(), SESSION_WAIT_MS)
      const session = answer?.data.session
      const mine = session && session.user.id === state.userId ? session : null
      apply(mine)
      if (mine) return 'live'
      return !answer || answer.error?.name === 'AuthRetryableFetchError' ? 'unreachable' : 'none'
    },

    /** Hyn në llogari; me pronar në telefon vetëm në të njëjtën llogari (hyrja përsëri te Cilësimet). */
    async signIn(email: string, password: string): Promise<SignInResult> {
      const trimmed = email.trim()
      if (!trimmed) return { ok: false, message: currentI18n().t('auth.emailMissing') }
      if (!password) return { ok: false, message: currentI18n().t('auth.passwordMissing') }
      if (leaving) await within(leaving, LEAVING_WAIT_MS)
      const wasOut = out
      const owner = state.userId
      out = false
      try {
        const { data, error } = await client.signInWithPassword({ email: trimmed, password })
        if (error) {
          out = wasOut
          return { ok: false, message: signInErrorMessage(error) }
        }
        if (owner && data?.user && data.user.id !== owner) {
          await client.signOut({ scope: 'local' }).catch(() => {})
          forgetSession()
          return { ok: false, message: currentI18n().t('auth.otherAccount') }
        }
        // Lajmi i bibliotekës pret rifreskimin e nisjes, që pa server zgjat deri në 40 s; hyrja nuk e pret.
        if (data?.user) apply({ user: data.user })
        return { ok: true }
      } catch (error) {
        out = wasOut
        return { ok: false, message: signInErrorMessage({ name: (error as Error)?.name, status: 0 }) }
      }
    },

    /** Del vetëm në këtë telefon, edhe pa internet. Të dhënat lokale mbeten. */
    async signOut() {
      out = true
      storage.setItem(OWNER_KEY, OUT)
      const expires = storedSession()?.expires_at
      // Pa rrjet ose me token të skaduar serveri s'ka çfarë të mbyllë, dhe një dalje që e pret nisjen e bibliotekës do të
      // mbaronte pas hyrjes së re dhe do ta mbyllte atë.
      if (navigator.onLine && (expires === undefined || expires * 1000 >= now() + EXPIRY_MARGIN_MS)) {
        const left = client.signOut({ scope: 'local' })
        leaving = left
        await within(left, SIGN_OUT_WAIT_MS)
      }
      forgetSession()
      // Teksti i një sugjerimi të padërguar (V225i) i përket llogarisë që doli.
      storage.removeItem(FEEDBACK_DRAFT_KEY)
      setState(SIGNED_OUT)
    },

    /** Hap app-in me të dhënat e një kopjeje (V166), pa server. */
    openLocal(userId: string) {
      out = false
      open({ userId, email: null, admin: false }, false)
    },

    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export type Auth = ReturnType<typeof createAuth>
