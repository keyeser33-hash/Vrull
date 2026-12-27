import { localDate, shiftDate } from '@/lib/calendar'
import { dayWeight } from '@/nutrition/targets'
import type { Weight } from '@/nutrition/weekly-check'
import { roundDown } from '@/program/loads'
import { daysOn, inGap, isMissed, isTrainingDay, type MissedInput } from '@/program/missed-day'
import { KEEPS_WEEK_DAYS, pausedDays } from '@/program/pause'
import { closedProgrammeDates } from '@/program/week-plan'

// Qëllimet e javës (V43, SPEC §0.3c, V2-E2-20), pa UI dhe pa bazë. Java është kalendarike, e hënë–e
// diel, si rripi i Sot. Tri qëllime: stërvitja (seancat e mbyllura kundrejt ditëve të stërvitjes së
// javës), ushqimi (5 ditë nga 7 me të paktën 60% të kalorive të ditës) dhe uji (5 ditë nga 7 me
// objektivin e ditës). Dita rezervë (një për bllok) dhe vargu nuk ruhen: rillogariten nga historia,
// nga java më e vjetër te më e reja, ndaj një seancë e ndryshuar ose e sinkronizuar më vonë i ndreq vetë.

/** Pjesa e kalorive të ditës që e bën ditën të numëruar te ushqimi. */
export const FOOD_SHARE = 0.6
/** Uji numëron ditën kur arrin gjithë objektivin. */
export const WATER_SHARE = 1
/** Ushqimi dhe uji: 5 ditë nga 7. */
export const GOAL_DAYS = 5
/** "Mirë se u ktheve": kaq ditë ose më shumë nga seanca e fundit e mbyllur. */
export const WELCOME_BACK_DAYS = 7
/** "Seanca e parë më e lehtë": pjesa e peshës së javës. */
export const LIGHTER_SHARE = 0.9

const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
/** Ditët nga një datë te tjetra ("2026-11-27" → "2026-12-07" = 10). */
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from)
/** Dita ISO e javës (1 = e hënë ... 7 = e diel); 1 janari 1970 ishte e enjte. */
const isoWeekday = (date: string) => ((((dayNumber(date) + 3) % 7) + 7) % 7) + 1

/** E hëna e javës kalendarike të një date. */
export function mondayOf(date: string): string {
  return shiftDate(date, 1 - isoWeekday(date))
}

/** Shtatë datat e javës, nga e hëna te e diela. */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => shiftDate(monday, index))
}

// --- Stërvitja ---

/** Blloku si çelës i qëllimeve: xhiroja dhe blloku (dita rezervë është një për bllok në çdo xhiro). */
export const blockKey = (run: number, blockId: string) => `${run}:${blockId}`

/** Xhiroja dhe blloku nga çelësi i `blockKey`. */
export function parseBlockKey(key: string): { run: number; blockId: string } {
  const index = key.indexOf(':')
  return { run: Number(key.slice(0, index)), blockId: key.slice(index + 1) }
}

export interface GoalSession {
  id: string
  /** Data e seancës (YYYY-MM-DD), si te rripi i Sot. */
  date: string
  /** Çasti i fillimit ose i mbylljes: radha brenda ditës. */
  at: string
  status: 'completed' | 'skipped' | 'in_progress'
  /** Blloku i programit si çelës (xhiroja dhe blloku, `blockKey`); null kur mungon. */
  block: string | null
  /** Stërvitje e lirë (V231): te javët e programit nuk numërohet te objektivi, por e mban vargun. */
  free?: true
  /** E shtuar pasi kishte mbaruar (importi, V236b): dita është e bërë, por as objektivi as vargu nuk e numërojnë. */
  addedAfter?: true
}

export interface TrainingInput {
  /** Ditët e stërvitjes së profilit, fillimi, datat me seancë dhe ditët e zgjedhura me dorë (V38). */
  days: MissedInput
  sessions: readonly GoalSession[]
  /** Blloku i treguesit së programit; null pa program. */
  pointerBlock: string | null
  /** Dita e ushqimit e hapave të parë: pas mesnate ajo i takon ende javës së djeshme. */
  firstDay?: string | null
  /** Nga kur deri kur vlen programi aktiv (`until` null: ende); null ose pa të, vetëm javët me seancë programi janë të tij. */
  programme?: { from: string | null; until: string | null } | null
}

