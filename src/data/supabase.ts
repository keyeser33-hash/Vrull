import { createClient } from '@supabase/supabase-js'

// Projekti training-hub. Çelësi "publishable" është bërë për t'u përfshirë në app: vetëm
// politikat RLS vendosin çfarë lexon ose shkruan secili, dhe pa hyrje nuk lexohet asgjë.
// Prova në emulator ndërton me VITE_SUPABASE_URL=https://smoke.invalid dhe i imiton përgjigjet,
// që asnjë kërkesë prove të mos arrijë te projekti i vërtetë (scripts/android-smoke.mjs).
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://hxwkyhfqcadtipkpopnq.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ifgYyLvgDITa1NZo_lCVZw_SVLHlwv1'

/** Çelësi i sesionit te localStorage: ai që supabase-js përdor vetë, i shkruar këtu që `auth.ts` ta lexojë pa rrjet (V162). */
export const SUPABASE_SESSION_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`

/**
 * Sa pritet një server që e pranon lidhjen dhe hesht (V162): vetë shfletuesi do të priste minuta, dhe ndërkohë sinkronizimi do të
 * mbetej "Po sinkronizohet". Fotot dhe AI-ja mund të zgjasin me të drejtë, ndaj s'kanë kufi këtu.
 */
const LIMITS_MS: readonly (readonly [path: string, ms: number])[] = [
  ['/auth/v1/', 15_000],
  ['/rest/v1/', 60_000],
]

const urlOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : input, SUPABASE_URL)

/** Sinjali me kufi, me AbortError të zakonshëm: një TimeoutError biblioteka e të dhënave do ta provonte përsëri tri herë. */
function limitFor(input: RequestInfo | URL): AbortSignal | undefined {
  const { pathname } = urlOf(input)
  const ms = LIMITS_MS.find(([path]) => pathname.startsWith(path))?.[1]
  if (!ms) return undefined
  const controller = new AbortController()
  setTimeout(() => controller.abort(), ms)
  return controller.signal
}

/**
 * Pengesat që kalojnë vetë (V162). auth-js njeh si kalimtare vetëm pak statuse dhe për çdo tjetër e fshin tokenin e rifreskimit,
 * ndaj hyrja do të duhej përsëri kur serveri të kthehet: 540 (projekti i ndalur), 402 (kufizimi i shërbimit), 429, 544, ose një
 * faqe rrjeti në vend të serverit. Sesionin e mbyll vetëm një refuzim i vetë serverit të hyrjes (400, 401, 403 me JSON).
 */
function passing(input: RequestInfo | URL, response: Response): boolean {
  if (response.status === 540) return true
  const { pathname, searchParams } = urlOf(input)
  if (response.ok || pathname !== '/auth/v1/token' || searchParams.get('grant_type') !== 'refresh_token') return false
  return ![400, 401, 403].includes(response.status) || !response.headers.get('content-type')?.includes('json')
}

/** `fetch` i bibliotekës: pengesat që kalojnë vetë i jepen si 503, që ajo t'i provojë përsëri pa e humbur sesionin. */
export async function fetchWithPause(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await globalThis.fetch(input, { ...init, signal: init?.signal ?? limitFor(input) })
  return passing(input, response) ? new Response(await response.text(), { status: 503, headers: { 'content-type': response.headers.get('content-type') ?? 'text/plain' } }) : response
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: { fetch: fetchWithPause },
  auth: {
    storageKey: SUPABASE_SESSION_KEY,
    // Sesioni ruhet në telefon: pas hyrjes së parë app-i punon edhe pa internet.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})
