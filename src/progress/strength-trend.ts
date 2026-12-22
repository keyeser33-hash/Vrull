import { e1rm, type HistorySet } from '@/program/loads'
import { WELCOME_BACK_DAYS } from './weekly-goals'

// Ritmi i forcës (V187) dhe ngecja (V188), SPEC §0.3ab, pa UI dhe pa bazë. Intervali i përsëritjeve e lëviz vetë 1RM-në e
// vlerësuar deri në 13% (12–15 kundrejt 3–5) pa asnjë ndryshim force, ndaj krahasohen vetëm herët me të njëjtin interval.

export interface SetRange {
  /** Intervali me RIR-in ("12-15", "12-15@2-3"): Java 0 nuk krahasohet me javën 1. */
  key: string
  min: number
}

/** Një herë e ushtrimit: seti më i mirë i seancës në një interval. */
export interface Exposure {
  sessionId: string
  /** Data e seancës (YYYY-MM-DD). */
  date: string
  /** Bosh kur intervali nuk dihet: hyn te niveli, por nuk krahasohet. */
  rangeKey: string
  e1rmKg: number
  /** Pesha më e madhe me të paktën përsëritjet e intervalit; 0 kur asnjë. */
  topKg: number
}

export interface ExposureInput {
  sets: readonly HistorySet[]
  exerciseId: string
  rangeOf: (set: HistorySet) => SetRange | null
  /** Seancat që numërohen, me datën: të mbyllura, jo më të lehta (V50), jo e para pas një pushimi. */
  sessions: ReadonlyMap<string, string>
  /** Setet me intervalin e lehtë të një dite të përshtatur (V181). */
  light?: (set: HistorySet) => boolean
}

