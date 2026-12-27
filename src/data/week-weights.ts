import { templateOf } from './program-template'
import { localDate } from '@/lib/calendar'
import { lightTarget } from '@/program/adapt'
import { basePlan, fitTarget, planSession } from '@/program/engine'
import { capDumbbell } from '@/program/gym'
import { isLightDay } from '@/program/light-week'
import { lastWeight, weightFor, weightStep } from '@/program/loads'
import { type StartBody, type StartWeight, startWeight, strengthSources } from '@/program/start-weight'
import type { ProgramWeek } from '@/program/types'
import { lighterWeight } from '@/progress/weekly-goals'
import {
  acceptAll,
  lightRow,
  postpone,
  type WeekRef,
  type WeekWeightDecision,
  type WeekWeightRow,
  weekToReview,
  weekWeights,
} from '@/progress/week-weights'
import type { LocalStore } from './store'
import { activeProgram, closedWorkouts, type ExerciseRecord, openSession, type TrainingHistory, trainingHistory } from './training'
import { naturalId } from './natural-id'
import { lightenWeights } from '@/readiness/lighter-session'
import { lighterDay, lighterSessions, workoutKey } from './lighter-day'
import { lighterFirstSession } from './welcome-back'
import { adaptedSessions, lightFor, sessionAdapt } from './session-adapt'
import { sessionSwaps } from './session-swap'
import { settingsRow } from './settings-row'
import { readTrainingProfile } from './training-profile'

// Peshat e javës (V23) mbi bazën lokale: propozimi i §7 për javën që shqyrtohet dhe vendimi i
// përdoruesit (pranoi, ndryshoi, la për më vonë), i ruajtur te `week_weights`. Pesha e javës e një
// sloti del vetëm nga këtu (`workoutWeights` për një stërvitje), për çdo ekran (V2-E1-18).

export interface WeekWeightsView {
  programId: string
  run: number
  week: WeekRef
  /** Blloku dhe java; teksti në gjuhën e app-it vjen nga `programWeekLabel`. */
  block: ProgramWeek
  template: string | null
  rows: WeekWeightRow[]
}

/** Peshat e javës që shqyrtohet (ose e javës së dhënë) të programit aktiv. */
export async function weekWeightsView(store: LocalStore, week?: WeekRef): Promise<WeekWeightsView | null> {
  return (await readWeek(store, week))?.view ?? null
}

