import { type FriendCard, shownDayName, weekCount } from './card'

// Sfidat javore dhe "Së fundi" (vala 4b, V89–V93; bordi "19 · Sfidat javore" te kanavaca "Vrull - Propozimi UX").
// Sfidat maten me qëndrueshmëri, jo me kilogramë, që fillestari dhe i avancuari të garojnë njësoj. Sfidat e
// ushqimit, proteinës dhe ujit numërojnë vetëm ditët (V5: çfarë u hëngër mbetet private).

export type ChallengeKind = 'training' | 'food' | 'protein' | 'water' | 'record'
export const CHALLENGE_KINDS: readonly ChallengeKind[] = ['training', 'food', 'protein', 'water', 'record']

export interface Challenge {
  kind: ChallengeKind
  /** Sa herë në javë: 1 deri në 7. */
  target: number
  /** Emri i një sfide të krijuar vetë; null te të gatshmet. */
  title: string | null
}

/** Të gatshmet e bordit, me radhën e tij. */
export const PRESETS: readonly Challenge[] = [
  { kind: 'training', target: 4, title: null },
  { kind: 'food', target: 5, title: null },
  { kind: 'protein', target: 5, title: null },
  { kind: 'water', target: 7, title: null },
  { kind: 'record', target: 1, title: null },
]
/** Pa asnjë zgjedhje, java ka sfidën e 4a (V87). */
export const DEFAULT_CHALLENGE = PRESETS[0]
export const TITLE_MAX = 40

/** Rreshti i `friend_challenges` si sfidë; null kur lloji ose numri s'janë të vlefshëm. */
export function parseChallenge(row: unknown): (Challenge & { monday: string }) | null {
  if (typeof row !== 'object' || row === null) return null
  const raw = row as { monday?: unknown; kind?: unknown; target?: unknown; title?: unknown }
  const kind = CHALLENGE_KINDS.find((value) => value === raw.kind)
  if (!kind || typeof raw.monday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.monday) || typeof raw.target !== 'number' || !Number.isInteger(raw.target) || raw.target < 1 || raw.target > 7) return null
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, TITLE_MAX) : ''
  return { monday: raw.monday, kind, target: raw.target, title: title === '' ? null : title }
}

/** Pikët e një personi te sfida e javës `monday`. Numrat e ushqimit vlejnë vetëm kur karta i ka për atë javë. */
export function challengeScore(card: FriendCard, challenge: Pick<Challenge, 'kind'>, monday: string): number {
  if (challenge.kind === 'training') return weekCount(card, monday)
  const week = card.week?.monday === monday ? card.week : null
  if (!week) return 0
  return challenge.kind === 'food' ? week.foodDays : challenge.kind === 'protein' ? week.proteinDays : challenge.kind === 'water' ? week.waterDays : week.records
}

export interface FriendEvent {
  /** Çelësi i "Bravo"-s: "s|<data>|<emri i ditës>" ose "r|<data>|<ushtrimi>". */
  subject: string
  userId: string
  name: string
  kind: 'session' | 'record'
  date: string
  /** Emri i ditës së programit ose i ushtrimit. */
  what: string
  /** Vetëm te stërvitja: `programs.template` i programit të mikut. */
  template?: string | null
  /** Vetëm te rekordi. */
  weightKg?: number
  reps?: number
}

/** "Së fundi" (V93): stërvitjet e mbyllura dhe rekordet e grupit, më të rejat të parat; të shumtën `limit`. */
export function recentEvents(cards: readonly FriendCard[], limit = 8): FriendEvent[] {
  const events = cards.flatMap((card): FriendEvent[] => [
    ...card.sessions.map((session) => ({ subject: `s|${session.date}|${session.dayName.trimEnd()}`, userId: card.userId, name: card.name, kind: 'session' as const, date: session.date, what: shownDayName(session), template: session.template ?? null })),
    ...card.records.map((record) => ({ subject: `r|${record.date}|${record.exercise}`, userId: card.userId, name: card.name, kind: 'record' as const, date: record.date, what: record.exercise, weightKg: record.weightKg, reps: record.reps })),
  ])
  // E njëjta ditë: rekordi para stërvitjes, pastaj sipas emrit, që radha të mos kërcejë mes hapjeve.
  return events.sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) || a.what.localeCompare(b.what)).slice(0, limit)
}

export interface Cheer {
  fromUser: string
  toUser: string
  subject: string
}

export function parseCheer(row: unknown): Cheer | null {
  if (typeof row !== 'object' || row === null) return null
  const raw = row as { from_user?: unknown; to_user?: unknown; subject?: unknown }
  return typeof raw.from_user === 'string' && typeof raw.to_user === 'string' && typeof raw.subject === 'string' && raw.subject.length <= 120 ? { fromUser: raw.from_user, toUser: raw.to_user, subject: raw.subject } : null
}

/** Sa "Bravo" ka një ngjarje dhe a e kam dhënë unë. */
export function cheersFor(cheers: readonly Cheer[], event: Pick<FriendEvent, 'userId' | 'subject'>, meId: string | null): { count: number; mine: boolean } {
  const rows = cheers.filter((cheer) => cheer.toUser === event.userId && cheer.subject === event.subject)
  return { count: rows.length, mine: rows.some((cheer) => cheer.fromUser === meId) }
}