export interface TrainingWeek {
  monday: string
  /** Ditët e stërvitjes që numërohen: të profilit dhe ato me dorë, nga fillimi (V38). */
  trainingDates: string[]
  /** Objektivi: ditët e stërvitjes, të shumtën sa ditë ka profili (dita e humbur e zhvendosur nuk e rrit). */
  target: number
  /** Seancat e mbyllura të javës; të lirat (V231c) vetëm kur java s'është e një programi. */
  done: number
  /** Stërvitjet e lira që nuk hyjnë te `done`: java është e programit. Mungon pa asnjë. */
  free?: number
  /** Ditët e javës në pauzë (V233): nga tri e lart java nuk e këput vargun. */
  pausedDays: number
  /** Java s'është e një programi (V231c): `done` numëron çdo stërvitje. Mungon te javët e programit. */
  loose?: true
  /** Blloku i javës: i seancës së fundit të saj; pa seancë, i seancës pas saj; pa të, i treguesit. */
  block: string | null
  /** Java mbaroi (sot është pas së dielës së saj). */
  closed: boolean
  /** Dita rezervë që mbuloi javën (vetëm një javë e mbyllur), me ditën e stërvitjes pa seancë. */
  spare: { block: string; date: string | null } | null
  /** Qëllimi u arrit (me ditën rezervë kur u përdor); null kur java s'ka ditë stërvitjeje ose u mbyll me pauzë. */
  met: boolean | null
}

export interface TrainingLedger {
  /** Nga java e parë (e fillimit ose e seancës së parë) te java e `today`, e vjetra e para. */
  weeks: TrainingWeek[]
  /** Blloqet që e përdorën ditën rezervë, me të hënën e javës. */
  spareUsed: Map<string, string>
}

const chronological = (a: GoalSession, b: GoalSession) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)

function weekTraining(input: TrainingInput, ordered: GoalSession[], monday: string) {
  const sunday = shiftDate(monday, 6)
  const { days } = input
  const all = ordered.filter((entry) => entry.date >= monday && entry.date <= sunday)
  // Stërvitja e lirë (V231c) nuk numërohet te "4 nga 4" e një jave programi; pa program aktiv numërohet si çdo tjetër.
  const own = all.filter((entry) => !entry.free)
  const { programme } = input
  const ofProgramme = own.length > 0 || (!!programme && (programme.from === null || programme.from <= sunday) && (programme.until === null || programme.until >= monday))
  const inWeek = ofProgramme ? own : all
  const free = ofProgramme ? all.filter((entry) => entry.free && entry.status === 'completed').length : 0
  // Dita e hapave të parë hyn te java kur atë ditë mbyllet një stërvitje (V143): `done` e numëron, ndaj edhe objektivi.
  const closedOn = new Set(inWeek.filter((entry) => entry.status === 'completed').map((entry) => entry.date))
  const counts = (date: string, input: MissedInput) => (days.startedOn === null || date >= days.startedOn || closedOn.has(date)) && isTrainingDay(input, date)
  const dates = weekDates(monday)
  let trainingDates = dates.filter((date) => counts(date, days))
  // Javë e tëra pa program (V253d): pa objektiv; me stërvitje të lira (V231c) numërohen si ditët e profilit.
  const between = dates.every((date) => inGap(days.gaps, date))
  if (between && trainingDates.length === 0 && closedOn.size > 0) trainingDates = dates.filter((date) => counts(date, { ...days, gaps: undefined }))
  // Java vetëm me stërvitje të lira s'ka bllok, ndaj nuk ia merr ditën rezervë programit që vjen.
  const block = inWeek.length > 0 ? inWeek[inWeek.length - 1].block : (ordered.find((entry) => entry.date > sunday && !entry.free)?.block ?? input.pointerBlock)
  return {
    monday,
    trainingDates,
    target: Math.min(trainingDates.length, daysOn(days, sunday).length),
    between,
    done: inWeek.filter((entry) => entry.status === 'completed').length,
    ...(free > 0 ? { free } : {}),
    pausedDays: days.pauses?.length ? pausedDays(days.pauses, monday, sunday) : 0,
    ...(ofProgramme ? {} : { loose: true as const }),
    block,
    inWeek,
  }
}

