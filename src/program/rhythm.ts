import { safeStorage } from '@/lib/safe-storage'
import type { Tempo } from './motion'

// Ritmi i setit (V228), pa UI: 3, 2, 1, pastaj ulja dhe ngritja sipas tempos. Koha vjen nga ora (nisja), jo nga
// goditjet e `setInterval`, ndaj rivizatimi, pushimi ose ekrani i fikur nuk e humbin; ruhet një për seancë, si
// kronometri i V211. Përsëritja numërohet vetëm kur të dyja gjysmat e saj mbaruan.

/** `extraReps` mbi kufirin e sipërm, ose `openReps` kur s'ka kufi: aty ritmi i harruar mbaron vetë. */
export const RHYTHM = { prepSeconds: 3, extraReps: 10, openReps: 40, minS: 1, maxS: 5, staleMs: 10 * 60_000 } as const

export interface Rhythm {
  /** Kur nisi numërimi (ose kur ndryshoi tempo). */
  startedAt: number
  /** Sa zgjat përgatitja para përsëritjes së parë. */
  prepMs: number
  /** Përsëritjet e bëra para `startedAt`. */
  done: number
  downS: number
  upS: number
  liftFirst: boolean
  /** Te kjo përsëritje numërimi mbaron vetë. */
  limit: number
}

export type RhythmView =
  | { phase: 'prep'; left: number; reps: number; turn: number }
  /** `level` 0–1: mbushja e rrethit (ngritja e mbush, ulja e zbraz). `turn` rritet me çdo kthesë. */
  | { phase: 'down' | 'up'; level: number; reps: number; turn: number }

const clampSeconds = (value: number) => Math.min(RHYTHM.maxS, Math.max(RHYTHM.minS, Math.round(value)))

export const clampTempo = (tempo: Tempo): Tempo => ({ downS: clampSeconds(tempo.downS), upS: clampSeconds(tempo.upS) })

export function startRhythm(tempo: Tempo, liftFirst: boolean, now: number, top: number | null = null): Rhythm {
  const limit = top === null ? RHYTHM.openReps : top + RHYTHM.extraReps
  return { startedAt: now, prepMs: RHYTHM.prepSeconds * 1000, done: 0, ...clampTempo(tempo), liftFirst, limit }
}

/** Null kur numërimi arriti `limit`: askush s'po e ndjek dhe numri nuk është i besueshëm. */
export function rhythmAt(rhythm: Rhythm, now: number): RhythmView | null {
  const elapsed = Math.max(0, now - rhythm.startedAt)
  const { done, liftFirst } = rhythm
  if (elapsed < rhythm.prepMs) return { phase: 'prep', left: Math.ceil((rhythm.prepMs - elapsed) / 1000), reps: done, turn: done * 2 }
  const run = elapsed - rhythm.prepMs
  const first = (liftFirst ? rhythm.upS : rhythm.downS) * 1000
  const cycle = (rhythm.downS + rhythm.upS) * 1000
  const full = Math.floor(run / cycle)
  if (done + full >= rhythm.limit) return null
  const inCycle = run - full * cycle
  const second = inCycle >= first
  const part = second ? (inCycle - first) / (cycle - first) : inCycle / first
  const phase = second === liftFirst ? 'down' : 'up'
  return {
    phase,
    level: phase === 'up' ? part : 1 - part,
    reps: done + full,
    turn: (done + full) * 2 + (second ? 2 : 1),
  }
}

/** Tempo e ndryshuar gjatë numërimit: përsëritjet e bëra mbeten dhe tjetra nis tani, pa 3, 2, 1 (veç kur ende numëron). */
export function retime(rhythm: Rhythm, tempo: Tempo, now: number): Rhythm {
  const view = rhythmAt(rhythm, now)
  if (!view) return rhythm
  const prepMs = view.phase === 'prep' ? Math.max(0, rhythm.prepMs - Math.max(0, now - rhythm.startedAt)) : 0
  return { ...rhythm, ...clampTempo(tempo), startedAt: now, prepMs, done: view.reps }
}

/** Me ngritjen nisin curl, row, pulldown, ngritjet, deadlift nga dyshemeja, shtrirjet e këmbës dhe pushdown; të tjerat me uljen. */
// Shtrirjet e tricepsit me peshë të lirë ose shtrirë nisin me krahët drejt; hyperextension-et me trupin drejt.
const LOWER_FIRST =
  /romanian|stiff|good morning|pull[- ]?over|split squat|skull|french|(lying|overhead|incline|decline|standing|seated|dumbbell|barbell|ez[- ]?bar).*tricep.*extension|tricep.*overhead|(?<!reverse )hyper[- ]?extension|back extension/i
const LIFT_FIRST =
  /curl|\brows?\b|pull[- ]?down|press[- ]?down|push[- ]?down|raise|dead[- ]?lift|extension|kick[- ]?back|pull[- ]?ups?\b|chin[- ]?ups?\b|shrug|hip thrust|bridge|crunch|cross[- ]?over|face pull|pull[- ]?through/i

export const liftsFirst = (name: string) => !LOWER_FIRST.test(name) && LIFT_FIRST.test(name)

export interface StoredRhythm extends Rhythm {
  /** Seti ku u nis (`holdKey`). */
  key: string
}

const storageKey = (sessionId: string) => `th:rhythm:${sessionId}`

export const rhythms = {
  /** Ritmi i setit `key`; një i harruar (mbi 10 minuta) nuk kthehet. */
  read(sessionId: string, key: string, now: number): StoredRhythm | null {
    try {
      const value = JSON.parse(safeStorage.getItem(storageKey(sessionId)) ?? 'null') as StoredRhythm | null
      return value && value.key === key && typeof value.startedAt === 'number' && now - value.startedAt < RHYTHM.staleMs ? value : null
    } catch {
      return null
    }
  },
  write: (sessionId: string, value: StoredRhythm) => safeStorage.setItem(storageKey(sessionId), JSON.stringify(value)),
  clear: (sessionId: string) => safeStorage.removeItem(storageKey(sessionId)),
}
