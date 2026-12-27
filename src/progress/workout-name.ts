import { freeThemes } from './free-name'

// Emri i një stërvitjeje të lirë (V263a) është rreshti i parë i `workout_sessions.notes`: te një import titulli i app-it
// tjetër (V236b), te të tjerat ai që shkroi përdoruesi me "Emërtoje". Rreshtat pas tij janë shënimi i importit dhe nuk
// preken. Rresht i parë bosh: pa emër, del emri nga muskujt (V231d).

/** Sa shenja pranon fusha "Emërtoje". */
export const NAME_INPUT_MAX = 60
/** Sa shenja tregohen nga një titull i gjatë i një app-i tjetër. */
export const NAME_MAX = 80

const lines = (notes: unknown) => (typeof notes === 'string' ? notes.split(/\r?\n/) : [])

/**
 * Emri për `programDayName`, ose null. Një titull që duket si shenja "free:…" merr një hapësirë në fund, si emri që
 * shkroi përdoruesi (`typedName`), që të mos përkthehet.
 */
export function givenName(notes: unknown): string | null {
  const first = lines(notes)[0]?.trim().slice(0, NAME_MAX).trim()
  if (!first) return null
  return freeThemes(first) ? `${first} ` : first
}

/** Shënimi pa rreshtin e emrit. */
export function noteRest(notes: unknown): string | null {
  return lines(notes).slice(1).join('\n') || null
}

/** Shënimi me këtë emër; emri bosh e heq. */
export function withName(notes: unknown, name: string): string | null {
  const clean = name.replace(/\s+/g, ' ').trim()
  const rest = noteRest(notes)
  return rest === null ? clean || null : `${clean}\n${rest}`
}