/**
 * Javët e stërvitjes nga e para te ajo e `today`, me ditën rezervë: kur java mbyllet një stërvitje
 * më pak se objektivi dhe blloku i saj s'e ka përdorur ende, dita rezervë e plotëson qëllimin. Nuk
 * mbulon dy stërvitje, as një javë pa asnjë seancë të mbyllur, dhe nuk kalon te blloku tjetër. Java e
 * `today` mbetet e hapur (pa ditë rezervë).
 */
export function trainingLedger(input: TrainingInput, today: string): TrainingLedger {
  const ordered = input.sessions.filter((entry) => !entry.addedAfter).sort(chronological)
  const current = mondayOf(today)
  // Java e hapave të parë hyn gjithnjë, edhe kur ata u bënë të dielën (`startedOn` është dita pas tyre): ka përmbledhje.
  const first = [input.firstDay, input.days.startedOn, ordered[0]?.date].filter((date): date is string => !!date).sort()[0]
  const start = first && mondayOf(first) < current ? mondayOf(first) : current
  const spareUsed = new Map<string, string>()
  const weeks: TrainingWeek[] = []
  for (let monday = start; monday <= current; monday = shiftDate(monday, 7)) {
    const { inWeek, between, ...week } = weekTraining(input, ordered, monday)
    const closed = shiftDate(monday, 6) < today
    let met: boolean | null = week.target > 0 ? week.done >= week.target : null
    let spare: TrainingWeek['spare'] = null
    // Pauza (V233c): java me tri ditë pauzë a më shumë kapërcehet, pa ditë rezervë; e arritura numërohet si zakonisht.
    if (closed && met === false && week.pausedDays >= KEEPS_WEEK_DAYS) met = null
    // Mes programeve vargu nuk këputet (V253d).
    if (between && met === false) met = null
    // Vetëm një stërvitje mungon, dhe të paktën një u bë: një javë pa asnjë seancë nuk mbulohet (rishikimi i 0.23).
    if (closed && met === false && week.done > 0 && week.done === week.target - 1 && week.block !== null && !spareUsed.has(week.block)) {
      const trained = new Set(inWeek.filter((entry) => entry.status === 'completed').map((entry) => entry.date))
      spareUsed.set(week.block, monday)
      spare = { block: week.block, date: week.trainingDates.filter((date) => !trained.has(date)).at(-1) ?? null }
      met = true
    }
    weeks.push({ ...week, closed, met, spare })
  }
  return { weeks, spareUsed }
}

/**
 * A e mban java vargun: qëllimi i arritur, ose po aq stërvitje me të lirat (V231c: ato hyjnë te vargu, jo te "4 nga 4").
 * Null pa ditë stërvitjeje.
 */
export const holdsStreak = (week: Pick<TrainingWeek, 'met' | 'done' | 'free' | 'target'>): boolean | null =>
  week.met === false ? week.done + (week.free ?? 0) >= week.target : week.met

/**
 * Vargu te java e dhënë: javët e mbyllura rresht që e mbajnë (`holdsStreak`), plus java e hapur kur
 * e ka arritur qëllimin para të dielës. Një javë pa ditë stërvitjeje, ose me pauzë (V233), nuk e ndërpret.
 */
export function streakAt(weeks: readonly TrainingWeek[], monday: string): number {
  let index = weeks.findIndex((week) => week.monday === monday)
  if (index < 0) return 0
  let streak = 0
  if (!weeks[index].closed) {
    if (holdsStreak(weeks[index])) streak += 1
    index -= 1
  }
  for (; index >= 0; index--) {
    const held = holdsStreak(weeks[index])
    if (held === null) continue
    if (!held) break
    streak += 1
  }
  return streak
}

/** done: seancë e mbyllur; spare: e mbuluar nga dita rezervë; missed: ditë stërvitjeje e kaluar pa seancë (V38). */
export type TrainingDayState = 'done' | 'skipped' | 'spare' | 'missed' | 'planned' | 'rest'

