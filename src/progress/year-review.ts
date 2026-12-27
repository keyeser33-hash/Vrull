import { shiftDate } from '@/lib/calendar'
import { e1rm, type HistorySet } from '@/program/loads'
import type { WeightUnit } from '@/lib/weight-unit'
import { KG_PER_LB } from '@/lib/weight-unit'
import { durationMinutes, recordsAtTheTime, sessionRecords } from './history'
import { holdsStreak, type TrainingWeek } from './weekly-goals'

// Viti yt në Vrull (V157, SPEC §0.3v), pa UI dhe pa bazë: çfarë ndodhi në stërvitje gjatë një viti kalendarik.
// Viti numërohet deri sot (dita e ushqimit, V46) kur vazhdon, ose deri më 31 dhjetor. Merr vetëm stërvitjen
// (seancat e mbyllura, setet e punës, rekordet e e1RM-së dhe qëllimin e stërvitjes): pesha, matjet, ushqimi
// dhe uji nuk lexohen, që karta për ndarje të mos i nxjerrë nga telefoni.

/** Rrethi te Sot dhe rreshti te Progresi dalin nga 20 dhjetori deri më 7 janar (në janar, për vitin e kaluar). */
export const REVIEW_FROM = '12-20'
export const REVIEW_UNTIL = '01-07'

export interface YearSession {
  id: string
  /** Data e seancës (YYYY-MM-DD). */
  date: string
  startedAt: string | null
  endedAt: string | null
}

export interface YearReviewInput {
  year: number
  /** Dita e ushqimit e sotme (YYYY-MM-DD). */
  today: string
  /** Seancat e mbyllura, të çdo viti. */
  sessions: readonly YearSession[]
  /** Gjithë historia e seteve: rekordet maten edhe kundrejt viteve të kaluara. */
  sets: readonly HistorySet[]
  names: ReadonlyMap<string, string>
  /** Javët e stërvitjes (`trainingLedger`), për vargun. */
  weeks: readonly TrainingWeek[]
}

export interface YearGain {
  exerciseId: string
  name: string
  /** e1RM-ja e parë e vitit: më e mira e seancës së parë të ushtrimit në vit. */
  fromKg: number
  /** Më e mira e vitit. */
  toKg: number
}

export interface YearReview {
  year: number
  first: string
  /** Dita e fundit që hyn: sot kur viti vazhdon, përndryshe 31 dhjetor. */
  until: string
  current: boolean
  /** Seancat e mbyllura. */
  sessions: number
  /** Data e seancës së parë të vitit. */
  firstSession: string
  minutes: number
  /** Setet e punës, pa ngrohjet. */
  workSets: number
  /** Pesha × përsëritjet e seteve të punës, në kg. */
  volumeKg: number
  /** Rekordet e e1RM-së (një për ushtrim dhe seancë, si te Historiku). */
  records: number
  /** Ushtrimi me rritjen më të madhe të e1RM-së; null kur asnjë nuk u rrit. */
  topGain: YearGain | null
  /** Javët rresht me qëllimin e stërvitjes, brenda vitit. */
  bestStreak: number
  /** Muaji me më shumë seanca ("2026-10"); në barazim, i pari. */
  bestMonth: { month: string; sessions: number }
}

const YEAR = /^\d{4}$/
const round1 = (value: number) => Math.round(value * 10) / 10
const round2 = (value: number) => Math.round(value * 100) / 100
const setE1rm = (set: HistorySet) => (set.isWarmup ? null : e1rm(set.weightKg, set.reps, set.rir))

/** "2026" është vit për rrugën; "26", "viti" ose para 2000 jo. */
export const isReviewYear = (text: string) => YEAR.test(text) && Number(text) >= 2000

/** Viti që tregojnë rrethi dhe rreshti në dritaren 20 dhjetor deri 7 janar; null jashtë saj. */
export function reviewYear(today: string): number | null {
  const year = Number(today.slice(0, 4))
  const day = today.slice(5, 10)
  if (day >= REVIEW_FROM) return year
  if (day <= REVIEW_UNTIL) return year - 1
  return null
}

/** Viti i një jave sipas të enjtes së saj (si java ISO): java 29 dhjetor 2025 – 4 janar 2026 është e 2026-ës. */
const weekYear = (monday: string) => Number(shiftDate(monday, 3).slice(0, 4))