/** Pamja e peshave të javës, me programin dhe historinë nga u llogarit. */
async function readWeek(store: LocalStore, week?: WeekRef) {
  const loaded = await activeProgram(store)
  if (!loaded) return null
  const sessions = await store.where('workout_sessions', 'program_id', loaded.row.id)
  const target = week ?? weekToReview(loaded.engine, loaded.pointer, closedWorkouts(sessions, loaded.pointer.run))
  const block = loaded.engine.blocks.find((candidate) => candidate.id === target?.blockId)
  if (!target || !block) return null
  const run = loaded.pointer.run
  const [history, saved, open] = await Promise.all([
    trainingHistory(store),
    decisionRows(store, loaded.row.id, run, target),
    openSession(store, loaded.row.id, loaded.pointer),
  ])
  // Seanca më e lehtë (V50) nuk është dështim: pesha e saj e ulur dhe setet më pak nuk e ulin propozimin e
  // peshës së radhës, ndaj setet e saj nuk hyjnë te propozimet (rekordet dhe e1RM-ja e historikut mbeten).
  const lighterIds = await lighterSessions(store)
  // Setet e lehta të një përshtatjeje (V181) nuk e lëvizin peshën e planit të së njëjtit ushtrim; vlejnë vetëm për
  // përshtatjen e radhës (`withTodaySwaps`).
  const adapted = await adaptedSessions(store)
  // Seanca e parë e javës që shqyrtohet, në këtë xhiro: rregulli i progresit lexon vetëm setet para saj.
  const weekStarts = sessions
    .filter((row) => Number(row.run) === run && row.block_id === target.blockId && Number(row.week) === target.week && row.started_at)
    .map((row) => String(row.started_at))
    .sort()
  // Setet e seancës së hapur nuk e lëvizin peshën e javës: seti i dytë i Bench Press nuk e ndryshon
  // atë që Sot dhe Programi thanë për të para seancës. Pas mbylljes hyjnë te historia.
  const closedHistory = history.sets.filter((set) => set.sessionId !== open?.id && !lighterIds.has(set.sessionId))
  const proposalHistory = closedHistory.filter((set) => !adapted.get(set.sessionId)?.has(set.exerciseId))
  const full = weekWeights({
    program: loaded.engine,
    week: target,
    run,
    history: proposalHistory,
    weekStartedAt: weekStarts[0] ?? null,
    now: store.now(),
    overrides: history.overrides,
    steps: history.weightSteps,
    maxDumbbellKg: history.maxDumbbellKg,
    gymKnown: history.gymKnown,
    plates: history.plates,
    bars: history.bars,
    decisions: saved.map(
      (row): WeekWeightDecision => ({
        slotId: String(row.slot_id),
        exerciseId: String(row.exercise_id),
        weightKg: Number(row.weight_kg),
        status: row.status as WeekWeightDecision['status'],
      }),
    ),
  })
  // Java e lehtë (V234): 90% e peshës së javës. Vendimet dhe propozimet mbeten të plota, që java pas saj të vazhdojë prej tyre.
  const { engine } = loaded
  const isLight = (dayId: string) => !!engine.light && isLightDay(engine.light, { ...target, run, dayId })
  const lightened = (row: WeekWeightRow) => lightRow(row, weightStep(engine.exercises[row.exerciseId]?.equipment ?? 'other', history.weightSteps))
  const rows = full.map((row) => (isLight(row.dayId) ? lightened(row) : row))
  const view: WeekWeightsView = {
    programId: loaded.row.id,
    run,
    week: target,
    block: { blockName: block.name, blockWeeks: block.weeks, week: target.week, run },
    template: templateOf(loaded.row),
    rows,
  }
  return { view, loaded, history, open, proposalHistory, closedHistory, isLight, lightened }
}

type WeekRead = NonNullable<Awaited<ReturnType<typeof readWeek>>>

/**
 * "Vetëm sot" (V111): sloti i ndërruar i seancës së hapur merr propozimin e §7 për ushtrimin e ri (e1RM-ja e
 * tij, ose pesha e fundit), ose pa peshë kur s'ka histori ("zgjidh peshën"); një ushtrim pa peshë mbetet pa
 * rresht. Vendimet e javës janë të ushtrimit të programit dhe nuk vlejnë për të (`weekWeights`). Peshat e
 * javës (`weekWeightsView`) mbeten të programit.
 */