export interface TrainingDay {
  date: string
  /** Ditë stërvitjeje që numërohet te objektivi. */
  training: boolean
  state: TrainingDayState
  /** Seanca e mbyllur e ditës (e fundit, kur janë disa). */
  sessionId: string | null
  /** Te një javë programi, ditë e bërë vetëm me stërvitje të lirë (V261e): java e quan "e lirë". */
  free?: true
}

/**
 * Ditët e një jave për rripin e qëllimeve. Dita e humbur ndjek ditën e ushqimit (V46), si te Sot, dhe
 * vetëm me një program me stërvitje; një ditë stërvitjeje e kaluar pa program është pushim.
 */
export function trainingDays(input: TrainingInput, week: TrainingWeek, options: { foodToday: string; programmeOpen: boolean }): TrainingDay[] {
  const ordered = [...input.sessions].sort(chronological)
  const closed = closedProgrammeDates(ordered, input.days.reopened)
  return weekDates(week.monday).map((date) => {
    const training = week.trainingDates.includes(date)
    const sessions = ordered.filter((entry) => entry.date === date)
    const done = sessions.filter((entry) => entry.status === 'completed').at(-1)
    const state: TrainingDayState = done
      ? 'done'
      : week.spare?.date === date
        ? 'spare'
        : closed.has(date) && sessions.some((entry) => entry.status === 'skipped')
          ? 'skipped'
          : !training
            ? 'rest'
            : !options.programmeOpen
              ? date < options.foodToday
                ? 'rest'
                : 'planned'
              : isMissed(input.days, date, options.foodToday)
                ? 'missed'
                : input.days.programmeFrom && date < input.days.programmeFrom && date < options.foodToday
                  ? 'rest'
                  : 'planned'
    const free = !week.loose && !!done && sessions.every((entry) => entry.free || entry.status !== 'completed')
    return { date, training, state, sessionId: done?.id ?? null, ...(free ? { free: true as const } : {}) }
  })
}

// --- Ushqimi dhe uji ---

export interface IntakeDay {
  date: string
  /** Kaloritë e regjistruara, ose mililitrat e ujit. */
  amount: number
  /** Objektivi i ditës; null kur dita s'ka objektiva (pa peshë). */
  target: number | null
}

/** counted: dita numërohet; missed: ditë e kaluar nën kufi; partial: sot, ende nën kufi; none: pa objektiv. */
export type IntakeDayState = 'counted' | 'missed' | 'partial' | 'upcoming' | 'none'

export interface IntakeDayView extends IntakeDay {
  /** Sa për qind e objektivit ("Sot: 54%"), e rrumbullakuar poshtë: "60%" del vetëm kur dita numërohet (V143); null pa objektiv. */
  percent: number | null
  state: IntakeDayState
}

export interface IntakeGoal {
  /** 5 ditë nga 7. */
  goal: number
  counted: number
  met: boolean
  days: IntakeDayView[]
  /** Sa ditë të javës ka nga nisja e app-it; vetëm te java e parë (V220c), përndryshe 7. */
  window?: number
}

/** Sa për qind e objektivit, gjithmonë poshtë (V143, V221b). */
export const percentOf = (amount: number, target: number) => Math.floor((amount / target) * 100 + 1e-9)

/** "nga N": sa ditë kërkohen, ose pas arritjes sa ditë kishte java (7, te java e parë më pak). */
export const intakeTarget = (goal: Pick<IntakeGoal, 'goal' | 'counted' | 'met' | 'window'>) => (goal.met ? Math.max(goal.window ?? 7, goal.counted) : goal.goal)

/**
 * Qëllimi i ushqimit ose i ujit për shtatë ditët e javës (sipas ditës së ushqimit, V46): një ditë
 * numërohet kur arrin `share` të objektivit të vet. Null kur asnjë ditë s'ka objektiv (pa profil).
 * `start`: dita e ushqimit e hapave të parë; java ku bie ajo kërkon 5 nga 7 vetëm të ditëve që nga ajo (V220c).
 */
