// Cikli menstrual (V124, SPEC §0.3m): logjika pa UI dhe pa bazë. Faza është vlerësim nga gjatësia mesatare; app-i
// nuk ndryshon stërvitjen sipas saj (dëshmitë janë të dobëta, McNulty et al. 2020, Sports Med).

export interface CycleSpan {
  /** Dita e parë e menstruacioneve, "YYYY-MM-DD". */
  start: string
  /** Dita e fundit, ose null kur nuk është shënuar ende. */
  end: string | null
}

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'unknown'

export const DEFAULT_LENGTH = 28
export const MIN_LENGTH = 21
export const MAX_LENGTH = 45
/** Sa cikle të plota hyjnë te mesatarja. */
export const AVERAGE_OF = 3
/** Menstruacionet pa mbarim të shënuar. */
export const DEFAULT_PERIOD_DAYS = 5
/** Mbarimi mund të jetë deri kaq ditë pas fillimit. */
export const MAX_PERIOD_GAP = 14
/** Mbi gjatësinë mesatare + kaq ditë, faza është e panjohur. */
export const OVERDUE_DAYS = 7
/**
 * Hendeqet mes fillimeve që hyjnë te mesatarja: më pak se 15 ditë është një shënim i gabuar ose i dyfishtë ("Filloi sot"
 * të nesërmen), më shumë se 60 janë muaj pa shënuar. Nën 15 ditë nga fillimi i fundit "Filloi sot" nuk ofrohet.
 */
export const MIN_GAP = 15
export const MAX_GAP = 60
/** Ovulimi: gjatësia − 14, me ±1 ditë. */
const LUTEAL_DAYS = 14

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Data e vlefshme e kalendarit ("YYYY-MM-DD", jo 30 shkurt). */
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}

/** Ditët nga `from` te `to` (e plotë; datat janë ditë kalendarike, jo orë). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

const byStart = (a: CycleSpan, b: CycleSpan) => a.start.localeCompare(b.start)

/**
 * Gjatësia mesatare: hendeqet mes fillimeve të njëpasnjëshme, 3 të fundit të vlefshme (15–60 ditë; cikli që po vazhdon
 * s'ka fund, ndaj nuk hyn); pa asnjë hendek 28; e rrumbullakët dhe e kufizuar 21–45.
 */
export function averageLength(cycles: readonly CycleSpan[]): number {
  const sorted = [...cycles].sort(byStart)
  const gaps: number[] = []
  for (let index = 1; index < sorted.length; index++) gaps.push(daysBetween(sorted[index - 1].start, sorted[index].start))
  const recent = gaps.filter((gap) => gap >= MIN_GAP && gap <= MAX_GAP).slice(-AVERAGE_OF)
  if (recent.length === 0) return DEFAULT_LENGTH
  const mean = recent.reduce((sum, gap) => sum + gap, 0) / recent.length
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(mean)))
}

/** Cikli i fundit që ka nisur deri në `today`, ose null. */
function currentCycle(cycles: readonly CycleSpan[], today: string): CycleSpan | null {
  return [...cycles].sort(byStart).filter((cycle) => cycle.start <= today).pop() ?? null
}

/** Dita e ciklit (dita 1 = fillimi), ose null pa cikël që ka nisur. */
export function cycleDay(cycles: readonly CycleSpan[], today: string): number | null {
  const current = currentCycle(cycles, today)
  return current ? daysBetween(current.start, today) + 1 : null
}

export interface CycleStatus {
  day: number
  phase: CyclePhase
  /** Gjatësia mesatare që u përdor. */
  length: number
}

/** Faza e vlerësuar për një ditë, ose null pa cikël që ka nisur. */
export function cyclePhase(cycles: readonly CycleSpan[], today: string): CycleStatus | null {
  const current = currentCycle(cycles, today)
  if (!current) return null
  const day = daysBetween(current.start, today) + 1
  const length = averageLength(cycles)
  if (day > length + OVERDUE_DAYS) return { day, phase: 'unknown', length }
  const periodDays = current.end ? daysBetween(current.start, current.end) + 1 : DEFAULT_PERIOD_DAYS
  const ovulation = length - LUTEAL_DAYS
  const phase: CyclePhase = day <= periodDays ? 'menstrual' : day < ovulation - 1 ? 'follicular' : day <= ovulation + 1 ? 'ovulation' : 'luteal'
  return { day, phase, length }
}

export type CycleProblem = 'start' | 'end-early' | 'end-late'
export type CycleCheck = { ok: true; value: CycleSpan } | { ok: false; reason: CycleProblem }

/** Fillimi është datë e vlefshme; mbarimi (opsional) 0–14 ditë pas fillimit. */
export function validateCycle(input: CycleSpan): CycleCheck {
  if (!isDate(input.start)) return { ok: false, reason: 'start' }
  if (input.end === null) return { ok: true, value: { start: input.start, end: null } }
  if (!isDate(input.end)) return { ok: false, reason: 'end-early' }
  const gap = daysBetween(input.start, input.end)
  if (gap < 0) return { ok: false, reason: 'end-early' }
  if (gap > MAX_PERIOD_GAP) return { ok: false, reason: 'end-late' }
  return { ok: true, value: { start: input.start, end: input.end } }
}

/** "Filloi sot" ofrohet pa cikle, ose kur fillimi më i ri është të paktën 15 ditë para `today`. */
export function canStartToday(cycles: readonly CycleSpan[], today: string): boolean {
  const last = [...cycles].sort(byStart).pop()
  return !last || daysBetween(last.start, today) >= MIN_GAP
}
