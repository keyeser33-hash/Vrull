import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import { serverDown } from './server-state'

// Kush u përgjigj kur thirret një funksion i serverit (V180). Funksionet tona e thonë gabimin me fjalën e tyre te `error`, edhe
// me 502; një 5xx pa të vjen nga porta e Supabase-it (projekti i ndalur jep 540, që `fetchWithPause` e kthen në 503).

export interface FunctionAnswer {
  /** null: serveri nuk u përgjigj. */
  status: number | null
  body: unknown
}

/** Përgjigjja e `functions.invoke` si status dhe trup. Pa përgjigje me rrjet, e mban mend edhe gjendja e serverit. */
export async function functionAnswer({ data, error }: { data: unknown; error: unknown }): Promise<FunctionAnswer> {
  if (!error) return { status: 200, body: data }
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response
    const body: unknown = await response.json().catch(() => null)
    if (response.status < 500 || typeof (body as { error?: unknown } | null)?.error === 'string') return { status: response.status, body }
  } else if (!(error instanceof FunctionsFetchError || error instanceof FunctionsRelayError)) return { status: 502, body: null }
  if (navigator.onLine) serverDown.set(true)
  return { status: null, body: null }
}
