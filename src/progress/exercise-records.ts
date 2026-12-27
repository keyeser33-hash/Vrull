import { localDay } from '@/lib/calendar'
import { compareText } from '@/lib/compare-text'
import { NO_BLOCK } from '@/program/free-workout'
import { setsOf } from '@/program/history-index'
import { e1rm, type HistorySet } from '@/program/loads'
import { mondayOf } from './weekly-goals'

// Faqja e ushtrimit (V2-E1-09, bordi "Ushtrimi"): "Rekordet e tua", grafiku i e1RM-së sipas javës së
// programit dhe historia e seteve. e1RM sipas §7 (Epley, 1–15 përsëritje, pa ngrohjet).

export interface WeekE1rm {
  run: number
  blockPosition: number
  blockName: string
  template?: string | null
  blockWeeks: number
  week: number
  e1rmKg: number
  /** Dita e setit të parë, vetëm te java jashtë programit (stërvitjet e lira, V231): ajo quhet me datë. */
  day?: string
  /** Koha e setit të parë të javës, për radhën. */
  at: string
}

/** Dita e një seti jashtë programit; null brenda tij. */
const freeDay = (set: HistorySet) => (set.blockPosition === NO_BLOCK ? localDay(set.loggedAt) : null)

const work = (history: HistorySet[], exerciseId: string) =>
  setsOf(history, exerciseId).filter((set) => !set.isWarmup).sort((a, b) => compareText(a.loggedAt, b.loggedAt))

/** e1RM më e mirë e çdo jave të programit (xhiroja, blloku, java), me radhën kohore; jashtë tij, e çdo jave kalendarike. */
export function e1rmByWeek(history: HistorySet[], exerciseId: string): WeekE1rm[] {
  const weeks = new Map<string, WeekE1rm>()
  for (const set of work(history, exerciseId)) {
    const value = e1rm(set.weightKg, set.reps, set.rir)
    if (value === null) continue
    const day = freeDay(set)
    const key = day ? `free:${mondayOf(day)}` : `${set.run}:${set.blockPosition}:${set.week}`
    const entry = weeks.get(key)
    if (entry) entry.e1rmKg = Math.max(entry.e1rmKg, value)
    else {
      const { run, blockPosition, blockName, blockWeeks, week, loggedAt } = set
      weeks.set(key, { run, blockPosition, blockName, blockWeeks, week, e1rmKg: value, at: loggedAt, ...(day ? { day } : {}), ...(set.template ? { template: set.template } : {}) })
    }
  }
  return [...weeks.values()].sort((a, b) => a.at.localeCompare(b.at))
}

export interface ExerciseRecords {
  /** e1RM më e lartë që nga seti i parë; null kur asnjë set s'jep e1RM (mbi 15 përsëritje). */
  bestE1rmKg: number | null
  /** Sa u rrit e1RM-ja kundrejt javës së parë me e1RM ("+10,8 kg nga Java 0"). */
  gainKg: number | null
  since: WeekE1rm | null
  /** Pesha më e madhe e ngritur; me të njëjtën peshë, seti me më shumë përsëritje. */
  heaviest: { weightKg: number; reps: number } | null
}

export function exerciseRecords(history: HistorySet[], exerciseId: string): ExerciseRecords | null {
  const sets = work(history, exerciseId).filter((set) => (set.weightKg ?? 0) > 0 && (set.reps ?? 0) > 0)
  if (sets.length === 0) return null
  const weeks = e1rmByWeek(history, exerciseId)
  const best = weeks.length ? Math.max(...weeks.map((entry) => entry.e1rmKg)) : null
  const first = weeks[0] ?? null
  const top = sets.reduce((winner, set) =>
    set.weightKg! > winner.weightKg! || (set.weightKg === winner.weightKg && set.reps! > winner.reps!) ? set : winner,
  )
  return {
    bestE1rmKg: best,
    gainKg: best !== null && weeks.length > 1 ? best - first.e1rmKg : null,
    since: weeks.length > 1 ? first : null,
    heaviest: { weightKg: top.weightKg!, reps: top.reps! },
  }
}

export interface SessionSets {
  sessionId: string
  /** Koha e setit të parë të seancës. */
  at: string
  run: number
  blockName: string
  template?: string | null
  blockWeeks: number
  week: number
  /** Vetëm te një stërvitje e lirë, si te `WeekE1rm`. */
  day?: string
  /** Setet e punës sipas numrit të setit. */
  sets: { weightKg: number | null; reps: number | null; seconds: number | null; rir: number | null }[]
}

/** Seancat më të reja të ushtrimit, me setet e punës sipas numrit të setit. */
export function recentSessions(history: HistorySet[], exerciseId: string, limit: number): SessionSets[] {
  const sessions = new Map<string, HistorySet[]>()
  for (const set of work(history, exerciseId)) sessions.set(set.sessionId, [...(sessions.get(set.sessionId) ?? []), set])
  return [...sessions.values()]
    .map((sets): SessionSets => {
      const [first] = sets
      const day = freeDay(first)
      return {
        sessionId: first.sessionId,
        ...(day ? { day } : {}),
        at: first.loggedAt,
        run: first.run,
        blockName: first.blockName,
        ...(first.template ? { template: first.template } : {}),
        blockWeeks: first.blockWeeks,
        week: first.week,
        sets: [...sets].sort((a, b) => a.setNumber - b.setNumber).map((set) => ({ weightKg: set.weightKg, reps: set.reps, seconds: set.seconds ?? null, rir: set.rir })),
      }
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
}

/**
 * Nga vjen 1RM aktuale e §7, për llogarinë te "Peshat e javës": vlera me dorë, ose seti më i ri që e
 * dha. Null kur asnjë set s'e jep (p.sh. vlerë e rrumbullakosur nga jashtë).
 */
export function oneRmSource(
  history: HistorySet[],
  exerciseId: string,
  oneRmKg: number,
  override: { oneRmKg: number; setAt: string } | null,
): { kind: 'manual' | 'set'; at: string } | null {
  if (override && Math.abs(override.oneRmKg - oneRmKg) < 1e-6) return { kind: 'manual', at: override.setAt }
  const source = work(history, exerciseId)
    .reverse()
    .find((set) => Math.abs((e1rm(set.weightKg, set.reps, set.rir) ?? 0) - oneRmKg) < 1e-6)
  return source ? { kind: 'set', at: source.loggedAt } : null
}