async function withTodaySwaps(store: LocalStore, read: WeekRead, rows: WeekWeightRow[]): Promise<WeekWeightRow[]> {
  const { loaded, open } = read
  if (!open) return rows
  const planned = basePlan(loaded.engine, loaded.pointer)
  const lightWeek = read.isLight(planned.dayId) ? new Map(planSession(loaded.engine, loaded.pointer).slots.map((slot) => [slot.slotId, slot])) : null
  const sets = (await store.where('set_logs', 'session_id', open.id)).map((row) => ({
    slotId: (row.slot_id as string | null | undefined) ?? null,
    exerciseId: String(row.exercise_id),
    loggedAt: String(row.logged_at),
  }))
  const swaps = await sessionSwaps(store, { sessionId: open.id, workout: workoutKey(loaded.pointer), planned: planned.slots, sets })
  if (Object.keys(swaps).length === 0) return rows
  // "Përshtate për sot" (V181): pesha propozohet për intervalin e sotëm, jo për 3–5 përsëritjet e programit.
  const adapt = await sessionAdapt(store, { sessionId: open.id, workout: workoutKey(loaded.pointer) })
  return planned.slots.flatMap((slot): WeekWeightRow[] => {
    const exerciseId = swaps[slot.slotId]
    const exercise = exerciseId ? loaded.exercises[exerciseId] : undefined
    if (!exercise) return rows.filter((row) => row.slotId === slot.slotId)
    if (exercise.tracking !== 'weight_reps') return []
    const light = lightFor(adapt, { slotId: slot.slotId, exerciseId })
    // Një ushtrim i lehtësuar nga përshtatja e merr peshën nga intervali i tij i lehtë; java e lehtë nuk e ul përsëri.
    const today = (light && lightWeek?.get(slot.slotId)) || slot
    const planTarget = fitTarget(today.target, exercise.tracking)
    const target = light ? lightTarget(light, planTarget) : planTarget
    const history = light ? read.closedHistory : read.proposalHistory
    const proposal = weightFor({
      exerciseId,
      target,
      exercise,
      history,
      now: store.now(),
      override: read.history.overrides[exerciseId] ?? null,
      steps: read.history.weightSteps,
      maxDumbbellKg: read.history.maxDumbbellKg,
      gymKnown: read.history.gymKnown,
      plates: read.history.plates,
      barKg: read.history.bars?.[exerciseId],
    })
    const row: WeekWeightRow = {
      slotId: slot.slotId,
      dayId: planned.dayId,
      dayNumber: planned.dayNumber,
      exerciseId,
      sets: today.sets,
      target,
      previousKg: lastWeight(history, exerciseId),
      sameRange: true,
      proposal,
      decision: null,
      weightKg: proposal.weightKg,
    }
    return [lightWeek && !light ? read.lightened(row) : row]
  })
}

export interface WorkoutWeight extends WeekWeightRow {
  /**
   * Pesha e javës kur java e lehtë (V234) ose "Seanca e parë më e lehtë" (V43) e ul `weightKg` në 90%; null kur `weightKg` është
   * vetë pesha e javës. Sot e thotë "55 × 12–15 në vend të 62,5".
   */
  weekKg: number | null
  /**
   * Pesha e nisjes (V212) kur app-i s'njeh asnjë peshë për ushtrimin (`weightKg` null). E lexojnë seanca, njoftimi
   * i saj dhe Sot, gjithnjë me emrin "pesha e nisjes"; Programi dhe "Peshat e javës" nuk e tregojnë si propozim.
   */
  start: StartWeight | null
}

/** Pesha e trupit e fundit, gjinia dhe niveli; null pa peshë trupi. */
async function startBody(store: LocalStore): Promise<StartBody | null> {
  const [measurements, settings, profile] = await Promise.all([store.all('body_measurements'), settingsRow(store), readTrainingProfile(store)])
  const latest = measurements
    .filter((row) => row.weight_kg !== null && row.weight_kg !== undefined)
    .reduce<(typeof measurements)[number] | null>((last, row) => (!last || String(row.date) > String(last.date) ? row : last), null)
  if (!latest) return null
  const sex = settings?.sex === 'male' || settings?.sex === 'female' ? settings.sex : null
  return { weightKg: Number(latest.weight_kg), sex, level: profile?.level ?? null }
}

/** Çfarë i duhet peshës së nisjes; stërvitja e lirë (V231) e jep pa program. */
export interface StartRead {
  history: TrainingHistory
  exercises: Record<string, ExerciseRecord>
  openId: string | null
}

