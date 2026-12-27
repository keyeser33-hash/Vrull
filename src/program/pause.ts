import { shiftDate } from '@/lib/calendar'

// Pauza (V233): ditët kur programi pret me qëllim (udhëtim, sëmundje). Pa UI dhe pa bazë. Çdo lexues i ditëve të
// stërvitjes, i vargut dhe i rikujtuesve pyet këtë skedar (`isPaused`) në vend që ta përsërisë rregullin.
//
// Ruajtja: një çelës i nivelit të parë për çdo pauzë te `user_settings.reminders` ("pauses:2026-12-27"), sepse ai
// bashkohet sipas çelësit kur shkruajnë dy telefona. Një listë te një çelës i vetëm do të humbte pauzën e njërit; këtu
// humbet vetëm ndryshimi më i vjetër i së njëjtës pauzë.

export const PAUSE_REASONS = ['travel', 'illness', 'other'] as const
export type PauseReason = (typeof PAUSE_REASONS)[number]

export interface Pause {
  /** Dita e parë pa stërvitje (YYYY-MM-DD). */
  from: string
  /** Dita e fundit pa stërvitje; null pa datë kthimi. */
  to: string | null
  reason: PauseReason
  /** Kur u bë (ISO): një stërvitje e mbaruar para saj nuk e mbyll. */
  at: string | null
}

/** Pauza siç vlen: e prerë nga stërvitja e parë brenda saj. `to` para `from` kur u stërvit ditën e parë. */
export interface PauseSpan extends Pause {
  /** Data e stërvitjes që e mbylli; null kur nuk u stërvit. */
  endedBy: string | null
}

/** Kaq ditë pauzë ose më shumë: java nuk e këput vargun. */
export const KEEPS_WEEK_DAYS = 3

const PREFIX = 'pauses:'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (value: unknown): value is string => typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00`))

/** Çelësi i pauzës te `reminders`, sipas ditës së parë. */
export const pauseKey = (from: string) => `${PREFIX}${from}`

/** Pauzat e ruajtura, nga më e vjetra; ato që nuk lexohen lihen jashtë. */
export function parsePauses(reminders: unknown): Pause[] {
  if (!reminders || typeof reminders !== 'object') return []
  const pauses: Pause[] = []
  for (const [key, raw] of Object.entries(reminders)) {
    if (!key.startsWith(PREFIX) || !raw || typeof raw !== 'object') continue
    const from = key.slice(PREFIX.length)
    const { to, reason, at } = raw as Record<string, unknown>
    if (!isDate(from) || !(to === null || (isDate(to) && to >= from))) continue
    pauses.push({ from, to, reason: PAUSE_REASONS.find((known) => known === reason) ?? 'other', at: typeof at === 'string' ? at : null })
  }
  return pauses.sort((a, b) => a.from.localeCompare(b.from))
}

/**
 * Pauzat siç vlejnë. Stërvitja e parë brenda një pauze e mbyll atë një ditë më parë; kjo del nga stërvitjet, nuk
 * shkruhet, që të dy telefonat dhe fshirja e një stërvitjeje të thonë të njëjtën gjë. `sessions`: stërvitjet e bëra ose
 * të hapura me sete, jo të kapërcyerat; `lastAt`: seti i fundit. Nisja nuk mjafton: një seancë e hapur para pauzës mund të
 * bëhet pas saj.
 */
export function effectivePauses(pauses: readonly Pause[], sessions: readonly { date: string; lastAt: string | null }[]): PauseSpan[] {
  return pauses.map((pause) => {
    const [first] = sessions
      .filter((entry) => entry.date >= pause.from && (pause.to === null || entry.date <= pause.to))
      .filter((entry) => !(pause.at && entry.lastAt && Date.parse(entry.lastAt) < Date.parse(pause.at)))
      .map((entry) => entry.date)
      .sort()
    return first === undefined ? { ...pause, endedBy: null } : { ...pause, to: shiftDate(first, -1), endedBy: first }
  })
}

const covers = (pause: PauseSpan, date: string) => date >= pause.from && (pause.to === null || date <= pause.to)

/** Pauza e një date; kur janë dy, ajo që mbaron më vonë. */
export function pauseOn(pauses: readonly PauseSpan[], date: string): PauseSpan | null {
  return pauses.filter((pause) => covers(pause, date)).reduce<PauseSpan | null>((last, pause) => (last === null || (last.to !== null && (pause.to === null || pause.to > last.to)) ? pause : last), null)
}

export const isPaused = (pauses: readonly PauseSpan[], date: string) => pauses.some((pause) => covers(pause, date))

/** Dita e parë pa pauzë pas `date`; null kur s'ka datë kthimi. Dy pauza ngjitur janë një. */
export function returnsOn(pauses: readonly PauseSpan[], date: string): string | null {
  let day = date
  for (let pause = pauseOn(pauses, day); pause; pause = pauseOn(pauses, day)) {
    if (pause.to === null) return null
    day = shiftDate(pause.to, 1)
  }
  return day
}

/** Sa ditë me pauzë ka mes dy datave, me të dyja brenda. */
export function pausedDays(pauses: readonly PauseSpan[], from: string, to: string): number {
  let count = 0
  for (let date = from; date <= to; date = shiftDate(date, 1)) if (isPaused(pauses, date)) count += 1
  return count
}

/** Dita e parë e një pauze që niset tani: sot, ose nesër kur sot u stërvit. */
export const pauseStart = (today: string, trainedToday: boolean) => (trainedToday ? shiftDate(today, 1) : today)

export interface PastPause {
  from: string
  /** Dita e fundit deri sot. */
  to: string
  /** Vazhdon edhe pas sotit. */
  open: boolean
  reason: PauseReason
  days: number
}

/** Pauzat për Historikun, nga më e reja: vetëm ditët deri sot, që një pauzë pa datë të mos mbushë të ardhmen. */
export function pastPauses(pauses: readonly PauseSpan[], today: string): PastPause[] {
  return pauses
    .filter((pause) => pause.from <= today && (pause.to === null || pause.to >= pause.from))
    .map((pause) => {
      const to = pause.to === null || pause.to > today ? today : pause.to
      return { from: pause.from, to, open: pause.to === null || pause.to > today, reason: pause.reason, days: pausedDays([pause], pause.from, to) }
    })
    .reverse()
}