export function intakeGoal(days: readonly IntakeDay[], share: number, today: string, start: string | null = null): IntakeGoal | null {
  if (days.every((day) => day.target === null || day.target <= 0)) return null
  const views = days.map((day): IntakeDayView => {
    const target = day.target !== null && day.target > 0 ? day.target : null
    const state: IntakeDayState =
      target !== null && day.amount >= target * share - 1e-9 ? 'counted' : target === null ? 'none' : day.date < today ? 'missed' : day.date === today ? 'partial' : 'upcoming'
    return { ...day, percent: target === null ? null : percentOf(day.amount, target), state }
  })
  const counted = views.filter((day) => day.state === 'counted').length
  const window = start === null ? 0 : days.filter((day) => day.date >= start).length
  const first = window > 0 && window < days.length
  const goal = first ? Math.max(1, Math.round((GOAL_DAYS / 7) * window)) : GOAL_DAYS
  return { goal, counted, met: counted >= goal, days: views, ...(first ? { window } : {}) }
}

export const foodGoal = (days: readonly IntakeDay[], today: string, start: string | null = null) => intakeGoal(days, FOOD_SHARE, today, start)
export const waterGoal = (days: readonly IntakeDay[], today: string, start: string | null = null) => intakeGoal(days, WATER_SHARE, today, start)

// --- Çfarë arrihet ende (V220a) ---

/** done: u arrit; open: edhe `need` brenda javës; lost: s'mjaftojnë ditët; none: java s'e ka këtë qëllim. */
export type GoalReach = { kind: 'done' } | { kind: 'open'; need: number } | { kind: 'lost' } | { kind: 'none' }

/** Ushqimi ose uji: ditët që mbeten janë ato nga dita e ushqimit e sotme që s'janë numëruar ende. */
export function intakeReach(goal: IntakeGoal | null, foodToday: string): GoalReach {
  if (!goal) return { kind: 'none' }
  if (goal.met) return { kind: 'done' }
  const need = goal.goal - goal.counted
  const left = goal.days.filter((day) => day.date >= foodToday && (day.state === 'partial' || day.state === 'upcoming')).length
  return need <= left ? { kind: 'open', need } : { kind: 'lost' }
}

/**
 * Stërvitja: `daysLeft` janë ditët kalendarike deri të dielën, me sotin kur sot s'është mbyllur stërvitje.
 * Kur s'mjaftojnë, dita rezervë mbulon një (si `trainingLedger`: vetëm një, dhe jo një javë pa asnjë seancë).
 */
export function trainingReach({ done, target, daysLeft, spareFree }: { done: number; target: number; daysLeft: number; spareFree: boolean }): GoalReach {
  if (target <= 0) return { kind: 'none' }
  let need = Math.max(0, target - done)
  if (need > daysLeft && spareFree && need - 1 <= daysLeft && done + need - 1 > 0) need -= 1
  if (need > daysLeft) return { kind: 'lost' }
  return need === 0 ? { kind: 'done' } : { kind: 'open', need }
}

/**
 * Hapi i radhës: `next` kur "Java e plotë" arrihet ende, `still` kur jo por diçka arrihet, `over` kur s'ka
 * më asgjë për të kërkuar këtë javë.
 */
export type WeekOutlook = { kind: 'complete' } | { kind: 'over' } | { kind: 'next' | 'still'; training: number; food: number; water: number }

export function weekOutlook(training: GoalReach, food: GoalReach, water: GoalReach): WeekOutlook {
  const all = [training, food, water]
  if (all.every((goal) => goal.kind === 'done')) return { kind: 'complete' }
  if (!all.some((goal) => goal.kind === 'open')) return { kind: 'over' }
  const need = (goal: GoalReach) => (goal.kind === 'open' ? goal.need : 0)
  const reachable = all.every((goal) => goal.kind === 'done' || goal.kind === 'open')
  return { kind: reachable ? 'next' : 'still', training: need(training), food: need(food), water: need(water) }
}

/** Java e plotë: të tre qëllimet; një javë pa objektiva ushqimi dhe uji nuk është e plotë. */
export function completeWeek(training: boolean | null, food: IntakeGoal | null, water: IntakeGoal | null): boolean {
  return training === true && !!food?.met && !!water?.met
}

// --- Mirë se u ktheve ---

/** Ditët pa stërvitje kur janë 7 ose më shumë nga seanca e fundit e mbyllur; përndryshe null. */
export function welcomeBackDays(lastCompleted: string | null, today: string): number | null {
  if (lastCompleted === null) return null
  const days = daysBetween(lastCompleted, today)
  return days >= WELCOME_BACK_DAYS ? days : null
}

