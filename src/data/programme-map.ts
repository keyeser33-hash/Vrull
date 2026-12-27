import { templateOf } from './program-template'
import { removedIds } from './removed-programs'
import { localDate } from '@/lib/calendar'
import { upcomingDates } from '@/program/week-plan'
import { groupsOf } from '@/program/exercise-catalog'
import { restartBlock } from '@/program/engine'
import { type DayStatus, openOrder } from '@/program/overview'
import { isTechniqueBlock } from '@/program/shortcut-to-size'
import { nextAfter } from '@/program/recommend'
import { isTemplateId, type TemplateId } from '@/program/templates'
import type { SessionPlan } from '@/program/types'
import { targetSummary, type TargetSummary } from '@/progress/history'
import { dayWeight } from '@/nutrition/targets'
import { type MetricKey, type Point } from '@/progress/metrics'
import { bodyChange, type BodyPoint, stageReview, type StageReview, type StageSession } from '@/progress/stage-review'
import { type MuscleAverage, trainingWeekAverages } from '@/progress/muscle-weeks'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { muscleMaps } from './muscle-weeks'
import { lightWeekSessions, readLightWeeks } from './light-week'
import { lighterSessions } from './lighter-day'
import { readMissedInput } from './missed-day'
import { pauseViewOn } from './pause'
import { daySessions } from './session-days'
import { isFinished, trainedOn } from './programme'
import { adaptedSessions } from './session-adapt'
import { type RunComparison, runComparison } from './run-compare'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { programView, type ProgramView, trainingHistory } from './training'
import { recommendInput } from './training-profile'

// Harta e programit (V183), pasqyra e një faze (V184) dhe rezultati i programit (V185), SPEC §0.3aa, mbi bazën lokale.
// Datat e shkuara vijnë nga seancat; ato që vijnë janë parashikim nga ditët e stërvitjes (Q3). Asgjë nuk ruhet.

export interface MapDay {
  dayId: string
  dayNumber: number
  name: string
  status: DayStatus
  /** Data e seancës për ato të bëra, e parashikuar për ato që vijnë; null pa datë. */
  date: string | null
}

export interface MapWeek {
  week: number
  days: MapDay[]
  current: boolean
  finished: boolean
  from: string | null
  to: string | null
  /** Intervalet dhe teknikat e javës. */
  target: TargetSummary
  /** Javë e lehtë (V234): e zgjedhur, ose e bërë ndonjë stërvitje e lehtë. */
  light: boolean
}

export interface MapPhase {
  blockId: string
  name: string
  weeks: MapWeek[]
  state: 'done' | 'current' | 'ahead'
  from: string | null
  to: string | null
  /** Faza ka më shumë se një javë dhe të paktën një stërvitje të bërë: pasqyra e saj ka çfarë të tregojë. */
  hasReview: boolean
}

export interface ProgrammeMap {
  programId: string
  programName: string
  template: string | null
  completed: boolean
  run: number
  /** Java e treguesit dhe javët gjithsej, pa javën e teknikës (V97b); 0 gjatë saj. */
  weekNumber: number
  totalWeeks: number
  phases: MapPhase[]
  /** Pauza që po zgjat sot (V233), me ditën e kthimit; null kur programi ecën (ose pauza nis nesër). */
  pause: { returnsOn: string | null } | null
  /** Pauzë pa datë kthimi, edhe ajo që nis nesër: stërvitjet që vijnë s'kanë data për shkak të saj. */
  openPause: boolean
  /** Dita e stërvitjes së fundit: e parashikuar, ose e vërtetë kur programi mbaroi. */
  endsOn: string | null
  /** Xhirot e mëparshme të këtij programi me stërvitje të bëra, nga e fundit. */
  pastRuns: PastRun[]
  /** Xhirot e mbaruara të programeve të tjera, nga e fundit: programi i ri nuk e fsheh rezultatin e atij para tij. */
  pastProgrammes: PastRun[]
}

export interface PastRun {
  programId: string
  programName: string
  template: string | null
  run: number
  /** Data e stërvitjes së parë dhe e së fundit. */
  from: string
  to: string
}

const dateOf = (row: LocalRow) => String(row.date ?? '').slice(0, 10)
const keyOf = (blockId: string, week: number, dayId: string) => `${blockId}|${week}|${dayId}`

