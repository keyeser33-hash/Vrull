import { setShare, WEEKLY_TARGET } from '@/body/body-map'
import { shiftDate } from '@/lib/calendar'
import { dayOfSet } from '@/program/history-index'
import type { MuscleGroup } from '@/program/muscles'
import { mondayOf } from '@/progress/weekly-goals'

// Setet për muskul ndër javë (V244), pa UI dhe pa bazë: 12 javët e një grupi për fletën, dhe mesatarja javore e çdo
// grupi për pasqyrën e fazës dhe raportin mujor. Numërimi është ai i Trupit: kryesori 1, ndihmësi 0,5, pa ngrohjet.

/** Një javë që shënohet dhe nuk gjykohet. */
export type WeekMark = 'pause' | 'light'

/** Javët e pauzës dhe javët e lehta sipas të hënës (V233, V234); çiftet i jep `calendarMarks` te `data/muscle-weeks.ts`. */
export function weekMarks(marked: Iterable<readonly [string, WeekMark]> = []): ReadonlyMap<string, WeekMark> {
  return new Map(marked)
}

/** Ajo që duhet nga një set; `HistorySet` e plotëson. */
export interface MuscleSet {
  /** Duhet vetëm për mesataren e një faze. */
  sessionId?: string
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

const workSets = (sets: readonly MuscleSet[]): Counted[] => sets.filter((set) => !set.isWarmup).map((set) => ({ date: dayOfSet(set), set }))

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
    // Faza është e stërvitjes së programit: një stërvitje e lirë s'ka bllok dhe nuk e nxjerr javën prej saj (V262b).
    const last = latest.get(monday)
    if (set.blockName && (!last || last.loggedAt <= set.loggedAt)) latest.set(monday, set)
  }
  return mondays.map((monday) => {
    const set = latest.get(monday)
    return {
      monday,
      sets: load.get(monday)!,
      current: monday === current,
      beforeStart: start === null || monday < start,
      mark: marks.get(monday) ?? null,
      phase: set ? { key: set.blockId ?? set.blockName, name: set.blockName, template: set.template ?? null } : null,
    }
  })
}

/** Grupet me të paktën një set në javët që tregon fleta: rreshtat e "Volumi javor". */
export function trainedGroups({ sets, primary, secondary, groups, today }: Muscles & { sets: readonly MuscleSet[]; groups: readonly MuscleGroup[]; today: string }): Set<string> {
  const oldest = shiftDate(mondayOf(today), (1 - WEEKS_SHOWN) * 7)
  const recent = workSets(sets).filter(({ date }) => date >= oldest)
  return new Set(groups.filter((group) => recent.some(({ set }) => setShare(set.exerciseId, group, primary, secondary) > 0)).map((group) => group.id))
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

type Averaged = Muscles & { sets: readonly MuscleSet[]; groups: readonly MuscleGroup[] }

/** Setet e `counted` pjesëtuar me `weeks` javë, nga grupi me më shumë; pa javë, asgjë. */
function perWeek(counted: readonly MuscleSet[], weeks: number, { groups, primary, secondary }: Averaged): MuscleAverage[] {
  if (weeks === 0) return []
  return groups
    .map((group) => ({
      group: group.id,
      sets: Math.round((counted.reduce((total, set) => total + setShare(set.exerciseId, group, primary, secondary), 0) / weeks) * 10) / 10,
    }))
    .filter((entry) => entry.sets > 0)
    .sort((a, b) => b.sets - a.sets)
}

/**
 * Mesatarja javore e muajit nga `first` te `last`, vetëm mbi javë të plota (nga e hëna te e diela). Një javë i takon
 * muajit ku bie e enjtja e saj, ndaj muaji që nis të martën e mban të hënën para tij. Java në vazhdim, javët para
 * stërvitjes së parë (`sets` mban gjithë historinë) dhe ato të shënuara nuk numërohen; pa asnjë javë, asgjë.
 */
export function monthMuscleAverages(input: Averaged & { first: string; last: string; today: string; marks?: ReadonlyMap<string, WeekMark> }): MuscleAverage[] {
  const { sets, first, last, today, marks = weekMarks() } = input
  const work = workSets(sets)
  const oldest = earliest(work)
  if (oldest === null) return []
  const weeks = new Set<string>()
  for (let monday = mondayOf(first); monday <= last; monday = shiftDate(monday, 7)) {
    const thursday = shiftDate(monday, 3)
    if (thursday >= first && thursday <= last && monday >= mondayOf(oldest) && shiftDate(monday, 6) < today && !marks.has(monday)) weeks.add(monday)
  }
  return perWeek(work.filter(({ date }) => weeks.has(mondayOf(date))).map(({ set }) => set), weeks.size, input)
}

/** Një stërvitje e mbyllur e fazës ose e xhiros. */
export interface TrainedSession {
  id: string
  date: string
  /** Java e programit ku bën pjesë, jo java e kalendarit. */
  week: string
  dayId: string
}

/**
 * Mesatarja për javë stërvitjeje (java e programit) e një faze ose xhiroje: java e fundit hyn sapo mbyllet, dhe një
 * fazë që nis në mes të javës nuk humb asgjë. Javët me stërvitje ende pa bërë (`pending`) dalin jashtë kur ka javë të
 * mbyllura; ato me një stërvitje të lehtë (`light`, V234) nuk numërohen, dhe pauza nuk i prek, sepse java e programit
 * vazhdon pas saj. Një javë e përsëritur numërohet sa herë u bë.
 * `sets` kalojnë vetëm nëpër seancat e dhëna.
 */
export function trainingWeekAverages(input: Averaged & { sessions: readonly TrainedSession[]; pending: ReadonlySet<string>; light?: ReadonlySet<string> }): MuscleAverage[] {
  const { sets, sessions, pending, light } = input
  const marked = new Set(sessions.filter((session) => light?.has(session.id)).map((session) => session.week))
  const unmarked = sessions.filter((session) => !marked.has(session.week))
  const whole = unmarked.filter((session) => !pending.has(session.week))
  const counted = whole.length > 0 ? whole : unmarked
  // Sa herë u bë çdo javë: sa herë u bë dita e saj më e përsëritur.
  const done = new Map<string, number>()
  const times = new Map<string, number>()
  for (const { week, dayId } of counted) {
    const count = (done.get(`${week}|${dayId}`) ?? 0) + 1
    done.set(`${week}|${dayId}`, count)
    times.set(week, Math.max(times.get(week) ?? 0, count))
  }
  const ids = new Set(counted.map((session) => session.id))
  const weeks = [...times.values()].reduce((total, count) => total + count, 0)
  return perWeek(workSets(sets.filter((set) => ids.has(set.sessionId!))).map(({ set }) => set), weeks, input)
}