/** 90% e peshës së javës, poshtë sipas hapit të pajisjes (si çdo peshë e propozuar, §7); nën një hap mbetet pesha. */
export function lighterWeight(weightKg: number, stepKg: number): number {
  const lighter = roundDown(weightKg * LIGHTER_SHARE, stepKg)
  return lighter > 0 ? lighter : weightKg
}

// --- Përmbledhja e javës ---

/** Ora e së dielës kur vjen përmbledhja ("Java jote është gati"). */
export const WEEK_CARD_HOUR = 20

/** Çasti tjetër kur pamja e javës mund të ndryshojë: e diela në 20:00, përndryshe mesnata. */
export function nextWeekBoundary(now: Date): Date {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour)
  return now.getDay() === 0 && now.getHours() < WEEK_CARD_HOUR ? at(0, WEEK_CARD_HOUR) : at(1, 0)
}

/**
 * Karta "Java jote" te Sot (V43): nga e diela 20:00 deri në fund të së hënës, sipas kalendarit. Kthen të
 * hënën e javës që përmbledh (`weekSummary`), ose null kur karta nuk del.
 */
export function weekCardMonday(now: Date): string | null {
  const today = localDate(now)
  const weekday = isoWeekday(today)
  if (weekday === 7 && now.getHours() >= WEEK_CARD_HOUR) return mondayOf(today)
  if (weekday === 1) return shiftDate(today, -7)
  return null
}

export interface WeekRecordInput {
  exerciseId: string
  e1rmKg: number
  /** Më i miri para seancës së rekordit (`sessionRecords`). */
  previousBestKg: number
}

export interface WeekRecord {
  exerciseId: string
  e1rmKg: number
  /** Kundrejt më të mirit para javës. */
  gainKg: number
}

/**
 * Rekordet e javës nga rekordet e seancave (`sessionRecords`, me radhën e seancave): numri i të gjithave
 * (si te Historiku) dhe tri më të mëdhatë, një për ushtrim, me e1RM-në më të lartë të javës kundrejt
 * më të mirit para javës (ai para rekordit të parë të ushtrimit në javë).
 */
export function weekRecords(records: readonly WeekRecordInput[], limit = 3): { count: number; top: WeekRecord[] } {
  const byExercise = new Map<string, { e1rmKg: number; baseKg: number }>()
  for (const record of records) {
    const entry = byExercise.get(record.exerciseId)
    if (entry) entry.e1rmKg = Math.max(entry.e1rmKg, record.e1rmKg)
    else byExercise.set(record.exerciseId, { e1rmKg: record.e1rmKg, baseKg: record.previousBestKg })
  }
  const top = [...byExercise.entries()]
    // Pa më të mirë para javës s'ka shtesë (0), dhe ushtrimi vjen i fundit.
    .map(([exerciseId, entry]) => ({ exerciseId, e1rmKg: entry.e1rmKg, gainKg: entry.baseKg > 0 ? entry.e1rmKg - entry.baseKg : 0 }))
    .sort((a, b) => b.gainKg - a.gainKg || b.e1rmKg - a.e1rmKg)
    .slice(0, limit)
  return { count: records.length, top }
}

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * Pesha e javës te dritarja 7-ditore që mbyllet te `end` (e diela, ose sot te java e hapur): mesatarja kur
 * ka të paktën 3 matje, përndryshe e fundit e dritares (V221c). Ndryshimi kundrejt dritares 7 ditë më parë.
 */
export function weekWeight(weights: readonly Weight[], end: string): { averageKg: number | null; averaged: boolean; changeKg: number | null } {
  const rows = weights.map((weight) => ({ date: weight.date, weightKg: weight.kg }))
  const at = (date: string) => {
    const found = dayWeight(rows, date)
    return found && found.weighIns > 0 ? found : null
  }
  const now = at(end)
  const before = at(shiftDate(end, -7))
  return { averageKg: now?.kg ?? null, averaged: now?.averaged ?? false, changeKg: now && before ? round2(now.kg - before.kg) : null }
}

/** Mesatarja; null pa vlera. */
export function average(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((total, value) => total + value, 0) / values.length
}
