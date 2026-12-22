import { e1rm, type HistorySet } from '@/program/loads'
import { durationMinutes, recordsAtTheTime, sessionRecords } from './history'

// Pasqyra e një pjese të programit (V184, V185, SPEC §0.3aa), pa UI dhe pa bazë: një fazë, ose e gjithë xhiroja.
// Çdo numër vjen nga seancat e saj: sa u bënë, sa sete, sa rekorde, dhe sa ndryshoi forca e çdo ushtrimi nga hera e
// parë te dy të fundit. Ajo që nuk u rrit thuhet po aq qartë sa ajo që u rrit.

export interface StageSession {
  id: string
  /** Data e seancës (YYYY-MM-DD). */
  date: string
  status: 'completed' | 'skipped'
  startedAt: string | null
  endedAt: string | null
  /** Seanca më e lehtë (V50): nuk mat forcën. */
  lighter?: boolean
  /** Ushtrimet e bëra me intervalin e lehtë të një përshtatjeje (V181): as ato nuk matin forcën. */
  light?: ReadonlySet<string>
}

export interface StageLift {
  exerciseId: string
  name: string
  /** 1RM-ja e vlerësuar e herës së parë (seti më i mirë i saj). */
  fromKg: number
  /** Më e mira e dy herëve të fundit. */
  toKg: number
  /** Sa seanca e kanë ushtrimin. */
  sessions: number
}

export interface StageReview {
  /** Data e seancës së parë dhe e së fundit të mbyllur. */
  first: string
  last: string
  done: number
  planned: number
  minutes: number
  workSets: number
  records: number
  /** Ushtrimet më të forta, nga rritja më e madhe në përqindje. */
  stronger: StageLift[]
  /** Ushtrimet ku forca mbeti ose ra. */
  same: StageLift[]
}

export interface StageInput {
  sessions: readonly StageSession[]
  /** Stërvitjet e planit të kësaj pjese. */
  planned: number
  /** Gjithë historia e seteve: rekordet maten edhe kundrejt asaj që erdhi para. */
  sets: readonly HistorySet[]
  names: ReadonlyMap<string, string>
}

const round2 = (value: number) => Math.round(value * 100) / 100

const bySession = (a: StageSession, b: StageSession) => a.date.localeCompare(b.date) || String(a.endedAt ?? '').localeCompare(String(b.endedAt ?? ''))

function liftsOf(sessions: readonly StageSession[], sets: readonly HistorySet[], names: ReadonlyMap<string, string>): StageLift[] {
  const order = new Map(sessions.filter((session) => !session.lighter).map((session, index) => [session.id, index]))
  const light = new Map(sessions.map((session) => [session.id, session.light]))
  const best = new Map<string, Map<number, number>>()
  for (const set of sets) {
    const index = order.get(set.sessionId)
    const value = set.isWarmup ? null : e1rm(set.weightKg, set.reps, set.rir)
    if (index === undefined || value === null || light.get(set.sessionId)?.has(set.exerciseId)) continue
    const entry = best.get(set.exerciseId) ?? new Map<number, number>()
    entry.set(index, Math.max(entry.get(index) ?? 0, value))
    best.set(set.exerciseId, entry)
  }
  return [...best].flatMap(([exerciseId, entry]) => {
    const values = [...entry].sort(([a], [b]) => a - b).map(([, value]) => value)
    const name = names.get(exerciseId)
    if (values.length < 2 || !name) return []
    // Dy herët e fundit, pa të parën: një ditë e dobët në fund nuk e fsheh rritjen, një e fortë në mes nuk e shpik.
    return [{ exerciseId, name, fromKg: round2(values[0]), toKg: round2(Math.max(...values.slice(1).slice(-2))), sessions: values.length }]
  })
}

/** Pasqyra e seancave të dhëna; null pa asnjë seancë të mbyllur. */
export function stageReview({ sessions, planned, sets, names }: StageInput): StageReview | null {
  const closed = sessions.filter((session) => session.status === 'completed').sort(bySession)
  if (closed.length === 0) return null
  const ids = new Set(closed.map((session) => session.id))
  const history = [...sets]
  const records = recordsAtTheTime(history)
  const gain = (lift: StageLift) => lift.toKg / lift.fromKg - 1
  // Sipas përqindjes që shfaqet: një "+1%" nuk rri nën "Mbetën në vend", dhe nën 1% është brenda gabimit të vlerësimit.
  const grew = (lift: StageLift) => liftPercent(lift) >= 1
  const lifts = liftsOf(closed, history, names).sort((a, b) => gain(b) - gain(a) || a.name.localeCompare(b.name))
  return {
    first: closed[0].date,
    last: closed[closed.length - 1].date,
    done: closed.length,
    planned,
    minutes: closed.reduce((total, session) => total + (durationMinutes(session.startedAt, session.endedAt) ?? 0), 0),
    workSets: history.filter((set) => ids.has(set.sessionId) && !set.isWarmup).length,
    records: closed.reduce((total, session) => total + sessionRecords(history, session.id, records).length, 0),
    stronger: lifts.filter(grew),
    same: lifts.filter((lift) => !grew(lift)),
  }
}

/** Ndryshimi në përqindje, i rrumbullakosur ("+8%"). */
export const liftPercent = (lift: Pick<StageLift, 'fromKg' | 'toKg'>) => Math.round((lift.toKg / lift.fromKg - 1) * 100)

export interface BodyPoint {
  /** YYYY-MM-DD. */
  date: string
  value: number
}

/** Sa ditë larg nisjes ose fundit vlen ende një matje. */
const AROUND_DAYS = 7
/** Dy matje më afër se kaq nuk tregojnë një ndryshim. */
const APART_DAYS = 14

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)

/**
 * Matja në nisje dhe në fund të kësaj pjese: në nisje, ajo më e afërt me ditën e parë (deri 7 ditë para ose pas);
 * në fund, më e fundit brenda 7 ditëve para ose pas ditës së fundit. Null kur mungon njëra (kush pushoi së maturi në
 * mes nuk ka një ndryshim për gjithë periudhën), ose kur janë shumë afër.
 */
export function bodyChange(points: readonly BodyPoint[], first: string, last: string): { from: BodyPoint; to: BodyPoint } | null {
  const near = points.filter((point) => Math.abs(days(first, point.date)) <= AROUND_DAYS)
  const from = near.sort((a, b) => Math.abs(days(first, a.date)) - Math.abs(days(first, b.date)) || a.date.localeCompare(b.date))[0]
  const to = points.filter((point) => Math.abs(days(point.date, last)) <= AROUND_DAYS).sort((a, b) => b.date.localeCompare(a.date))[0]
  return from && to && days(from.date, to.date) >= APART_DAYS ? { from, to } : null
}