/**
 * Vargu më i gjatë i vitit: javët rresht me qëllimin e stërvitjes, si `streakAt`. Një javë pa ditë stërvitjeje
 * nuk e ndërpret; java e hapur shtohet kur e ka arritur qëllimin dhe nuk e ndërpret kur ende s'e ka.
 */
export function longestStreak(weeks: readonly TrainingWeek[], year: number): number {
  let best = 0
  let run = 0
  for (const week of weeks) {
    if (weekYear(week.monday) !== year || week.met === null) continue
    if (holdsStreak(week)) best = Math.max(best, ++run)
    else if (week.closed) run = 0
  }
  return best
}

/** Kilogramët e ngritur për ekranin: nën një ton në kg, pastaj në ton me një shifër; në lb gjithnjë në lb. */
export function liftedAmount(kg: number, unit: WeightUnit): { value: number; unit: 'kg' | 't' | 'lb' } {
  if (unit === 'lb') return { value: Math.round(kg / KG_PER_LB), unit: 'lb' }
  const whole = Math.round(kg)
  return whole < 1000 ? { value: whole, unit: 'kg' } : { value: round1(whole / 1000), unit: 't' }
}

/** Orët e stërvitjes: nën 10 me një shifër, pastaj të plota. */
export function hoursOf(minutes: number): number {
  const hours = minutes / 60
  return hours < 10 ? round1(hours) : Math.round(hours)
}

/** Ushtrimi me rritjen më të madhe nga e1RM-ja e parë e vitit te më e mira; null pa rritje. */
function topGain(work: readonly HistorySet[], order: ReadonlyMap<string, number>, names: ReadonlyMap<string, string>): YearGain | null {
  const byExercise = new Map<string, { firstIndex: number; firstKg: number; bestKg: number }>()
  for (const set of work) {
    const value = setE1rm(set)
    if (value === null) continue
    const index = order.get(set.sessionId)!
    const entry = byExercise.get(set.exerciseId)
    if (!entry) byExercise.set(set.exerciseId, { firstIndex: index, firstKg: value, bestKg: value })
    else {
      if (index < entry.firstIndex) Object.assign(entry, { firstIndex: index, firstKg: value })
      else if (index === entry.firstIndex) entry.firstKg = Math.max(entry.firstKg, value)
      entry.bestKg = Math.max(entry.bestKg, value)
    }
  }
  const gains = [...byExercise.entries()]
    .map(([exerciseId, entry]) => ({ exerciseId, name: names.get(exerciseId) ?? '', fromKg: round2(entry.firstKg), toKg: round2(entry.bestKg) }))
    .filter((gain) => gain.toKg > gain.fromKg)
    .sort((a, b) => b.toKg - b.fromKg - (a.toKg - a.fromKg) || a.name.localeCompare(b.name))
  return gains[0] ?? null
}

/** Viti `year` deri sot; null për një vit që s'ka ardhur ose pa asnjë seancë të mbyllur në të. */
export function yearReview(input: YearReviewInput): YearReview | null {
  const { year, today } = input
  const todayYear = Number(today.slice(0, 4))
  if (year > todayYear) return null
  const first = `${year}-01-01`
  const current = year === todayYear
  const until = current ? today : `${year}-12-31`
  const sessions = input.sessions
    .filter((row) => row.date >= first && row.date <= until)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.endedAt ?? '').localeCompare(String(b.endedAt ?? '')))
  if (sessions.length === 0) return null

  const order = new Map(sessions.map((row, index) => [row.id, index]))
  const history = [...input.sets]
  const work = history.filter((set) => order.has(set.sessionId) && !set.isWarmup)
  const records = recordsAtTheTime(history)

  const months = new Map<string, number>()
  for (const row of sessions) months.set(row.date.slice(0, 7), (months.get(row.date.slice(0, 7)) ?? 0) + 1)
  const [month, count] = [...months.entries()].reduce((top, entry) => (entry[1] > top[1] ? entry : top))

  return {
    year,
    first,
    until,
    current,
    sessions: sessions.length,
    firstSession: sessions[0].date,
    minutes: sessions.reduce((total, row) => total + (durationMinutes(row.startedAt, row.endedAt) ?? 0), 0),
    workSets: work.length,
    volumeKg: Math.round(work.reduce((total, set) => total + (set.weightKg ?? 0) * (set.reps ?? 0), 0)),
    records: sessions.reduce((total, row) => total + sessionRecords(history, row.id, records).length, 0),
    topGain: topGain(work, order, input.names),
    bestStreak: longestStreak(input.weeks, year),
    bestMonth: { month, sessions: count },
  }
}