/** Intervalet dhe teknikat e një jave, nga planet e ditëve të saj. */
function weekTarget(plans: SessionPlan[], view: ProgramView): TargetSummary {
  // Ushtrimi kryesor është i pari i ditës së parë, si te faqja e programit (`blockOutline`, V271c).
  const lead = plans.map((plan) => plan.slots[0]?.target).find((target) => target?.kind === 'reps' && target.min > 0)
  return targetSummary(
    plans.flatMap((plan) =>
      plan.slots.map((slot) => ({ target: slot.target, technique: slot.technique, groupId: groupsOf((view.exercises[slot.exerciseId]?.primary ?? []).slice(0, 1))[0] ?? null })),
    ),
    lead,
  )
}

/** Çdo xhiro e mbaruar me stërvitje të bëra, e çdo programi që ekziston ende, nga e fundit. */
async function finishedRuns(store: LocalStore): Promise<PastRun[]> {
  const [sessions, programs, states, [settings]] = await Promise.all([store.all('workout_sessions'), store.all('programs'), store.all('program_state'), store.all('user_settings')])
  // Një program i fshirë (V253b) del edhe nga "Programe të mbaruara".
  const removed = removedIds(settings)
  const names = new Map(programs.filter((row) => !removed.has(row.id)).map((row) => [row.id, String(row.name)]))
  const templates = new Map(programs.map((row) => [row.id, templateOf(row)]))
  const pointers = new Map(states.map((row) => [String(row.program_id), { run: Number(row.run ?? 1), completed: Boolean(row.completed_at) }]))
  const runs = new Map<string, PastRun>()
  for (const session of sessions) {
    if (session.status !== 'completed') continue
    const programId = String(session.program_id)
    const [programName, pointer, run, date] = [names.get(programId), pointers.get(programId), Number(session.run ?? 1), dateOf(session)]
    if (!programName || !pointer || !(run < pointer.run || (run === pointer.run && pointer.completed))) continue
    const known = runs.get(`${programId}|${run}`)
    runs.set(`${programId}|${run}`, { programId, programName, template: templates.get(programId) ?? null, run, from: known && known.from < date ? known.from : date, to: known && known.to > date ? known.to : date })
  }
  return [...runs.values()].sort((a, b) => b.to.localeCompare(a.to) || b.run - a.run)
}

/** I gjithë programi aktiv: fazat me javët, ditët, datat dhe intervalet; null pa program. */
export async function programmeMap(store: LocalStore, now: Date): Promise<ProgrammeMap | null> {
  const view = await programView(store)
  if (!view) return null
  const { overview, pointer } = view
  const [sessions, [settings], missed, finished, dayRows, lightWeeks] = await Promise.all([
    store.where('workout_sessions', 'program_id', view.programId),
    store.all('user_settings'),
    readMissedInput(store),
    finishedRuns(store),
    daySessions(store),
    readLightWeeks(store, view.programId),
  ])
  const light = new Set(lightWeeks.filter((entry) => entry.run === pointer.run && entry.days.length > 0).map((entry) => `${entry.blockId}|${entry.week}`))
  const mine = sessions.filter((session) => Number(session.run ?? 1) === pointer.run)
  const doneOn = new Map(mine.filter((session) => session.status === 'completed').map((session) => [keyOf(String(session.block_id), Number(session.week), String(session.day_id)), dateOf(session)]))
  const ahead = pointer.completed ? [] : openOrder(overview)
  const today = localDate(now)
  const paused = pointer.completed ? null : pauseViewOn(missed.pauses ?? [], today)
  const forecast = upcomingDates({
    count: ahead.length,
    today: now,
    trainingDays: (settings?.training_days as number[] | undefined) ?? [],
    dayTypes: missed.dayTypes,
    pauses: missed.pauses,
    trainedToday: trainedOn(dayRows, today, missed.reopened),
  }).map(localDate)
  const expected = new Map(ahead.map((key, index) => [key, forecast[index] ?? null]))

  const weeks = overview.weeks.map((entry, index) => {
    const days = entry.days.map((day): MapDay => {
      const key = keyOf(entry.blockId, entry.week, day.dayId)
      return { dayId: day.dayId, dayNumber: day.dayNumber, name: day.name, status: day.status, date: isFinished(day.status) ? (doneOn.get(key) ?? null) : (expected.get(key) ?? null) }
    })
    const dates = days.flatMap((day) => day.date ?? []).sort()
    return {
      blockId: entry.blockId,
      blockName: entry.blockName,
      week: entry.week,
      days,
      current: !pointer.completed && index === overview.currentWeek,
      finished: days.every((day) => isFinished(day.status)),
      from: dates[0] ?? null,
      to: dates[dates.length - 1] ?? null,
      target: weekTarget(entry.days.map((day) => view.plan(entry.blockId, entry.week, day.dayId)), view),
      light: light.has(`${entry.blockId}|${entry.week}`),
    }
  })
  const phases = [...new Set(weeks.map((week) => week.blockId))].map((blockId): MapPhase => {
    const own = weeks.filter((week) => week.blockId === blockId)
    const dates = own.flatMap((week) => [week.from, week.to]).filter((date): date is string => date !== null)
    return {
      blockId,
      name: own[0].blockName,
      weeks: own,
      state: own.every((week) => week.finished) ? 'done' : own.some((week) => week.current) ? 'current' : 'ahead',
      from: dates[0] ?? null,
      to: dates[dates.length - 1] ?? null,
      hasReview: own.length > 1 && own.some((week) => week.days.some((day) => day.status === 'done')),
    }
  })
  const counted = overview.weeks.filter((entry) => !isTechniqueBlock(entry.blockName))
  return {
    programId: view.programId,
    programName: view.programName,
    template: view.template,
    completed: pointer.completed,
    run: pointer.run,
    weekNumber: counted.indexOf(overview.weeks[overview.currentWeek]) + 1,
    totalWeeks: counted.length,
    phases,
    pause: paused && !paused.planned ? { returnsOn: paused.returnsOn } : null,
    openPause: paused !== null && paused.returnsOn === null,
    endsOn: pointer.completed ? (phases.flatMap((phase) => phase.to ?? []).sort().at(-1) ?? null) : (forecast.length === ahead.length ? (forecast.at(-1) ?? null) : null),
    pastRuns: finished.filter((entry) => entry.programId === view.programId && entry.run < pointer.run),
    pastProgrammes: finished.filter((entry) => entry.programId !== view.programId),
  }
}