/** Shton peshat e nisjes te rreshtat pa asnjë peshë të njohur. */
export async function withStartWeights(store: LocalStore, { history, exercises, openId }: StartRead, rows: Map<string, WorkoutWeight>): Promise<Map<string, WorkoutWeight>> {
  // Një set me peshë jashtë seancës së hapur (edhe i një seance më të lehtë) është peshë e njohur.
  const known = (exerciseId: string) => history.sets.some((set) => set.exerciseId === exerciseId && set.sessionId !== openId && !set.isWarmup && (set.weightKg ?? 0) > 0)
  const unknown = [...rows.values()].filter(
    (row) => row.weightKg === null && row.proposal.basis?.kind === 'choose' && row.target.kind === 'reps' && exercises[row.exerciseId] && !known(row.exerciseId),
  )
  if (unknown.length === 0) return rows
  const sources = strengthSources(history.sets, exercises, store.now())
  const body = await startBody(store)
  for (const row of unknown) {
    const { target } = row
    if (target.kind !== 'reps') continue
    const exercise = exercises[row.exerciseId]
    const start = startWeight({
      exercise,
      target: { min: target.min, max: target.max, rir: target.rir?.min ?? 0 },
      stepKg: weightStep(exercise.equipment, history.weightSteps),
      sources,
      body,
    })
    rows.set(row.slotId, { ...row, start: start && { ...start, weightKg: capDumbbell(start.weightKg, exercise.equipment, history.maxDumbbellKg) } })
  }
  return rows
}

/**
 * Pesha e javës e çdo sloti me peshë të një stërvitjeje (V23, SPEC §7): vendimi te `week_weights`
 * (pranuar, ndryshuar, "Më vonë"), përndryshe propozimi i §7, që për ushtrimin me histori pa e1RM
 * është pesha e fundit (§0.3a). I vetmi lexim i saj për Sot, seancën, Programin dhe njoftimin e
 * seancës (E1-08), sipas slotit. Për stërvitjen e radhës pas 7 ditësh pa seancë ("Mirë se u ktheve",
 * me çelësin të ndezur) pesha është 90% e saj, poshtë sipas hapit të pajisjes, derisa ajo mbyllet; me
 * seancën të hapur ditët dhe çelësi maten në datën e saj.
 */
export async function workoutWeights(store: LocalStore, plan: WeekRef & { dayId: string }): Promise<Map<string, WorkoutWeight>> {
  const read = await readWeek(store, { blockId: plan.blockId, week: plan.week })
  const pointer = read?.loaded.pointer
  const next = !!pointer && !pointer.completed && pointer.blockId === plan.blockId && pointer.week === plan.week && pointer.dayId === plan.dayId
  const dayRows = (read?.view.rows ?? []).filter((row) => row.dayId === plan.dayId)
  const rows = read && next ? await withTodaySwaps(store, read, dayRows) : dayRows
  // Me seancën të hapur vendos data e saj, jo ora: peshat nuk ndryshojnë kur kalon mesnata (rishikimi i 0.23).
  const day = read?.open?.date ? String(read.open.date).slice(0, 10) : localDate(store.now())
  const lighter = next && rows.length > 0 && (await lighterFirstSession(store, day))
  const steps = read?.history.weightSteps ?? {}
  const weights = rows.map((row): WorkoutWeight => {
    const equipment = read?.loaded.exercises[row.exerciseId]?.equipment
    // Java e lehtë është tashmë 90%: "Mirë se u ktheve" nuk e ul përsëri.
    if (row.light) return { ...row, weekKg: row.light.fullKg === row.weightKg ? null : row.light.fullKg, start: null }
    if (!lighter || row.weightKg === null || !equipment) return { ...row, weekKg: null, start: null }
    const weightKg = lighterWeight(row.weightKg, weightStep(equipment, steps))
    return { ...row, weightKg, weekKg: weightKg === row.weightKg ? null : row.weightKg, start: null }
  })
  const started = (map: Map<string, WorkoutWeight>) => (read ? withStartWeights(store, { history: read.history, exercises: read.loaded.exercises, openId: read.open?.id ?? null }, map) : map)
  // "Seanca më e lehtë" (V50): pesha × 0,9 pa RIR, e njëjta rregull si setet (`lighterSlots`); me "Mirë se u ktheve"
  // ose te java e lehtë (V234) pesha është ulur tashmë dhe nuk ulet përsëri. Vlen për stërvitjen e ditës, jo për ditë të tjera të planit.
  if (next && weights.length > 0 && !read.isLight(plan.dayId) && (await lighterDay(store, workoutKey(read.loaded.pointer), read.open ? { startedAt: read.open.started_at as string | null, date: read.open.date as string } : null))) {
    const lightened = lightenWeights(
      weights.map((row) => ({
        sets: row.sets,
        target: row.target,
        weightKg: row.weightKg,
        stepKg: weightStep(read?.loaded.exercises[row.exerciseId]?.equipment ?? 'other', steps),
      })),
      { keepWeight: lighter },
    )
    return started(
      new Map(
        weights.map((row, index): [string, WorkoutWeight] => {
          const weightKg = lightened[index]
          return [row.slotId, { ...row, weightKg, weekKg: weightKg !== row.weightKg && row.weightKg !== null ? (row.weekKg ?? row.weightKg) : row.weekKg }]
        }),
      ),
    )
  }
  return started(new Map(weights.map((row): [string, WorkoutWeight] => [row.slotId, row])))
}

