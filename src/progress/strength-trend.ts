import { e1rm, type HistorySet } from '@/program/loads'
import type { Point } from './metrics'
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

/** "Forca në 28 ditë" (V218b): hera e re nga 28 ditët e fundit, e vjetra 21–42 ditë para saj, më afër 28. */
const CHANGE = { window: 28, min: 21, max: 42, ideal: 28 }

export interface StrengthPair {
  from: Point
  to: Point
}

/**
 * Ndryshimi i 1RM-së së një ushtrimi: hera më e re e dritares që ka një herë me të njëjtin interval dhe RIR mjaft larg
 * para saj. Pa një çift të tillë nuk ka ndryshim: shkalla e përsëritjeve do ta lëvizte numrin pa ndryshim force.
 */
export function pairedChange(list: readonly Exposure[], today: string): StrengthPair | null {
  const recent = list
    .filter((entry) => entry.rangeKey && entry.date <= today && daysBetween(entry.date, today) < CHANGE.window)
    .sort((a, b) => b.date.localeCompare(a.date) || b.e1rmKg - a.e1rmKg)
  const point = ({ date, e1rmKg }: Exposure): Point => ({ date, value: Math.round(e1rmKg * 10) / 10 })
  const distance = (from: Exposure, to: Exposure) => Math.abs(daysBetween(from.date, to.date) - CHANGE.ideal)
  for (const to of recent) {
    const [from] = list
      .filter((entry) => {
        const gap = daysBetween(entry.date, to.date)
        return entry.rangeKey === to.rangeKey && gap >= CHANGE.min && gap <= CHANGE.max
      })
      // Barazim: e vjetra; në të njëjtën ditë, seti më i mirë.
      .sort((a, b) => distance(a, to) - distance(b, to) || a.date.localeCompare(b.date) || b.e1rmKg - a.e1rmKg)
    if (from) return { from: point(from), to: point(to) }
  }
  return null
}

/** Pushimi krahasohet me ritmin e fundit: mediana e kaq pushimeve para tij, dhe sa më i gjatë duhet të jetë. */
const USUAL_GAPS = 4
const BREAK_FACTOR = 1.5
/** Pa asnjë pushim të mëparshëm për të krahasuar. */
const FIRST_BREAK_DAYS = 14

/**
 * Seancat që numërohen te ritmi dhe te ngecja (V187b): jo më të lehtat dhe jo e para pas 7 ditësh pushim, që del me 90% të
 * peshës. Kush stërvitet një herë në javë ka gjithnjë 7 ditë mes seancave: ai është ritmi i tij, jo pushim. Ritmi lexohet nga
 * pushimet e fundit, jo nga e gjithë historia, që kush kalon nga tri herë te një herë në javë të mos mbetet pa të dhëna.
 */
export function countedSessions(sessions: readonly { id: string; date: string }[], lighter: ReadonlySet<string>): Map<string, string> {
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const gaps = ordered.map((session, index) => (index === 0 ? 0 : daysBetween(ordered[index - 1].date, session.date)))
  const isBreak = (index: number) => {
    // Dy stërvitje në një ditë nuk janë një pushim prej zero ditësh.
    const before = gaps.slice(1, index).filter((days) => days > 0).slice(-USUAL_GAPS)
    return gaps[index] >= WELCOME_BACK_DAYS && gaps[index] > (before.length > 0 ? median(before) * BREAK_FACTOR : FIRST_BREAK_DAYS)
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
  /** Pas një pushimi po rritet, edhe kur ritmi i gjatë është zero ose negativ. */
  comingBack: boolean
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
  return { kgPerWeek: level * (Math.exp(median(slopes)) - 1), levelKg: level, comingBack: comingBack(recent) }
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
  if (rate.kgPerWeek <= 0) return { kind: rate.comingBack ? 'unknown' : 'flat' }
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
/**
 * Kthimi pas një pushimi: dritarja nis qartë nën më të mirën e mëparshme (një ose dy përsëritje më pak, 5%, janë luhatje) dhe
 * ngrihet të paktën 2%: një përsëritje më shumë ose hapi i shufrës.
 */
const COMEBACK = { below: 0.94, rise: 1.02 }

/** Herët e tri javëve deri te e fundit. */
const lastWeeks = (list: readonly Exposure[]) => list.filter((entry) => daysBetween(entry.date, list[list.length - 1].date) < STALL_DAYS)

/** Herët para dritares me të njëjtin interval, deri 16 javë larg. */
const sameBefore = (list: readonly Exposure[], window: readonly Exposure[], entry: Exposure) =>
  entry.rangeKey ? list.filter((other) => other.date < window[0].date && other.rangeKey === entry.rangeKey && daysBetween(other.date, entry.date) <= PAIR_DAYS.max) : []

/**
 * Forca po kthehet, ende nën më të mirën. Çdo herë matet kundrejt më të mirës së intervalit të vet para dritares: te shkalla e
 * Shortcut to Size i njëjti interval nuk vjen dy herë brenda tri javëve.
 */
function comingBack(list: readonly Exposure[]): boolean {
  const window = lastWeeks(list)
  const shares = window.flatMap((entry) => {
    const before = sameBefore(list, window, entry)
    return before.length > 0 ? [entry.e1rmKg / Math.max(...before.map((other) => other.e1rmKg))] : []
  })
  return shares.length > 1 && shares[0] < COMEBACK.below && shares[shares.length - 1] >= shares[0] * COMEBACK.rise
}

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
  if (recent.length < STALL_TIMES || daysBetween(recent[0].date, latest.date) < STALL_SPAN_DAYS || comingBack(list)) return null
  for (const entry of recent) {
    const before = sameBefore(list, recent, entry)
    // Pa asnjë herë të krahasueshme nuk dihet nëse kjo ishte përparim.
    if (before.length === 0) return null
    if (entry.e1rmKg >= Math.max(...before.map((other) => other.e1rmKg)) * PROGRESS) return null
    if (entry.topKg > Math.max(...before.map((other) => other.topKg))) return null
  }
  return { since: recent[0].date, sessions: recent.length }
}
