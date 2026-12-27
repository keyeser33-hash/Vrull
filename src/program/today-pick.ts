import type { Pointer } from './types'

// "Bëje sot këtë" (V242): një stërvitje tjetër e hapur e javës së programit bëhet stërvitja e sotme, vetëm për këtë ditë.
// Pa UI dhe pa bazë. Radha (treguesi i ruajtur) nuk ndryshon: pas mbylljes programi vazhdon te stërvitja e parë e pabërë.
//
// Ruajtja: një çelës i nivelit të parë për çdo datë te `user_settings.reminders` ("today_pick:2026-12-27"), si pauzat
// (V233), që zgjedhja të arrijë te telefoni tjetër pa prekur çelësat e tjerë. Dita e kaluar nuk lexohet më: zgjedhja
// zhduket vetë.

export interface TodayPick {
  programId: string
  run: number
  blockId: string
  week: number
  dayId: string
  /** Dita ishte bërë pushim me dorë para zgjedhjes: "Kthehu te radha" e kthen. */
  wasRest?: true
}

const PREFIX = 'today_pick:'
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Çelësi i zgjedhjes te `reminders`, sipas datës së kalendarit. */
export const todayPickKey = (date: string) => `${PREFIX}${date}`

/** Çelësat e ditëve të tjera, që një zgjedhje e re i heq. */
export const oldPickKeys = (reminders: unknown, date: string): string[] =>
  reminders && typeof reminders === 'object'
    ? Object.keys(reminders).filter((key) => key.startsWith(PREFIX) && key !== todayPickKey(date) && DATE.test(key.slice(PREFIX.length)))
    : []

/** Zgjedhja e kësaj date; null kur nuk ka ose nuk lexohet. */
export function parseTodayPick(reminders: unknown, date: string): TodayPick | null {
  const raw = reminders && typeof reminders === 'object' ? (reminders as Record<string, unknown>)[todayPickKey(date)] : null
  if (!raw || typeof raw !== 'object') return null
  const { programId, run, blockId, week, dayId, wasRest } = raw as Record<string, unknown>
  if (typeof programId !== 'string' || typeof blockId !== 'string' || typeof dayId !== 'string' || !Number.isInteger(run) || !Number.isInteger(week)) return null
  return {
    programId,
    run: run as number,
    blockId,
    week: week as number,
    dayId,
    ...(wasRest === true && { wasRest }),
  }
}

type Closed = (at: Pointer) => boolean

/**
 * Stërvitja e zgjedhur si tregues, kur vlen ende: po ajo javë e programit ku është radha, një ditë që ekziston, jo ajo e
 * radhës dhe jo e bërë ose e kapërcyer. Null përndryshe: atëherë sot vlen radha.
 */
export function pickedWorkout(queue: Pointer, pick: TodayPick | null, days: readonly { id: string }[], isClosed: Closed): Pointer | null {
  if (!pick || queue.completed || pick.run !== queue.run || pick.blockId !== queue.blockId || pick.week !== queue.week) return null
  if (pick.dayId === queue.dayId || !days.some((day) => day.id === pick.dayId)) return null
  const at: Pointer = { ...queue, dayId: pick.dayId }
  return isClosed(at) ? null : at
}

const samePlace = (a: Pick<Pointer, 'blockId' | 'week' | 'dayId'>, b: Pick<Pointer, 'blockId' | 'week' | 'dayId'>) => a.blockId === b.blockId && a.week === b.week && a.dayId === b.dayId

/** Stërvitjet me radhën që bëhen: ajo e sotmja e para, pastaj të tjerat siç i ka programi. */
export function todayFirst<T extends Pick<Pointer, 'blockId' | 'week' | 'dayId'>>(open: readonly T[], today: Pick<Pointer, 'blockId' | 'week' | 'dayId'>): T[] {
  const mine = open.filter((at) => samePlace(at, today))
  return [...mine, ...open.filter((at) => !samePlace(at, today))]
}

/** Më pak se kaq orë nga stërvitja e fundit e muskulit, fleta e thotë (V242). */
export const REST_HOURS = 48

/** Orët e plota nga stërvitja e fundit e muskulit kryesor, kur janë nën 48; null përndryshe. */
export const soonAfter = (hours: number | null): number | null => (hours !== null && hours >= 0 && hours < REST_HOURS ? Math.max(1, Math.floor(hours)) : null)
