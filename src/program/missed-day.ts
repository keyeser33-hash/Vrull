import type { DayType } from '@/nutrition/targets'
import { isPaused, type PauseSpan } from './pause'

// Dita e humbur (V38, SPEC §13): një ditë stërvitjeje e kaluar pa seancë (as e bërë, as e kapërcyer
// me dorë). Të nesërmen, kur ajo nuk është ditë stërvitjeje dhe përdoruesi nuk ka zgjedhur ende,
// Sot pyet nëse e bën stërvitjen sot. Treguesi i programit nuk lëviz pa seancë. Pa UI dhe pa bazë.

export interface MissedInput {
  /** Data e sotme kur "Bëje sot këtë" pret ende (V266c): një kapërcim i saj nuk e mbyll. */
  reopened?: string | null
  /** Ditët ISO të stërvitjes (1 = e hënë ... 7 = e diel). */
  trainingDays: readonly number[]
  /** Dita e parë që numërohet (hapat e para); null = asnjë ditë e humbur. */
  startedOn: string | null
  /**
   * E nesërmja e nisjes ose e rinisjes së programit aktiv (V214): para saj asnjë ditë nuk është e humbur. Vlen
   * vetëm për ditën e humbur, jo për javët e qëllimeve (`startedOn`).
   */
  programmeFrom?: string | null
  /** Datat me një seancë (e bërë, e kapërcyer ose e hapur). */
  sessionDates: readonly string[]
  /** Datat me një stërvitje të bërë, edhe të lirë: pasi njëra është sot, për djen nuk pyetet (V267c, V275e). */
  trainedDates?: readonly string[]
  /** Llojet e ditëve të zgjedhura me dorë, sipas datës ("Po" e bën sot stërvitje, "Jo" pushim). */
  dayTypes: Readonly<Record<string, DayType>>
  /** Pauzat siç vlejnë (V233): asnjë ditë e tyre nuk është ditë stërvitjeje, edhe kur u zgjodh me dorë. */
  pauses?: readonly PauseSpan[]
  /** Ditët mes dy programeve (V253d): pushim, përveç kur u zgjodhën stërvitje me dorë. */
  gaps?: readonly GapSpan[]
  /** Ditët e stërvitjes që vlenin për datat para `until` (V252, V253c), nga më e vjetra. */
  pastDays?: readonly { until: string; trainingDays?: readonly number[] }[]
}

/** Nga data `from` deri te `until` përfshirë (null: ende) pa program për të ndjekur. */
export interface GapSpan {
  from: string
  until: string | null
}

export const inGap = (gaps: readonly GapSpan[] | undefined, date: string) => !!gaps?.some((gap) => date >= gap.from && (gap.until === null || date <= gap.until))

/** Ditët e stërvitjes që vlenin në një datë. */
export const daysOn = (input: Pick<MissedInput, 'trainingDays' | 'pastDays'>, date: string): readonly number[] =>
  input.pastDays?.find((entry) => date < entry.until && entry.trainingDays)?.trainingDays ?? input.trainingDays

const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay() || 7
const previous = (date: string) => {
  const day = new Date(`${date}T12:00:00`)
  day.setDate(day.getDate() - 1)
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

export function isTrainingDay(input: MissedInput, date: string): boolean {
  if (input.pauses && isPaused(input.pauses, date)) return false
  return (input.dayTypes[date] ?? (!inGap(input.gaps, date) && daysOn(input, date).includes(weekday(date)) ? 'training' : 'rest')) === 'training'
}

/** Një ditë stërvitjeje para sotme, nga fillimi, pa seancë. */
export function isMissed(input: MissedInput, date: string, today: string): boolean {
  if (input.startedOn === null || date < input.startedOn || date >= today) return false
  if (input.programmeFrom && date < input.programmeFrom) return false
  return isTrainingDay(input, date) && !input.sessionDates.includes(date)
}

/**
 * Pyetja e sotme: dje ishte ditë e humbur, sot nuk është ditë stërvitjeje dhe nuk është zgjedhur me
 * dorë. `streak`: sa ditë stërvitjeje rresht janë humbur deri dje (ditët e pushimit nuk e ndërpresin). Në pauzë nuk
 * pyetet (V233).
 */
export function missedYesterday(input: MissedInput, today: string): { date: string; streak: number } | null {
  const yesterday = previous(today)
  if (input.pauses && isPaused(input.pauses, today)) return null
  if (input.trainedDates?.includes(today)) return null
  if (!isMissed(input, yesterday, today) || isTrainingDay(input, today) || input.dayTypes[today] !== undefined) return null
  let streak = 0
  for (let date = yesterday; input.startedOn !== null && date >= input.startedOn; date = previous(date)) {
    if (!isTrainingDay(input, date)) continue
    if (!isMissed(input, date, today)) break
    streak += 1
  }
  return { date: yesterday, streak }
}