/** Vendimet e ruajtura për një javë të programit, në këtë xhiro. */
async function decisionRows(store: LocalStore, programId: string, run: number, week: WeekRef) {
  return (await store.where('week_weights', 'program_id', programId)).filter(
    (row) => Number(row.run) === run && row.block_id === week.blockId && Number(row.week) === week.week,
  )
}

/**
 * Id-ja e vendimit të një sloti për një javë, nga java dhe sloti (UUID versioni 8 nga SHA-256): dy vendime
 * njëkohësisht, në një telefon ose në dy, ndryshojnë të njëjtin rresht në vend që të krijojnë dy, që indeksi
 * unik i serverit do t'i refuzonte (sinkronizimi do të mbetej me një ndryshim të papranuar).
 */
export function weekWeightId(key: { programId: string; run: number; blockId: string; week: number; slotId: string }): Promise<string> {
  return naturalId(['week_weights', key.programId, key.run, key.blockId, key.week, key.slotId])
}

/** Shkruan vendimet e javës; një slot ka një rresht për javë, që ndryshohet, nuk dyfishohet. */
async function save(store: LocalStore, view: WeekWeightsView, decisions: WeekWeightDecision[]) {
  const existing = await decisionRows(store, view.programId, view.run, view.week)
  for (const decision of decisions) {
    const key = { programId: view.programId, run: view.run, blockId: view.week.blockId, week: view.week.week, slotId: decision.slotId }
    const row = {
      id: existing.find((saved) => saved.slot_id === decision.slotId)?.id ?? (await weekWeightId(key)),
      program_id: view.programId,
      run: view.run,
      block_id: view.week.blockId,
      week: view.week.week,
      slot_id: decision.slotId,
      exercise_id: decision.exerciseId,
      weight_kg: decision.weightKg,
      status: decision.status,
    }
    // Id-ja vjen nga java dhe sloti: një vendim pas fshirjes së të mëparshmit e kthen rreshtin.
    await store.put('week_weights', row, { revive: true })
  }
}

/** "Prano të gjitha": peshat e propozuara bëhen peshat e javës, përveç atyre që përdoruesi ndryshoi. */
export async function acceptWeekWeights(store: LocalStore, week: WeekRef) {
  const view = await weekWeightsView(store, week)
  if (view) await save(store, view, acceptAll(view.rows))
}

/** "Më vonë": java mban peshat e javës së kaluar; propozimi mbetet për t'u pranuar më vonë. */
export async function postponeWeekWeights(store: LocalStore, week: WeekRef) {
  const view = await weekWeightsView(store, week)
  if (view) await save(store, view, postpone(view.rows))
}

/** Pesha e një sloti për javën, e zgjedhur nga përdoruesi. */
export async function changeWeekWeight(store: LocalStore, week: WeekRef, slotId: string, weightKg: number) {
  const view = await weekWeightsView(store, week)
  const row = view?.rows.find((candidate) => candidate.slotId === slotId)
  if (!view || !row) throw new Error('Ushtrimi nuk është në këtë javë.')
  await save(store, view, [{ slotId, exerciseId: row.exerciseId, weightKg, status: 'changed' }])
}
