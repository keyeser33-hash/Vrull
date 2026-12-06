import { HR_MAX, HR_MIN } from './summary'

// Rreshti i vogël te seanca (V131): ritmi i fundit i orës, pa ngjyrë alarmi. Nëse mostra e fundit është e vjetër (ora u
// shkëput, ose app-i i orës u mbyll), rreshti zhduket, që një numër i vjetër të mos duket i gjallë.

/** Sa kohë mbetet i freskët një ritëm i fundit (mostrat vijnë çdo ~10 s). */
export const LIVE_FRESH_MS = 30_000

export interface LiveHeartRate {
  bpm: number
  at: number
}

/** Numri që tregohet ("142"), ose null kur rreshti fshihet. */
export function heartRateLine(last: LiveHeartRate | null, now: number): number | null {
  if (!last || !Number.isFinite(last.bpm) || !Number.isFinite(last.at)) return null
  if (now - last.at > LIVE_FRESH_MS) return null
  const bpm = Math.round(last.bpm)
  return bpm >= HR_MIN && bpm <= HR_MAX ? bpm : null
}