/** Matjet që tregon pasqyra, me radhë; krahët dhe kofshët si mesatare e dy anëve. */
const BODY: { key: 'weight' | 'chest' | 'arm' | 'waist' | 'thigh'; metrics: MetricKey[] }[] = [
  { key: 'weight', metrics: ['weight_kg'] },
  { key: 'chest', metrics: ['chest_cm'] },
  { key: 'arm', metrics: ['arm_left_cm', 'arm_right_cm'] },
  { key: 'waist', metrics: ['waist_cm'] },
  { key: 'thigh', metrics: ['thigh_left_cm', 'thigh_right_cm'] },
]

export interface BodyLine {
  key: (typeof BODY)[number]['key']
  from: number
  to: number
  /** 2 kur vlera është mesatarja e të dyja anëve; një anë e matur vetëm një herë nuk krahasohet. */
  sides: number
  /** Vetëm pesha: të dy skajet janë mesatare 7-ditore me të paktën 3 matje (V221c); përndryshe janë matjet vetë. */
  averaged?: boolean
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** Pesha e dy skajeve: mesatarja e Progresit kur të dy e kanë (V221c), përndryshe matjet vetë. */
function weightEnds(points: Point[], first: string, last: string) {
  const found = bodyChange(points, first, last)
  if (!found) return null
  const rows = points.map((point) => ({ date: point.date, weightKg: point.value }))
  const from = dayWeight(rows, found.from.date)!
  const to = dayWeight(rows, found.to.date)!
  const averaged = from.averaged && to.averaged
  return averaged ? { from: { ...found.from, value: from.kg }, to: { ...found.to, value: to.kg }, averaged } : { ...found, averaged }
}

async function bodyLines(store: LocalStore, first: string, last: string): Promise<BodyLine[]> {
  const rows = await store.all('body_measurements')
  return BODY.flatMap(({ key, metrics }) => {
    const changes = metrics.flatMap((metric) => {
      const points: BodyPoint[] = rows
        .flatMap((row) => (row[metric] === null || row[metric] === undefined ? [] : [{ date: dateOf(row), value: Number(row[metric]) }]))
        .sort((a, b) => a.date.localeCompare(b.date))
      // Pesha lëkundet nga dita në ditë: krahasohet mesatarja 7-ditore, si te Progresi.
      return (key === 'weight' ? weightEnds(points as Point[], first, last) : bodyChange(points, first, last)) ?? []
    })
    if (changes.length === 0) return []
    const mean = (values: number[]) => round1(values.reduce((sum, value) => sum + value, 0) / values.length)
    const averaged = changes.some((change) => 'averaged' in change && change.averaged)
    return [{ key, from: mean(changes.map((change) => change.from.value)), to: mean(changes.map((change) => change.to.value)), sides: changes.length, ...(averaged ? { averaged } : {}) }]
  })
}

export interface PhaseReview extends StageReview {
  blockId: string
  name: string
  template: string | null
  weeks: number
  body: BodyLine[]
  /** Sete në javë për muskul (V244). */
  muscles: MuscleAverage[]
  /** E njëjta fazë te xhiroja e mëparshme (V239); null në xhiron e parë. */
  compare: RunComparison | null
  /** Faza tjetër: intervalet e çdo jave dhe ushtrimet që kjo fazë nuk i ka; null te e fundit. */
  next: { blockId: string; name: string; weeks: number; targets: TargetSummary[]; newExercises: string[] } | null
  /** Çdo stërvitje e fazës u bë ose u kapërcye. */
  finished: boolean
  /** Faza mbaroi dhe tjetra nuk ka nisur ende: peshat e javës së saj të parë presin te "Peshat e javës". */
  weightsReady: boolean
}

/** Javët e programit me stërvitje ende pa bërë; asnjë te një xhiro e mbaruar. */
const pendingWeeks = (weeks: ProgramView['overview']['weeks']) => new Set(weeks.filter((week) => !week.days.every((day) => isFinished(day.status))).map((week) => `${week.blockId}|${week.week}`))

async function stageOf(store: LocalStore, rows: LocalRow[], planned: number, pending: ReadonlySet<string>): Promise<(StageReview & { body: BodyLine[]; muscles: MuscleAverage[] }) | null> {
  const [history, lighter, light, adapted, exercises] = await Promise.all([trainingHistory(store), lighterSessions(store), lightWeekSessions(store), adaptedSessions(store), store.all('exercises')])
  const sessions = rows
    .filter((row) => row.status === 'completed' || row.status === 'skipped')
    .map(
      (row): StageSession => ({
        id: row.id,
        date: dateOf(row),
        status: row.status as StageSession['status'],
        startedAt: (row.started_at as string | null) ?? null,
        endedAt: (row.ended_at as string | null) ?? null,
        lighter: lighter.has(row.id),
        light: adapted.get(row.id),
      }),
    )
  const review = stageReview({ sessions, planned, sets: history.sets, names: new Map(exercises.map((row) => [row.id, String(row.name ?? '')])) })
  if (!review) return null
  // Mesatarja për muskul (V244): setet e seancave të kësaj pjese, mbi javët e programit ku u bënë.
  const muscles = trainingWeekAverages({
    sets: history.sets,
    sessions: rows.filter((row) => row.status === 'completed').map((row) => ({ id: row.id, date: dateOf(row), week: `${row.block_id}|${row.week}`, dayId: String(row.day_id) })),
    pending,
    ...muscleMaps(exercises),
    groups: MUSCLE_GROUPS,
    light,
  })
  return { ...review, body: await bodyLines(store, review.first, review.last), muscles }
}

/**
 * Sa stërvitje kishte plani: ato të tanishmet dhe çdo e bërë ose e kapërcyer që programi nuk e ka më. Një ditë e hequr
 * pasi u bë nuk e bën "10 nga 8", dhe as nuk e ndryshon një xhiro të vjetër.
 */
function plannedCount(weeks: ProgramView['overview']['weeks'], rows: LocalRow[]): number {
  const keys = weeks.flatMap((week) => week.days.map((day) => keyOf(week.blockId, week.week, day.dayId)))
  const closed = rows.filter((row) => row.status === 'completed' || row.status === 'skipped').map((row) => keyOf(String(row.block_id), Number(row.week), String(row.day_id)))
  return new Set([...keys, ...closed]).size
}

/**
 * Pasqyra e një faze, e xhiros së tanishme ose e një të mëparshme (`run`, V253g), edhe e një programi që nuk është më
 * aktiv; null kur faza mungon ose nuk ka asnjë stërvitje të bërë.
 */
export async function phaseReview(store: LocalStore, blockId: string, asked: { run?: number } = {}): Promise<PhaseReview | null> {
  const block = await store.get('program_blocks', blockId)
  const view = await programView(store, block ? String(block.program_id) : undefined)
  const run = asked.run ?? view?.pointer.run ?? 1
  const current = run === view?.pointer.run
  const weeks = view?.overview.weeks.filter((week) => week.blockId === blockId) ?? []
  if (!view || weeks.length === 0) return null
  const rows = (await store.where('workout_sessions', 'program_id', view.programId)).filter((row) => Number(row.run ?? 1) === run && String(row.block_id) === blockId)
  const done = !current || view.pointer.completed
  const stage = await stageOf(store, rows, plannedCount(weeks, rows), done ? new Set() : pendingWeeks(weeks))
  if (!stage) return null
  const all = view.overview.weeks
  const after = all[all.indexOf(weeks[weeks.length - 1]) + 1]
  const nextWeeks = current && after ? all.filter((week) => week.blockId === after.blockId) : []
  const plansOf = (week: (typeof all)[number]) => week.days.map((day) => view.plan(week.blockId, week.week, day.dayId))
  const exercisesOf = (week: (typeof all)[number]) => new Set(plansOf(week).flatMap((plan) => plan.slots.map((slot) => slot.exerciseId)))
  const mine = new Set(weeks.flatMap((week) => [...exercisesOf(week)]))
  // Statuset e javëve janë të xhiros së tanishme; një xhiro e kaluar ka mbaruar.
  const finished = !current || weeks.every((week) => week.days.every((day) => isFinished(day.status)))
  return {
    ...stage,
    compare: await runComparison(store, view, run, blockId),
    blockId,
    name: weeks[0].blockName,
    template: view.template,
    weeks: weeks.length,
    finished,
    weightsReady: finished && nextWeeks.length > 0 && nextWeeks[0].days.every((day) => !isFinished(day.status)) && nextWeeks[0].days.some((day) => day.status === 'next'),
    next: current && after
      ? {
          blockId: after.blockId,
          name: after.blockName,
          weeks: nextWeeks.length,
          targets: nextWeeks.map((week) => weekTarget(plansOf(week), view)),
          newExercises: [...exercisesOf(after)].filter((id) => !mine.has(id)).flatMap((id) => view.exercises[id]?.name ?? []),
        }
      : null,
  }
}

export interface ClosedStage {
  /** Mbyllja e fazës, ose e gjithë programit. */
  kind: 'phase' | 'programme'
  blockId: string
  name: string
  template: string | null
}

/**
 * Kur u mbyll stërvitja: kur u shkrua seti i saj i parë, jo ora që mban ("E bëra, po e shënoj" e vendos te një ditë e
 * shkuar); pa sete (kapërcimi), ora e mbylljes. Ndryshimet e mëvonshme te historiku nuk e lëvizin.
 */
async function closedAt(store: LocalStore, session: LocalRow): Promise<number> {
  const written = (await store.where('set_logs', 'session_id', session.id)).map((set) => Date.parse(String(set.created_at)))
  return written.length ? Math.min(...written) : Date.parse(String(session.ended_at ?? session.created_at))
}

/** Seanca e mbyllur e fundit e javëve; në orë të njëjtë vendos vendi te programi, që të jetë gjithmonë vetëm një. */
async function lastClosed(store: LocalStore, programId: string, run: number, weeks: ProgramView['overview']['weeks']): Promise<string | null> {
  const places = new Map(weeks.flatMap((week) => week.days.map((day) => [keyOf(week.blockId, week.week, day.dayId), 0] as const)).map(([key], index) => [key, index]))
  const rows = await store.where('workout_sessions', 'program_id', programId)
  const closed = await Promise.all(
    rows.flatMap((row) => {
      const place = places.get(keyOf(String(row.block_id), Number(row.week), String(row.day_id)))
      if (place === undefined || Number(row.run ?? 1) !== run || (row.status !== 'completed' && row.status !== 'skipped')) return []
      return [closedAt(store, row).then((at) => ({ id: row.id, at, place }))]
    }),
  )
  return closed.sort((a, b) => b.at - a.at || b.place - a.place || b.id.localeCompare(a.id))[0]?.id ?? null
}

/** Faza (ose programi) që mbylli kjo seancë, për ekranin e mbylljes; null kur seanca nuk është e fundit e saj. */
export async function closedStage(store: LocalStore, sessionId: string): Promise<ClosedStage | null> {
  const [view, session] = await Promise.all([programView(store), store.get('workout_sessions', sessionId)])
  if (!view || !session || session.status !== 'completed' || session.program_id !== view.programId || Number(session.run ?? 1) !== view.pointer.run) return null
  const blockId = String(session.block_id)
  const weeks = view.overview.weeks.filter((week) => week.blockId === blockId)
  if (!weeks.every((week) => week.days.every((day) => isFinished(day.status)))) return null
  const programme = view.pointer.completed && blockId === view.overview.weeks.at(-1)?.blockId
  // Një bllok njëjavor nuk ka pasqyrë, por kur është i fundit (deload) mbyll programin.
  if (!programme && weeks.length < 2) return null
  // Ajo që mbylli e fundit, cilado qoftë (V271a): "Bëje sot këtë" e ndryshon radhën e javës së fundit.
  if ((await lastClosed(store, view.programId, view.pointer.run, weeks)) !== session.id) return null
  return programme ? { kind: 'programme', blockId, name: view.programName, template: view.template } : { kind: 'phase', blockId, name: weeks[0].blockName, template: view.template }
}

/** Blloku hyrës njëjavor që "Rinis programin" e kapërcen (V167b); null kur programi nuk ka një të tillë. */
function introBlock(view: ProgramView): string | null {
  const blocks = [...new Set(view.overview.weeks.map((week) => week.blockId))].map((id, position) => ({ id, position, weeks: view.overview.weeks.filter((week) => week.blockId === id).length }))
  return blocks.length > 0 && restartBlock(blocks) !== blocks[0] ? blocks[0].id : null
}

export interface ProgrammeResult extends StageReview {
  programId: string
  programName: string
  template: string | null
  run: number
  /** Xhiroja mbaroi (treguesi pas stërvitjes së fundit), ose u ndërpre nga një xhiro e re. */
  completed: boolean
  weeks: number
  body: BodyLine[]
  /** Sete në javë për muskul (V244). */
  muscles: MuscleAverage[]
  compare: RunComparison | null
  /** Fazat e xhiros me pasqyrë: më shumë se një javë dhe të paktën një stërvitje e bërë (V253g). */
  phases: { blockId: string; name: string }[]
}

/** Rezultati i një xhiroje: pa numër ajo e treguesit, pa program ai aktiv; null kur nuk ka asnjë stërvitje të bërë. */
export async function programmeResult(store: LocalStore, asked: { programId?: string; run?: number } = {}): Promise<ProgrammeResult | null> {
  const view = await programView(store, asked.programId)
  if (!view) return null
  const run = asked.run ?? view.pointer.run
  const rows = (await store.where('workout_sessions', 'program_id', view.programId)).filter((row) => Number(row.run ?? 1) === run)
  // Blloku hyrës (Java 0, ose një i tillë te një program i vet) numërohet vetëm kur u bë: xhiroja e dytë nis pas tij.
  const used = new Set(rows.map((row) => String(row.block_id)))
  const intro = introBlock(view)
  const weeks = view.overview.weeks.filter((week) => week.blockId !== intro || used.has(week.blockId))
  const completed = run < view.pointer.run || view.pointer.completed
  const stage = await stageOf(store, rows, plannedCount(weeks, rows), completed ? new Set() : pendingWeeks(weeks))
  if (!stage) return null
  return {
    ...stage,
    compare: await runComparison(store, view, run),
    programId: view.programId,
    programName: view.programName,
    template: view.template,
    run,
    completed,
    weeks: view.overview.weeks.filter((week) => !isTechniqueBlock(week.blockName)).length,
    phases: [...new Set(view.overview.weeks.map((week) => week.blockId))].flatMap((blockId) => {
      const own = view.overview.weeks.filter((week) => week.blockId === blockId)
      const trained = rows.some((row) => row.status === 'completed' && String(row.block_id) === blockId)
      return own.length > 1 && trained ? [{ blockId, name: own[0].blockName }] : []
    }),
  }
}

/** Deri në dy programe që i shkojnë përdoruesit pas këtij (V185); bosh pa profil. */
export async function nextProgrammes(store: LocalStore): Promise<TemplateId[]> {
  const [settings] = await store.all('user_settings')
  const program = settings?.active_program_id ? await store.get('programs', String(settings.active_program_id)) : undefined
  const current = isTemplateId(program?.template) ? program.template : program?.source === 'shortcut_to_size' ? 'shortcut_to_size' : null
  const input = await recommendInput(store)
  return input ? nextAfter(input, current) : []
}
