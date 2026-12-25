import { safeStorage } from '@/lib/safe-storage'

// Kronometri i seteve me kohë (V211): gjendja si vlerë, pa UI. Koha vjen nga ora (kur u prek "Nis"), jo nga goditjet e
// `setInterval`, ndaj ekrani i fikur, rikthimi te seanca ose rinisja e app-it nuk e humbin. Ruhet në telefon një për
// seancë, dhe vlen vetëm për setin ku u nis.

export const HOLD = { settleSeconds: 5, limitSeconds: 600 } as const

export interface Hold {
  /** Seti ku u nis (`holdKey`). */
  key: string
  slotId: string
  startedAt: number
  /** Synimi me të cilin u nis. */
  goal: number
  /** Sekondat pas "Ndal" (edhe të ndryshuara me −5/+5); null sa numëron. */
  stopped: number | null
  /** Ora e fundit që u pa sa numëronte (`keepHold`); mungon para goditjes së parë. */
  seenAt?: number
}

export const holdKey = (slotId: string, setNumber: number, exerciseId: string) => `${slotId}:${setNumber}:${exerciseId}`

export type HoldView =
  | { phase: 'settle'; left: number }
  /** `over`: sa sekonda mbi synim (0 pa e arritur). */
  | { phase: 'hold'; held: number; over: number }
  | { phase: 'stopped'; seconds: number }

/** Sekondat e mbajtura te `now`, pa vendosjen. */
const heldAt = (hold: Hold, now: number) => Math.floor((now - hold.startedAt) / 1000) - HOLD.settleSeconds

export function holdAt(hold: Hold, now: number): HoldView {
  if (hold.stopped !== null) return { phase: 'stopped', seconds: hold.stopped }
  const held = heldAt(hold, now)
  if (held < 0) return { phase: 'settle', left: Math.min(HOLD.settleSeconds, -held) }
  // I harruar (V211): pas 10 minutash ndalet vetë, me sekondat e synimit (kurrë më shumë se sa zgjati).
  if (held >= HOLD.limitSeconds) return { phase: 'stopped', seconds: Math.min(hold.goal, HOLD.limitSeconds) }
  return { phase: 'hold', held, over: Math.max(0, held - hold.goal) }
}

/**
 * Ora e telefonit mund të kthehet prapa sa mbahet: nisja zhvendoset po aq, që koha e mbajtur të mos ulet. Shënohet
 * një herë në sekondë; pa ndryshim kthehet i njëjti objekt.
 */
export function keepHold(hold: Hold, now: number): Hold {
  if (hold.stopped !== null) return hold
  const seen = hold.seenAt ?? hold.startedAt
  if (hold.seenAt !== undefined && now >= seen && now - seen < 1000) return hold
  return { ...hold, seenAt: now, startedAt: hold.startedAt - Math.max(0, seen - now) }
}

/** "Ndal": gjendja e ndalur, ose null kur s'ka çfarë mbahet (vendosja, ose nën një sekondë) dhe kronometri anulohet. */
export function stopHold(running: Hold, now: number): Hold | null {
  const hold = keepHold(running, now)
  const view = holdAt(hold, now)
  if (view.phase === 'settle') return null
  const seconds = view.phase === 'hold' ? view.held : view.seconds
  return seconds > 0 ? { ...hold, stopped: seconds } : null
}

const storageKey = (sessionId: string) => `th:hold:${sessionId}`

export const holds = {
  read(sessionId: string): Hold | null {
    try {
      const value = JSON.parse(safeStorage.getItem(storageKey(sessionId)) ?? 'null') as Hold | null
      return value && typeof value.startedAt === 'number' && typeof value.key === 'string' ? value : null
    } catch {
      return null
    }
  },
  write: (sessionId: string, hold: Hold) => safeStorage.setItem(storageKey(sessionId), JSON.stringify(hold)),
  clear: (sessionId: string) => safeStorage.removeItem(storageKey(sessionId)),
  /** Ekrani kalon te një ushtrim: kronometri i një sloti tjetër fshihet. */
  moveTo(sessionId: string, slotId: string | null) {
    const hold = holds.read(sessionId)
    if (hold && hold.slotId !== slotId) holds.clear(sessionId)
  },
}
