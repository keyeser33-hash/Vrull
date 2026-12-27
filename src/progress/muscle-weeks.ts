import { setShare, WEEKLY_TARGET } from '@/body/body-map'
import { localDay, shiftDate } from '@/lib/calendar'
import type { MuscleGroup } from '@/program/muscles'
import { mondayOf } from '@/progress/weekly-goals'

// Setet për muskul ndër javë (V244), pa UI dhe pa bazë: 12 javët e një grupi për fletën, dhe mesatarja javore e çdo
// grupi për pasqyrën e fazës dhe raportin mujor. Numërimi është ai i Trupit: kryesori 1, ndihmësi 0,5, pa ngrohjet.

/** Një javë që shënohet dhe nuk gjykohet. */
export type WeekMark = 'pause' | 'light'

/**
 * Javët e pauzës dhe javët e lehta sipas të hënës. Bosh derisa të bashkohen modulet e tyre (`data/pause.ts`,
 * `data/light-week.ts`, V233 dhe V234): ata japin çiftet këtu.
 */
export function weekMarks(marked: Iterable<readonly [string, WeekMark]> = []): ReadonlyMap<string, WeekMark> {
  return new Map(marked)
}

/** Ajo që duhet nga një set; `HistorySet` e plotëson. */
export interface MuscleSet {
  exerciseId: string
  isWarmup: boolean
  loggedAt: string
  blockId?: string
  blockName: string
  template?: string | null
}

export interface WeekPhase {
  key: string
  name: string
  template: string | null
}

export interface MuscleWeek {
  monday: string
  sets: number
  /** Java e tanishme: e papërfunduar. */
  current: boolean
  /** Para javës së stërvitjes së parë. */
  beforeStart: boolean
  mark: WeekMark | null
  phase: WeekPhase | null
}

interface Muscles {
  primary: Record<string, string[]>
  secondary: Record<string, string[]>
}

export const WEEKS_SHOWN = 12

interface Counted {
  date: string
  set: MuscleSet
}

const workSets = (sets: readonly MuscleSet[]): Counted[] => sets.filter((set) => !set.isWarmup).map((set) => ({ date: localDay(set.loggedAt), set }))

const earliest = (list: readonly Counted[]) => list.reduce<string | null>((first, entry) => (first === null || entry.date < first ? entry.date : first), null)

export function muscleWeeks({ sets, primary, secondary, group, today, marks = weekMarks() }: Muscles & { sets: readonly MuscleSet[]; group: MuscleGroup; today: string; marks?: ReadonlyMap<string, WeekMark> }): MuscleWeek[] {
  const current = mondayOf(today)
  const mondays = Array.from({ length: WEEKS_SHOWN }, (_, index) => shiftDate(current, (index - WEEKS_SHOWN + 1) * 7))
  const work = workSets(sets)
  const first = earliest(work)
  const start = first === null ? null : mondayOf(first)
  const load = new Map(mondays.map((monday) => [monday, 0]))
  const latest = new Map<string, MuscleSet>()
  for (const { date, set } of work) {
    if (date < mondays[0]) continue
    const monday = mondayOf(date)
    const sum = load.get(monday)
    if (sum === undefined) continue
    load.set(monday, sum + setShare(set.exerciseId, group, primary, secondary))
    const last = latest.get(monday)
    if (!last || last.loggedAt <= set.loggedAt) latest.set(monday, set)
  }
  return mondays.map((monday) => {
    const set = latest.get(monday)
    return {
      monday,
      sets: load.get(monday)!,
      current: monday === current,
      beforeStart: start === null || monday < start,
      mark: marks.get(monday) ?? null,
      phase: set?.blockName ? { key: set.blockId ?? set.blockName, name: set.blockName, template: set.template ?? null } : null,
    }
  })
}

/** Javët që gjykohen (të mbaruara, pas stërvitjes së parë, pa shënim) dhe sa prej tyre ishin nën objektiv. */
export function weeksSummary(weeks: readonly MuscleWeek[]): { below: number; total: number } {
  const judged = weeks.filter((week) => !week.current && !week.beforeStart && week.mark === null)
  return { below: judged.filter((week) => week.sets < WEEKLY_TARGET.min).length, total: judged.length }
}

export interface MuscleAverage {
  group: string
  /** Sete në javë, me një shifër pas presjes. */
  sets: number
}

const dayNumber = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000

/**
 * Mesatarja javore e çdo grupi mes `from` dhe `to`, nga më e madhja. Periudha nis jo më herët se java e stërvitjes së
 * parë (`sets` mban gjithë historinë ose seancat e periudhës), java e papërfunduar del jashtë kur ka ditë para saj, dhe
 * javët e shënuara nuk numërohen. Nën një javë ditësh llogariten si një javë.
 */
export function muscleAverages({
  sets,
  primary,
  secondary,
  groups,
  from,
  to,
  today,
  marks = weekMarks(),
}: Muscles & { sets: readonly MuscleSet[]; groups: readonly MuscleGroup[]; from: string; to: string; today: string; marks?: ReadonlyMap<string, WeekMark> }): MuscleAverage[] {
  const work = workSets(sets)
  const first = earliest(work)
  if (first === null) return []
  const start = [from, mondayOf(first)].sort()[1]
  const current = mondayOf(today)
  const end = to >= current && start < current ? shiftDate(current, -1) : to
  let days = dayNumber(end) - dayNumber(start) + 1
  for (const monday of marks.keys()) {
    const overlap = Math.min(dayNumber(end), dayNumber(monday) + 6) - Math.max(dayNumber(start), dayNumber(monday)) + 1
    days -= Math.max(0, overlap)
  }
  const counted = work.filter(({ date }) => date >= start && date <= end && !marks.has(mondayOf(date)))
  const weeks = Math.max(1, days / 7)
  return groups
    .map((group) => ({
      group: group.id,
      sets: Math.round((counted.reduce((total, { set }) => total + setShare(set.exerciseId, group, primary, secondary), 0) / weeks) * 10) / 10,
    }))
    .filter((entry) => entry.sets > 0)
    .sort((a, b) => b.sets - a.sets)
}