export function exposures({ sets, exerciseId, rangeOf, sessions, light = () => false }: ExposureInput): Exposure[] {
  const found = new Map<string, Exposure>()
  for (const set of sets) {
    if (set.exerciseId !== exerciseId || set.isWarmup || light(set)) continue
    const date = sessions.get(set.sessionId)
    const value = e1rm(set.weightKg, set.reps, set.rir)
    if (date === undefined || value === null) continue
    const range = rangeOf(set)
    const key = `${set.sessionId}|${range?.key ?? ''}`
    const entry = found.get(key) ?? { sessionId: set.sessionId, date, rangeKey: range?.key ?? '', e1rmKg: 0, topKg: 0 }
    entry.e1rmKg = Math.max(entry.e1rmKg, value)
    if (range && set.reps! >= range.min) entry.topKg = Math.max(entry.topKg, set.weightKg!)
    found.set(key, entry)
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** Pushimi krahasohet me ritmin e fundit: mediana e kaq pushimeve para tij, dhe sa më i gjatë duhet të jetë. */
const USUAL_GAPS = 4
const BREAK_FACTOR = 1.5

/**
 * Seancat që numërohen te ritmi dhe te ngecja (V187b): jo më të lehtat dhe jo e para pas 7 ditësh pushim, që del me 90% të
 * peshës. Kush stërvitet një herë në javë ka gjithnjë 7 ditë mes seancave: ai është ritmi i tij, jo pushim. Ritmi lexohet nga
 * pushimet e fundit, jo nga e gjithë historia, që kush kalon nga tri herë te një herë në javë të mos mbetet pa të dhëna.
 */
export function countedSessions(sessions: readonly { id: string; date: string }[], lighter: ReadonlySet<string>): Map<string, string> {
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const gaps = ordered.map((session, index) => (index === 0 ? 0 : daysBetween(ordered[index - 1].date, session.date)))
  const isBreak = (index: number) => {
    const before = gaps.slice(Math.max(1, index - USUAL_GAPS), index)
    return gaps[index] >= WELCOME_BACK_DAYS && before.length > 0 && gaps[index] > median(before) * BREAK_FACTOR
  }
  return new Map(ordered.filter(({ id }, index) => !lighter.has(id) && !isBreak(index)).map(({ id, date }) => [id, date]))
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

const DAY_MS = 86_400_000
const at = (date: string) => Date.parse(`${date}T12:00:00Z`)
const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY_MS)
const addDays = (date: string, days: number) => new Date(at(date) + days * DAY_MS).toISOString().slice(0, 10)

/** Sa larg krahasohen dy herë: më afër është zhurmë, më larg është një formë tjetër. */
const PAIR_DAYS = { min: 14, max: 112 }
const MIN_PAIRS = 3
const MIN_SPAN_DAYS = 28
/** Një shkallë e plotë e Shortcut to Size: niveli i tanishëm është më e mira e saj. */
const LEVEL_DAYS = 28

export interface StrengthRate {
  kgPerWeek: number
  /** 1RM-ja e tanishme e vlerësuar, nga ku nis parashikimi. */
  levelKg: number
  /** Në tri javët e fundit po rritet, edhe kur ritmi i gjatë është zero ose negativ: kthimi pas një pushimi. */
  climbing: boolean
}

/** Mediana e ndryshimit javor mes çdo dy herëve me të njëjtin interval; null kur nuk ka mjaft për të thënë diçka. */
export function strengthRate(list: readonly Exposure[], today: string): StrengthRate | null {
  const recent = list.filter((entry) => daysBetween(entry.date, today) <= PAIR_DAYS.max)
  const level = Math.max(0, ...recent.filter((entry) => daysBetween(entry.date, today) <= LEVEL_DAYS).map((entry) => entry.e1rmKg))
  if (level === 0) return null
  const slopes: number[] = []
  let [first, last] = ['9999', '']
  recent.forEach((from, index) => {
    for (const to of recent.slice(index + 1)) {
      const days = daysBetween(from.date, to.date)
      if (!from.rangeKey || from.rangeKey !== to.rangeKey || days < PAIR_DAYS.min) continue
      slopes.push((Math.log(to.e1rmKg / from.e1rmKg) / days) * 7)
      if (from.date < first) first = from.date
      if (to.date > last) last = to.date
    }
  })
  if (slopes.length < MIN_PAIRS || daysBetween(first, last) < MIN_SPAN_DAYS) return null
  return { kgPerWeek: level * (Math.exp(median(slopes)) - 1), levelKg: level, climbing: climbing(lastWeeks(recent)) }
}

export type GoalOutlook =
  /** Dita kur ritmi e arrin, dhe a është pas datës që zgjodhi përdoruesi. */
  | { kind: 'date'; date: string; late: boolean }
  /** 1RM-ja e tanishme mjafton: mbetet vetëm ta provojë. */
  | { kind: 'ready' }
  | { kind: 'flat' }
  /** Më shumë se një vit. */
  | { kind: 'far' }
  | { kind: 'unknown' }

const FAR_WEEKS = 52

export function goalOutlook({ goalE1rmKg, by, rate, today }: { goalE1rmKg: number; by: string; rate: StrengthRate | null; today: string }): GoalOutlook {
  if (rate === null) return { kind: 'unknown' }
  if (rate.levelKg >= goalE1rmKg) return { kind: 'ready' }
  // Pas një pushimi krahasimet e gjata tregojnë rënie, ndërsa forca po kthehet: "nuk është rritur" do të ishte e pavërtetë.
  if (rate.kgPerWeek <= 0) return { kind: rate.climbing ? 'unknown' : 'flat' }
  const weeks = (goalE1rmKg - rate.levelKg) / rate.kgPerWeek
  if (weeks > FAR_WEEKS) return { kind: 'far' }
  const date = addDays(today, Math.ceil(weeks * 7))
  return { kind: 'date', date, late: date > by }
}

/** Dritarja e ngecjes, sa herë i duhen dhe sa të përhapura; pas `IDLE_DAYS` pa ushtrimin nuk thuhet gjë. */
const STALL_DAYS = 21
const STALL_TIMES = 3
const STALL_SPAN_DAYS = 14
const IDLE_DAYS = 14
/** Nën 1% është brenda gabimit të vlerësimit (si te pasqyra e fazës, V184c). */
const PROGRESS = 1.01
/** Sa duhet të rritet e njëjta gjë brenda tri javëve që të quhet kthim: një përsëritje më shumë (3%) mjafton. */
const CLIMB = 1.03

/** Herët e tri javëve deri te e fundit. */
const lastWeeks = (list: readonly Exposure[]) => list.filter((entry) => daysBetween(entry.date, list[list.length - 1].date) < STALL_DAYS)

/** Brenda dritares hera e fundit e një intervali është qartë më e mirë se e para: forca po rritet, edhe kur ende nën më të mirën. */
const climbing = (window: readonly Exposure[]) =>
  [...new Set(window.map((entry) => entry.rangeKey))].some((key) => {
    const same = window.filter((entry) => entry.rangeKey === key)
    return key !== '' && same[same.length - 1].e1rmKg >= same[0].e1rmKg * CLIMB
  })

export interface Stall {
  /** Hera e parë e dritares pa përparim. */
  since: string
  sessions: number
}

/** Ngecja (V188): asnjë herë e tri javëve të fundit nuk ishte më e mirë se më e mira me të njëjtin interval para tyre. */
export function stall(list: readonly Exposure[], today: string): Stall | null {
  const latest = list.at(-1)
  if (!latest || daysBetween(latest.date, today) > IDLE_DAYS) return null
  const recent = lastWeeks(list)
  if (recent.length < STALL_TIMES || daysBetween(recent[0].date, latest.date) < STALL_SPAN_DAYS || climbing(recent)) return null
  for (const entry of recent) {
    const before = entry.rangeKey ? list.filter((other) => other.date < recent[0].date && other.rangeKey === entry.rangeKey && daysBetween(other.date, entry.date) <= PAIR_DAYS.max) : []
    // Pa asnjë herë të krahasueshme nuk dihet nëse kjo ishte përparim.
    if (before.length === 0) return null
    if (entry.e1rmKg >= Math.max(...before.map((other) => other.e1rmKg)) * PROGRESS) return null
    if (entry.topKg > Math.max(...before.map((other) => other.topKg))) return null
  }
  return { since: recent[0].date, sessions: recent.length }
}
