import { storedNumber } from './added-sets'
import { templateOf } from './program-template'
import { muscleLoad } from '@/body/body-map'
import { stepsKgFor, weightUnit } from '@/lib/weight-unit'
import { advance, advanceOpen, basePlan, blockWeekLabel, fitSlot, isLater, openWorkouts, planSession, restart } from '@/program/engine'
import { exerciseBar } from './exercise-bar'
import { gymKnown, parseGym, stepsWithGym } from '@/program/gym'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { programOverview, type ProgramOverview, type SessionMark } from '@/program/overview'
import { HELD_LIBRARY_IDS, type LibraryExercise, libraryTracking, muscleKeys } from '@/program/library'
import { setSlotId } from '@/program/extra-work'
import { checkZone, setsOf } from '@/program/history-index'
import type { HistorySet, LastRun } from '@/program/loads'
import type { WorkedSession } from '@/program/recovery'
import { freeNameOf } from '@/progress/free-name'
import { givenName } from '@/progress/workout-name'
import { sessionVolume } from '@/progress/history'
import { sessionBests, sessionWeightRecords, standingWeightRecords } from '@/progress/records'
import { lastRunOf } from '@/progress/week-weights'
import { SHORTCUT_RENAMES, SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { workoutMinutes } from '@/program/week-plan'
import type {
  ProgramWeek,
  Block,
  Equipment,
  Pointer,
  PlannedSlot,
  Prescription,
  Program,
  ProgressionRule,
  SessionPlan,
  SlotOverride,
  Technique,
  Tracking,
} from '@/program/types'
import { localDate, shiftDate } from '@/lib/calendar'
import { compareText } from '@/lib/compare-text'
import { markProgrammeStart } from './programme-start'
import { keepingSeconds } from './slot-seconds'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { numberOrNull } from '@/lib/number'
import { type CloseSession, type CloseSet, compareVolume, type VolumeComparison, workoutOrdinal } from '@/progress/close-stats'
import { lightenPlan } from '@/readiness/lighter-session'
import { lightWeekSessions, markLightSession, readLightWeeks } from './light-week'
import { lighterDay, lighterSessions, workoutKey } from './lighter-day'
import { historyBuilder } from './history-sets'
import { adaptedSessions, applyAdapt, forgetAdapt, forgetToday, sessionAdapt, type SessionAdapt } from './session-adapt'
import { applyExtras, forgetExtras } from './session-extras'
import { applyOrder, sessionOrder, type SessionOrder } from './session-order'
import { FORGOTTEN_AFTER_HOURS, freeInFront, isAddedAfter, isCancelled, isFree, leftBehind } from './session-days'
import { sessionSwaps, swapToday } from './session-swap'
import { rememberSwap } from './swap-memory'
import { trainingSaved } from './training-saved'
import { keepGap } from './programme-gap'
import { markShortcutCopies } from './shortcut-copies'
import { keepPastTrainingDays } from './targets-profile'
import { isMarked, markRemoved } from './removed-programs'
import { dropTodayPick, runningSession, todayPointer } from './today-pick'

// Programi aktiv, treguesi i radhës dhe stërvitjet, mbi bazën lokale (SPEC §4, §6). Motori i
// programit (src/program) llogarit; ky modul lexon dhe shkruan rreshtat përmes store-it.

export interface ExerciseRecord {
  id: string
  name: string
  equipment: Equipment
  tracking: Tracking
  primary: string[]
  secondary: string[]
  libraryId: string | null
  /** Link-u i YouTube që shtoi përdoruesi (SPEC §12). */
  videoUrl: string | null
  /** Shënimi i përdoruesit për këtë ushtrim (V182): pajisja, kapja, çfarë të mbajë mend. */
  note: string | null
}

export interface Segment {
  weightKg: number | null
  reps: number
}

export interface SetRecord {
  id: string
  slotId: string | null
  exerciseId: string
  setNumber: number
  weightKg: number | null
  reps: number | null
  seconds: number | null
  rir: number | null
  rpe: number | null
  technique: Technique['type']
  segments: Segment[]
  loggedAt: string
  notes: string | null
}

export interface TrainingSnapshot {
  programId: string
  programName: string
  template: string | null
  stateId: string
  pointer: Pointer
  /** E zgjedhur vetëm për sot, jo ajo e radhës (V242). */
  picked?: true
  completed: boolean
  /** "Java 0" ose "Faza 1 · Java 2". */
  label: string
  blocks: Block[]
  plan: SessionPlan
  exercises: Record<string, ExerciseRecord>
  /** Stërvitja e nisur për këtë tregues, nëse ka. */
  session: { id: string; startedAt: string; sets: SetRecord[] } | null
  /** Slotet e ndërruara "Vetëm sot" (V111): slotId → ushtrimi i programit; ushtrimi i sotëm është te `plan`. */
  swaps: Record<string, string>
  /** Ku e gjen "Herën e kaluar" javën e krahasimit te xhiroja e kaluar, sipas ushtrimit (V196); null te xhiroja e parë. */
  lastRun: Record<string, LastRun> | null
  /** Slotet "Jo sot" (V171) me setet e planit; `plan` i ka hequr ose mbyllur. */
  dropped: PlannedSlot[]
  /** Stërvitje e lirë (V231, `free-session.ts`): pa program, me `plan` nga ushtrimet e zgjedhura; fushat e programit bosh. */
  free?: true
}

const byPosition = (a: LocalRow, b: LocalRow) => Number(a.position) - Number(b.position)

export function toExercise(row: LocalRow): ExerciseRecord {
  return {
    id: row.id,
    name: String(row.name),
    equipment: row.equipment as Equipment,
    tracking: (row.tracking as Tracking | undefined) ?? 'weight_reps',
    primary: (row.primary_muscles as string[] | undefined) ?? [],
    secondary: (row.secondary_muscles as string[] | undefined) ?? [],
    libraryId: (row.library_id as string | null | undefined) ?? null,
    videoUrl: (row.video_url as string | null | undefined) ?? null,
    note: (row.notes as string | null | undefined) || null,
  }
}

export function toSet(row: LocalRow): SetRecord {
  return {
    id: row.id,
    slotId: (row.slot_id as string | null | undefined) ?? null,
    exerciseId: String(row.exercise_id),
    setNumber: Number(row.set_number),
    weightKg: numberOrNull(row.weight_kg),
    reps: numberOrNull(row.reps),
    seconds: numberOrNull(row.seconds),
    rir: numberOrNull(row.rir),
    rpe: numberOrNull(row.rpe),
    technique: (row.technique as Technique['type'] | null | undefined) ?? 'none',
    segments: ((row.segments as { weight_kg: number | null; reps: number }[] | null | undefined) ?? []).map((segment) => ({
      weightKg: segment.weight_kg,
      reps: segment.reps,
    })),
    loggedAt: String(row.logged_at),
    notes: (row.notes as string | null | undefined) ?? null,
  }
}

async function settings(store: LocalStore) {
  return (await store.all('user_settings'))[0]
}

/** Krijon Shortcut to Size, ose plotëson atë që ekziston (skeleti i versionit 0.2.0), pa dyfishuar. */
export async function ensureShortcutToSize(store: LocalStore): Promise<LocalRow> {
  const definition = SHORTCUT_TO_SIZE.program
  const existing = (await store.all('programs')).find((program) => program.source === 'shortcut_to_size')
  const program = existing ?? (await store.put('programs', { name: SHORTCUT_TO_SIZE.name, source: 'shortcut_to_size' }))

  let blocks = (await store.where('program_blocks', 'program_id', program.id)).sort(byPosition)
  if (blocks.length === 0) {
    blocks = await store.insertMany(
      'program_blocks',
      definition.blocks.map(({ position, name, weeks }) => ({ program_id: program.id, position, name, weeks })),
    )
  }
  let days = (await store.where('program_days', 'program_id', program.id)).sort(byPosition)
  if (days.length === 0) {
    days = await store.insertMany(
      'program_days',
      definition.days.map(({ position, name }) => ({ program_id: program.id, position, name })),
    )
  }

  const hasSlots = (await store.where('program_slots', 'program_id', program.id)).length > 0
  if (!hasSlots) {
    const exerciseIds = await ensureExercises(store)
    const blockId = new Map(definition.blocks.map((block) => [block.id, blocks[block.position].id]))
    const dayId = new Map(definition.days.map((day) => [day.id, days[day.position].id]))
    const slotRows = await store.insertMany(
      'program_slots',
      definition.slots.map((slot) => ({
        program_id: program.id,
        day_id: dayId.get(slot.dayId),
        position: slot.position,
        exercise_id: exerciseIds.get(slot.exerciseId),
        sets: slot.sets,
        rest_seconds: slot.restSeconds,
      })),
    )
    const slotId = new Map(definition.slots.map((slot, index) => [slot.id, slotRows[index].id]))
    await store.insertMany(
      'slot_prescriptions',
      definition.overrides.map((row) => ({
        program_id: program.id,
        slot_id: slotId.get(row.slotId),
        block_id: row.blockId ? blockId.get(row.blockId) : null,
        week: row.week,
        exercise_id: row.exerciseId ? exerciseIds.get(row.exerciseId) : null,
        sets: row.sets ?? null,
        rest_seconds: row.restSeconds ?? null,
        prescription: row.prescription ?? null,
        technique: row.technique ?? null,
      })),
    )
  }

  const [state] = await store.where('program_state', 'program_id', program.id)
  if (!state) {
    await store.put('program_state', { program_id: program.id, run: 1, block_id: blocks[0].id, week: 1, day_id: days[0].id })
  }
  return program
}

/** Përditësimi nga 0.2.0: Shortcut to Size që ekziston merr slotet; asnjë program i ri nuk krijohet. */
export async function upgradeShortcutToSize(store: LocalStore) {
  await markShortcutCopies(store)
  const existing = (await store.all('programs')).find((program) => program.source === 'shortcut_to_size')
  if (existing) {
    await ensureShortcutToSize(store)
    await renameShortcutExercises(store, existing.id)
  }
}

/**
 * Emrat e ushtrimeve të Shortcut to Size që ndryshuan për të ndjekur PDF-në (V62): programet e krijuara
 * më parë mbajnë emrin e vjetër. Ushtrimi i programit rimërohet në vend (id-ja mbetet, kështu slotet,
 * videot dhe rregullat nuk lëvizin), vetëm kur nuk ka asnjë set të regjistruar, që historiku të mos
 * ndryshojë; një ushtrim i përdoruesit jashtë programit nuk preket, dhe një emër që ekziston nuk dyfishohet.
 */
async function renameShortcutExercises(store: LocalStore, programId: string) {
  const [slots, overrides, exercises] = await Promise.all([
    store.where('program_slots', 'program_id', programId),
    store.where('slot_prescriptions', 'program_id', programId),
    store.all('exercises'),
  ])
  const used = new Set([...slots.map((row) => row.exercise_id), ...overrides.map((row) => row.exercise_id)])
  const names = new Set(exercises.map((row) => String(row.name).toLowerCase()))
  for (const [from, to] of SHORTCUT_RENAMES) {
    if (names.has(to.toLowerCase())) continue
    const row = exercises.find((exercise) => String(exercise.name).toLowerCase() === from.toLowerCase() && used.has(exercise.id))
    if (!row || (await store.where('set_logs', 'exercise_id', row.id)).length > 0) continue
    await store.put('exercises', { id: row.id, name: to })
    names.add(to.toLowerCase())
  }
}

/** Ushtrimet e programit, të krijuara një herë; një ushtrim me të njëjtin emër ripërdoret. */
async function ensureExercises(store: LocalStore) {
  const existing = new Map((await store.all('exercises')).map((row) => [String(row.name).toLowerCase(), row.id]))
  const missing = SHORTCUT_TO_SIZE.exercises.filter((exercise) => !existing.has(exercise.name.toLowerCase()))
  const created = await store.insertMany(
    'exercises',
    missing.map((exercise) => ({
      name: exercise.name,
      library_id: exercise.libraryId,
      equipment: exercise.equipment,
      tracking: exercise.tracking,
      primary_muscles: exercise.primary,
      secondary_muscles: exercise.secondary,
    })),
  )
  created.forEach((row) => existing.set(String(row.name).toLowerCase(), row.id))
  return new Map(SHORTCUT_TO_SIZE.exercises.map((exercise) => [exercise.id, existing.get(exercise.name.toLowerCase())!]))
}

/** Programi si model i motorit (blloqe, ditë, slote, rregulla), edhe pa tregues: për editorin. */
export async function programModel(store: LocalStore, programId: string) {
  const [program, blocks, days, slots, overrides, exerciseRows, [state], light] = await Promise.all([
    store.get('programs', programId),
    store.where('program_blocks', 'program_id', programId),
    store.where('program_days', 'program_id', programId),
    store.where('program_slots', 'program_id', programId),
    store.where('slot_prescriptions', 'program_id', programId),
    store.all('exercises'),
    store.where('program_state', 'program_id', programId),
    readLightWeeks(store, programId),
  ])
  if (!program) return null
  const exercises = Object.fromEntries(exerciseRows.map((row) => [row.id, toExercise(row)]))
  const engine: Program = {
    id: programId,
    blocks: blocks.map((row) => ({ id: row.id, position: Number(row.position), name: String(row.name), weeks: Number(row.weeks) })),
    days: days.map((row) => ({ id: row.id, position: Number(row.position), name: String(row.name) })),
    slots: slots.map((row) => ({
      id: row.id,
      dayId: String(row.day_id),
      position: Number(row.position),
      exerciseId: String(row.exercise_id),
      sets: Number(row.sets),
      restSeconds: Number(row.rest_seconds),
      supersetGroup: numberOrNull(row.superset_group),
    })),
    overrides: overrides.map(
      (row): SlotOverride => ({
        slotId: String(row.slot_id),
        blockId: (row.block_id as string | null) ?? null,
        week: numberOrNull(row.week),
        exerciseId: (row.exercise_id as string | null) ?? null,
        sets: numberOrNull(row.sets),
        restSeconds: numberOrNull(row.rest_seconds),
        prescription: (row.prescription as Prescription | null) ?? null,
        technique: (row.technique as Technique | null) ?? null,
        progression: (row.progression as ProgressionRule | null | undefined) ?? null,
      }),
    ),
    exercises,
    progression: (program.progression as ProgressionRule | null | undefined) ?? null,
    ...(light.length > 0 && { light }),
  }
  return { row: program, state: state as LocalRow | undefined, engine, exercises }
}

/**
 * Treguesi mbi blloqet dhe ditët që ekzistojnë tani: i vetmi vend ku lexohet `block_id`/`week`/`day_id` për planin. Një
 * telefon tjetër (ose një fshirje e ndërprerë) mund ta lërë te një bllok a ditë e fshirë, ose te një javë jashtë bllokut:
 * atëherë blloku i parë me javën 1 (ose java e fundit), dhe dita e parë ende pa seancë të mbyllur atë javë. Lexim pa
 * shkrim; `startWorkout` dhe mbyllja e shkruajnë të saktë. Null kur programi s'ka asnjë bllok ose ditë.
 */
export async function livePointer(
  store: LocalStore,
  state: LocalRow,
  blocks: readonly { id: string; position: number; weeks: number }[],
  days: readonly { id: string; position: number }[],
): Promise<Pointer | null> {
  if (blocks.length === 0 || days.length === 0) return null
  const run = Number(state.run ?? 1)
  const completed = Boolean(state.completed_at)
  const own = blocks.find((block) => block.id === state.block_id)
  const block = own ?? [...blocks].sort((a, b) => a.position - b.position)[0]
  const week = own ? Math.min(Number(state.week), own.weeks) : 1
  const at = { run, blockId: block.id, week, completed }
  const sessions = await store.where('workout_sessions', 'program_id', state.program_id)
  const closed = closedWorkouts(sessions, run)
  if (own && week === Number(state.week) && days.some((day) => day.id === state.day_id)) {
    const here: Pointer = { ...at, dayId: String(state.day_id) }
    // Dy telefona pa internet e lënë treguesin te një stërvitje e bërë: vazhdohet pas saj (V251g). Vetëm "e bërë": te e
    // kapërcyera mund të rrijë me vend një rresht i nisur që "Ktheje" e la (V210).
    const done = closedWorkouts(sessions.filter((row) => row.status === 'completed'), run)
    return !completed && done(here) ? advanceOpen({ blocks, days }, here, closed) : here
  }
  const ordered = [...days].sort((a, b) => a.position - b.position)
  const first: Pointer = { ...at, dayId: ordered[0].id }
  if (completed) return first
  const program = { blocks, days }
  if (own) {
    const open = ordered.find((candidate) => !closed({ ...at, dayId: candidate.id }))
    // Gjithë java u bë ose u kapërcye: vazhdohet pas saj, jo sërish nga dita e parë.
    return open ? { ...at, dayId: open.id } : advanceOpen(program, first, closed)
  }
  // Blloku nuk ekziston më: vazhdohet pas stërvitjes më të largët të mbyllur në këtë xhiro.
  let last: Pointer | null = null
  for (let step = first; !step.completed; step = advance(program, step)) if (closed(step)) last = step
  return last ? advanceOpen(program, last, closed) : first
}

/**
 * `pointer`: stërvitja e sotme, ajo që shohin ekranet: e zgjedhura për sot (V242), përndryshe radha. `queue`: radha e ruajtur
 * e programit, që e lëvizin vetëm mbyllja, kapërcimi dhe "Ktheje".
 */
async function loadProgram(store: LocalStore, programId: string) {
  const model = await programModel(store, programId)
  const state = model?.state
  if (!model || !state) return null
  const queue = await livePointer(store, state, model.engine.blocks, model.engine.days)
  return queue && { ...model, state, queue, pointer: await todayPointer(store, programId, queue, model.engine.days) }
}

/**
 * Programi i ekranit: ai i seancës së hapur me sete (V264c, `runningSession`), përndryshe programi aktiv. Ndryshojnë vetëm
 * kur telefoni tjetër nisi një program ndërsa këtu stërvitej.
 */
async function frontProgramId(store: LocalStore): Promise<string | undefined> {
  const active = (await settings(store))?.active_program_id as string | undefined
  const running = (await runningSession(store))?.program_id as string | undefined
  return running && running !== active && (await store.get('programs', running)) ? running : active
}

/** Programi aktiv si model i motorit, me treguesin; null pa program aktiv. */
export async function activeProgram(store: LocalStore) {
  const programId = await frontProgramId(store)
  if (!programId) return null
  return loadProgram(store, programId)
}

/**
 * Vetëm treguesi i programit aktiv, pa ndërtuar modelin e motorit (ushtrimet, slotet, mbishkrimet): fillimi i
 * stërvitjes nuk i duhet planit, dhe "Po përgatis seancën" nuk pret më leximin e gjithë programit.
 */
async function activePointer(store: LocalStore) {
  const programId = await frontProgramId(store)
  if (!programId) return null
  const [row, [state], blocks, days] = await Promise.all([
    store.get('programs', programId),
    store.where('program_state', 'program_id', programId),
    store.where('program_blocks', 'program_id', programId),
    store.where('program_days', 'program_id', programId),
  ])
  if (!row || !state) return null
  const queue = await livePointer(
    store,
    state,
    blocks.map((block) => ({ id: block.id, position: Number(block.position), weeks: Number(block.weeks) })),
    days.map((day) => ({ id: day.id, position: Number(day.position) })),
  )
  return queue && { row, state, queue, pointer: await todayPointer(store, programId, queue, days) }
}

/** Çelësi i telefonit me seancat e mbyllura vetë, që Sot e tregon një herë (V97a). */
export const AUTO_CLOSED_KEY = 'auto-closed-sessions'

export interface AutoClosed {
  id: string
  date: string
}

const closing = new WeakMap<LocalStore, Promise<void>>()

/**
 * Seancat e harruara të programit aktiv (V97a); e thërrasin Sot kur hapet dhe "Fillo stërvitjen" nga widget-i ose
 * shkurtorja (V193). Dy thirrje njëherësh ndajnë të njëjtën punë, që mbyllja të njoftohet një herë.
 */
export function closeForgottenSessions(store: LocalStore, keep: ReadonlySet<string> = new Set()): Promise<void> {
  const running = closing.get(store)
  if (running) return running
  const work = closeForgotten(store, keep).finally(() => closing.delete(store))
  closing.set(store, work)
  return work
}

const isAt = (session: LocalRow, pointer: Pointer) =>
  session.run === pointer.run && session.block_id === pointer.blockId && session.week === pointer.week && session.day_id === pointer.dayId

/** Koha kur seanca e hapur mbaroi vërtet: seti i fundit; te një e kthyer nga kapërcimi (V210), ora e re e nisjes. */
function endOf(session: LocalRow, lastSet: string) {
  const started = session.started_at ? String(session.started_at) : null
  return started && started > lastSet ? started : lastSet
}

/**
 * Seanca e hapur mbyllet si e bërë me `ended_at` = seti i fundit (jo tani, që kohëzgjatja të mos numërojë orët e
 * harruara), dhe treguesi i programit të saj kalon përpara si te `finishWorkout` kur seanca është ajo e treguesit.
 */
async function closeAsDone(store: LocalStore, session: LocalRow, lastSet: string) {
  const endedAt = endOf(session, lastSet)
  // Lexohet para mbylljes, që një tregues i riparuar të mos e kalojë vetë këtë seancë. Stërvitja e lirë s'ka tregues (V231c).
  const loaded = isFree(session) ? null : await loadProgram(store, String(session.program_id))
  await store.put('workout_sessions', { id: session.id, status: 'completed', ended_at: endedAt })
  if (loaded && !loaded.queue.completed && isAt(session, loaded.queue)) await moveForward(store, loaded, new Date(endedAt))
  // Si te `finishWorkout`: përmbledhja e zemrës (V131) dhe Health Connect (V126) nuk duhet të humbin kur seanca mbyllet vetë.
  trainingSaved({
    kind: 'session',
    sessionId: session.id,
    dayId: session.day_id ? String(session.day_id) : null,
    startedAt: session.started_at ? String(session.started_at) : null,
    endedAt,
  })
}

/**
 * Mbyll si të bërë një seancë të hapur me sete, si te V97a: kur nis një tjetër në vend të saj (V231e). Pa sete, asgjë.
 * E hapur është çdo e pambyllur si e bërë: edhe "e kapërcyera" me sete erdhi nga telefoni tjetër (V264c).
 */
export async function closeOpenSession(store: LocalStore, sessionId: string) {
  const session = await store.get('workout_sessions', sessionId)
  const lastSet = session && session.status !== 'completed' ? await lastSetAt(store, sessionId) : undefined
  if (session && lastSet) await closeAsDone(store, session, lastSet)
}

/**
 * Seanca e harruar (V97a), e çdo programi (edhe ato që versionet e vjetra i linin hapur te programi i lënë): e hapur ku
 * seti i fundit është më i vjetër se 12 orë mbyllet vetë. Një seancë pa sete nuk mbyllet: kapërcimi bëhet vetëm me dorë
 * (§4), dhe "Vazhdo stërvitjen" e rinis orën e saj (`startWorkout`). Niset nga Sot dhe nga widget-i (`closeForgottenSessions`),
 * jo nga leximet e programit, që "E bëra, po e shënoj" dhe sinkronizimi të mos e nisin në mes të punës së tyre.
 */
async function closeForgotten(store: LocalStore, keep: ReadonlySet<string>) {
  const now = store.now()
  const limit = FORGOTTEN_AFTER_HOURS * 3_600_000
  const open = (await store.all('workout_sessions'))
    // Edhe "e kapërcyera": me sete ajo u bë (V264c); pa sete nuk preket më poshtë.
    .filter((row) => row.status !== 'completed')
    .sort((a, b) => String(a.started_at ?? a.created_at).localeCompare(String(b.started_at ?? b.created_at)))
  const closed: AutoClosed[] = []
  for (const session of open) {
    // Ka sete që presin te radha native (V247): nuk është harruar.
    if (keep.has(session.id)) continue
    const lastSet = await lastSetAt(store, session.id)
    if (!lastSet || now.getTime() - new Date(endOf(session, lastSet)).getTime() <= limit) continue
    await closeAsDone(store, session, lastSet)
    closed.push({ id: session.id, date: String(session.date).slice(0, 10) })
  }
  await markFinished(store)
  if (closed.length > 0) {
    const seen = ((await store.readDevice(AUTO_CLOSED_KEY)) as AutoClosed[] | undefined) ?? []
    await store.writeDevice(AUTO_CLOSED_KEY, [...seen, ...closed])
  }
}

/**
 * Dy telefona pa internet e mbaruan programin, por rreshti i treguesit mbeti te një stërvitje e bërë (V251g): `completed_at`
 * shkruhet një herë, që lista e programeve të thotë të njëjtën gjë si Sot. Vetëm kur vetë vendi i treguesit është i mbyllur,
 * jo kur mungojnë blloqe që s'kanë ardhur ende.
 */
async function markFinished(store: LocalStore) {
  const loaded = await activePointer(store)
  if (!loaded?.queue.completed || loaded.state.completed_at) return
  const { state, queue: pointer } = loaded
  const sessions = await store.where('workout_sessions', 'program_id', state.program_id)
  const closed = closedWorkouts(sessions, pointer.run)
  if (!closed({ blockId: String(state.block_id), week: Number(state.week), dayId: String(state.day_id) })) return
  const last = sessions
    .filter((row) => Number(row.run ?? 1) === pointer.run && row.status !== 'in_progress' && row.ended_at)
    .map((row) => String(row.ended_at))
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1)
  await store.put('program_state', { id: state.id, block_id: pointer.blockId, week: pointer.week, day_id: pointer.dayId, completed_at: last ?? store.now().toISOString() })
}

/** Seancat "in_progress" te treguesi i tanishëm, edhe ato bosh të lëna. */
async function pointerSessions(store: LocalStore, programId: string, pointer: Pointer) {
  const here = (await store.where('workout_sessions', 'program_id', programId)).filter(
    (row) => row.run === pointer.run && row.block_id === pointer.blockId && row.week === pointer.week && row.day_id === pointer.dayId,
  )
  // Telefoni tjetër mund ta ketë shënuar "e kapërcyer" seancën që këtu po bëhet (V264c).
  const running = here.some((row) => row.status === 'skipped') ? (await runningSession(store))?.id : undefined
  return here.filter((row) => row.status === 'in_progress' || row.id === running)
}

/** Seanca e hapur e treguesit të tanishëm, nëse ka: ajo me sete, ose një bosh që s'është lënë (`leftBehind`). */
export async function openSession(store: LocalStore, programId: string, pointer: Pointer) {
  const found = await pointerSessions(store, programId, pointer)
  for (const session of found) if (await lastSetAt(store, session.id)) return session
  if (found.length === 0) return undefined
  // Gjithë tabela, nga kujtesa (V195): edhe një stërvitje e lirë e bërë ose e nisur më pas e lë pas një bosh (V231).
  const [sessions, row] = await Promise.all([store.all('workout_sessions'), settings(store)])
  return found.find((session) => !leftBehind(session, sessions, row))
}

/** Vendi i një seance te programi. */
const placeOf = (row: LocalRow) => ({ blockId: (row.block_id as string | null) ?? '', week: Number(row.week), dayId: (row.day_id as string | null) ?? '' })

type LoadedProgram = NonNullable<Awaited<ReturnType<typeof loadProgram>>>

/**
 * Seanca e kapërcyer sot (V210): e xhiros së tanishme, me datën e sotme të kalendarit, për një stërvitje që nuk është
 * sërish e radhës dhe që nuk është bërë; e fundit kur janë disa. Null kur nuk ka.
 */
async function skippedTodayRow(store: LocalStore, { row, engine, pointer, queue }: LoadedProgram): Promise<LocalRow | null> {
  // Një tjetër u zgjodh për sot (V242): ajo është dita, jo kapërcimi.
  if (pointer !== queue) return null
  const today = localDate(store.now())
  const mine = (await store.where('workout_sessions', 'program_id', row.id)).filter((session) => Number(session.run ?? 1) === pointer.run)
  const done = new Set(mine.filter((session) => session.status === 'completed').map((session) => workoutKey(placeOf(session))))
  const skipped = mine
    .filter((session) => {
      if (session.status !== 'skipped' || String(session.date).slice(0, 10) !== today) return false
      const at = placeOf(session)
      const key = workoutKey(at)
      if (done.has(key) || (!pointer.completed && key === workoutKey(pointer))) return false
      return engine.blocks.some((block) => block.id === at.blockId && at.week <= block.weeks) && engine.days.some((day) => day.id === at.dayId)
    })
    .sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at)))
  return skipped.at(-1) ?? null
}

/** Stërvitja e kapërcyer sot, për kartën e Sot me "Ktheje" (V210); null kur nuk ka. */
export async function skippedToday(store: LocalStore): Promise<{ sessionId: string; plan: SessionPlan; template: string | null } | null> {
  const loaded = await activeProgram(store)
  if (!loaded) return null
  const session = await skippedTodayRow(store, loaded)
  if (!session) return null
  return { sessionId: session.id, plan: planSession(loaded.engine, { ...loaded.pointer, ...placeOf(session), completed: false }), template: templateOf(loaded.row) }
}

/**
 * Zgjatja e stërvitjes së programit të bërë sot, që ora e darkës të mos kalojë te ajo që vjen (V267d): sipas planit të
 * saj; e përshtatur (V181), vetëm me setet që u bënë. Null kur sot s'u bë asnjë ose njëra është hapur. Vlen vetëm
 * për sot: ditët e tjera marrin `plannedWorkoutMinutes`.
 */
export async function doneTodayMinutes(store: LocalStore): Promise<number | null> {
  const loaded = await activeProgram(store)
  if (!loaded || (!loaded.pointer.completed && (await openSession(store, loaded.row.id, loaded.pointer)))) return null
  const { engine, row, pointer } = loaded
  const today = localDate(store.now())
  const last = (await store.where('workout_sessions', 'program_id', row.id))
    .filter((session) => session.status === 'completed' && String(session.date).slice(0, 10) === today)
    .sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at)))
    .at(-1)
  if (!last) return null
  const at = placeOf(last)
  if (!engine.blocks.some((block) => block.id === at.blockId && at.week <= block.weeks) || !engine.days.some((day) => day.id === at.dayId)) return null
  let { slots } = planSession(engine, { ...pointer, ...at, completed: false })
  if ((await adaptedSessions(store)).has(last.id)) {
    const sets = await store.where('set_logs', 'session_id', last.id)
    const done = setsBySlot(sets.map((set) => ({ slotId: (set.slot_id as string | null) ?? null })))
    slots = slots.flatMap((slot) => (done.has(slot.slotId) ? [{ ...slot, sets: done.get(slot.slotId)! }] : []))
  }
  return workoutMinutes(slots) || null
}

/**
 * Kohëzgjatja e vlerësuar e stërvitjes së radhës (si "~45 min" te editori), për orën e vaktit pas
 * stërvitjes (V62); null pa program aktiv, pa stërvitje të mbetur ose pa ushtrime. Një stërvitje e përshtatur
 * (V181) zgjat aq sa u përshtat.
 */
export async function plannedWorkoutMinutes(store: LocalStore): Promise<number | null> {
  const loaded = await activeProgram(store)
  if (!loaded) return null
  const session = loaded.pointer.completed ? undefined : await openSession(store, loaded.row.id, loaded.pointer)
  // Pas kapërcimit orët e vakteve të sotme mbeten siç ishin (V210): vlen ende stërvitja e kapërcyer.
  const skipped = session ? null : await skippedTodayRow(store, loaded)
  if (skipped) return workoutMinutes(planSession(loaded.engine, { ...loaded.pointer, ...placeOf(skipped), completed: false }).slots) || null
  if (loaded.pointer.completed) return null
  const adapted = session ? await sessionAdapt(store, { sessionId: session.id, workout: workoutKey(loaded.pointer) }) : null
  const slots = (adapted ? (await trainingSnapshot(store))?.plan.slots : null) ?? planSession(loaded.engine, loaded.pointer).slots
  const minutes = workoutMinutes(slots)
  return minutes > 0 ? minutes : null
}

/** Stërvitja e radhës që pret nga nesër, kur për sot u zgjodh një tjetër (V242); null përndryshe. */
export async function queuedPlan(store: LocalStore): Promise<SessionPlan | null> {
  const loaded = await activeProgram(store)
  return loaded && loaded.pointer !== loaded.queue ? planSession(loaded.engine, loaded.queue) : null
}

/** Aq sa lexohet me një shikim mes dy seteve. */
export const EXERCISE_NOTE_MAX = 200

const NO_ORDER: SessionOrder = { later: [], dropped: [] }

/** Setet e bëra të çdo sloti. */
export function setsBySlot(sets: readonly { slotId: string | null }[]): Map<string, number> {
  const done = new Map<string, number>()
  for (const set of sets) if (set.slotId !== null) done.set(set.slotId, (done.get(set.slotId) ?? 0) + 1)
  return done
}

export interface TodayLayers {
  swaps: Record<string, string>
  lighter: boolean
  adapt: SessionAdapt | null
  order: SessionOrder
  done: ReadonlyMap<string, number>
}

/**
 * Stërvitja e sotme mbi planin e programit, në vendin e vetëm ku vendoset, që Sot, njoftimi i seancës dhe seanca të
 * thonë të njëjtën gjë: "Vetëm sot" (V111), "Seanca më e lehtë" (V50), "Përshtate për sot" (V181), pastaj "Më vonë" dhe
 * "Jo sot" (V171), që setet e mbyllura të numërohen mbi planin e shkurtuar. Pesha: `workoutWeights`. Programi nuk ndryshon.
 */
export function todayPlan(planned: PlannedSlot[], exercises: Record<string, ExerciseRecord>, { swaps: today, lighter, adapt, order, done }: TodayLayers) {
  const swapped = planned.filter((slot) => today[slot.slotId] && exercises[today[slot.slotId]])
  const swaps = Object.fromEntries(swapped.map((slot) => [slot.slotId, slot.exerciseId]))
  const slots = planned.map((slot) => (swaps[slot.slotId] ? { ...slot, exerciseId: today[slot.slotId] } : slot))
  const ordered = applyOrder(applyAdapt(lighter ? lightenPlan(slots) : slots, adapt, done, new Map(planned.map((slot) => [slot.slotId, slot.exerciseId]))), order, done)
  // Synimi ndjek ushtrimin e sotëm (V211): sekonda për ato me kohë, përsëritje për të tjerët.
  const own = new Map(planned.map((slot) => [slot.slotId, slot.exerciseId]))
  const fitted = ordered.slots.map((slot) => (own.get(slot.slotId) === slot.exerciseId ? slot : fitSlot(slot, exercises[slot.exerciseId]?.tracking)))
  return { slots: fitted, swaps, dropped: ordered.dropped }
}

/** Gjithçka që i duhet ekranit Sot dhe seancës: plani i stërvitjes së radhës dhe seanca e nisur. */
export async function trainingSnapshot(store: LocalStore): Promise<TrainingSnapshot | null> {
  const loaded = await activeProgram(store)
  if (!loaded) return null
  const { row, state, engine, pointer, exercises } = loaded
  const planned = planSession(engine, pointer)
  const session = await openSession(store, row.id, pointer)
  const rows = session ? await store.where('set_logs', 'session_id', session.id) : []
  const sets = rows.map(toSet).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const workout = workoutKey(pointer)
  const key = session ? { sessionId: session.id, workout } : null
  const today = todayPlan(planned.slots, exercises, {
    swaps: key ? await sessionSwaps(store, { ...key, planned: planned.slots, sets }) : {},
    // Java e lehtë (V234) ka tashmë më pak sete dhe RIR 3: "Seanca më e lehtë" nuk i ul përsëri.
    lighter: !planned.light && (await lighterDay(store, workout, session ? { startedAt: session.started_at as string | null, date: session.date as string } : null)),
    adapt: key ? await sessionAdapt(store, key) : null,
    order: key ? await sessionOrder(store, key.sessionId, workout) : NO_ORDER,
    done: setsBySlot(sets),
  })
  // Ushtrimet dhe setet e shtuara vetëm për sot (V241), pas planit.
  const extra = key ? await applyExtras(store, key, { ...today, planned: planned.slots, rows, sets, exercises, light: planned.light }) : { slots: today.slots, sets }
  const plan = { ...planned, slots: extra.slots }
  const recipe = new Map(planned.light ? basePlan(engine, pointer).slots.map((slot) => [slot.slotId, slot.target]) : [])
  return {
    programId: row.id,
    programName: String(row.name),
    template: templateOf(row),
    stateId: state.id,
    pointer,
    ...(pointer !== loaded.queue && { picked: true as const }),
    completed: pointer.completed,
    label: blockWeekLabel(plan),
    blocks: engine.blocks,
    plan,
    exercises,
    session: session ? { id: session.id, startedAt: String(session.started_at), sets: extra.sets } : null,
    swaps: today.swaps,
    // Java e lehtë (V234) krahasohet me recetën e javës, jo me RIR 3 të saj.
    lastRun: lastRunOf(engine, pointer, planned.light ? today.slots.map((slot) => ({ ...slot, target: recipe.get(slot.slotId) ?? slot.target })) : today.slots, store.now(), pointer.run > 1 ? (await trainingHistory(store)).sets : []),
    dropped: today.dropped,
  }
}

/**
 * Seanca bosh `open` rinis në `date`: përshtatja (V181) nuk vlen më, dhe puna shtesë (V241) ishte vetëm për ditën e vet. Te
 * e anuluara (edhe nga telefoni tjetër, V251b) bien edhe zgjedhjet me dorë.
 */
async function forgetDay(store: LocalStore, open: LocalRow, pointer: Pointer, date: string) {
  const key = { sessionId: open.id, workout: workoutKey(pointer) }
  await (isCancelled(open) ? forgetToday : forgetAdapt)(store, key)
  if (isCancelled(open) || String(open.date).slice(0, 10) !== date) await forgetExtras(store, key)
}

/** Nis stërvitjen e radhës, ose kthen atë që është nisur. */
export async function startWorkout(store: LocalStore): Promise<string> {
  const loaded = await activePointer(store)
  if (!loaded) throw new Error('Nuk ka program aktiv.')
  const { row, state, pointer, queue } = loaded
  const current = await openSession(store, row.id, pointer)
  const open = current ?? (await pointerSessions(store, row.id, pointer))[0]
  if (open) {
    // E kapërcyera nga telefoni tjetër me sete këtu (V264c) bëhet sërish e hapur.
    if (open.status === 'skipped') await store.put('workout_sessions', { id: open.id, status: 'in_progress', ended_at: null })
    // Një seancë bosh e lënë, ose e nisur para më shumë se 12 orësh (V97a), rinis orën: kohëzgjatja nuk numëron orët e harruara.
    const now = store.now()
    const started = open.started_at ? Date.parse(String(open.started_at)) : NaN
    if ((!current || now.getTime() - started > FORGOTTEN_AFTER_HOURS * 3_600_000) && (await store.where('set_logs', 'session_id', open.id)).length === 0) {
      // E anuluar ose e shtyrë dhe nisur sot: shtyrja bie (V50), si te një seancë e re.
      if (!current) await (await import('./day-choice')).cancelPostponement(store)
      await store.put('workout_sessions', { id: open.id, date: localDate(now), started_at: now.toISOString(), ended_at: null })
      await forgetDay(store, open, pointer, localDate(now))
    }
    await markStarted(store, state, queue, store.now())
    return open.id
  }
  const reopened = await reopenAtPointer(store, row.id, pointer)
  if (reopened) {
    await markStarted(store, state, queue, store.now())
    return reopened
  }
  // Nisja e stërvitjes në një ditë të shtyrë e anulon shtyrjen (V50): nesër nuk ka dy stërvitje.
  await (await import('./day-choice')).cancelPostponement(store)
  const startedAt = store.now()
  const session = await store.put('workout_sessions', {
    program_id: row.id,
    run: pointer.run,
    block_id: pointer.blockId,
    week: pointer.week,
    day_id: pointer.dayId,
    date: localDate(startedAt),
    status: 'in_progress',
    started_at: startedAt.toISOString(),
  })
  await markStarted(store, state, queue, startedAt)
  return session.id
}

/**
 * Seanca e stërvitjes së radhës në një datë të dhënë (kutia e AI-së, V2-E2-14: "dje bëra…"): ajo e nisur,
 * ose një e re me atë datë. Pa program aktiv, null.
 */
export async function sessionForNext(store: LocalStore, date: string): Promise<string | null> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.pointer.completed) return null
  const { row, state, pointer, queue } = loaded
  const current = await openSession(store, row.id, pointer)
  const open = current ?? (await pointerSessions(store, row.id, pointer))[0]
  if (open) {
    // Një seancë bosh e lënë ose e një dite tjetër merr datën e thënë: setet nuk shkojnë te dita e vjetër.
    if ((!current || String(open.date).slice(0, 10) !== date) && (await store.where('set_logs', 'session_id', open.id)).length === 0) {
      await store.put('workout_sessions', { id: open.id, ...freshClock(store, date) })
      await forgetDay(store, open, pointer, date)
    }
    return open.id
  }
  const reopened = await reopenAtPointer(store, row.id, pointer, date)
  if (reopened) return reopened
  const now = store.now()
  const startedAt = date === localDate(now) ? now : new Date(`${date}T12:00:00`)
  const session = await store.put('workout_sessions', {
    program_id: row.id,
    run: pointer.run,
    block_id: pointer.blockId,
    week: pointer.week,
    day_id: pointer.dayId,
    date,
    status: 'in_progress',
    started_at: startedAt.toISOString(),
  })
  await markStarted(store, state, queue, startedAt)
  return session.id
}

/** Me stërvitjen e re: data e nisjes së programit dhe, kur treguesi i ruajtur s'vlen më, vendi i saktë. */
async function markStarted(store: LocalStore, state: LocalRow, pointer: Pointer, startedAt: Date) {
  const stale = state.block_id !== pointer.blockId || Number(state.week) !== pointer.week || state.day_id !== pointer.dayId
  if (state.started_at && !stale) return
  await store.put('program_state', {
    id: state.id,
    ...(state.started_at ? {} : { started_at: startedAt.toISOString() }),
    ...(stale ? { block_id: pointer.blockId, week: pointer.week, day_id: pointer.dayId } : {}),
  })
}

export interface SetInput {
  /** Për të ndryshuar një set të ruajtur (p.sh. për t'i shtuar segmentin e rest-pause). */
  id?: string
  /**
   * Id-ja e një seti të ri, kur ekrani e shfaq para se baza ta ruajë (V58, "Zhbëj"); një set që ekziston
   * për të njëjtin slot dhe numër e mban id-në e vet.
   */
  newId?: string
  sessionId: string
  /** slotId null: ushtrim shtesë jashtë stërvitjes (kutia e AI-së, V2-E2-14), i njohur nga ushtrimi. */
  slot: Pick<PlannedSlot, 'exerciseId' | 'position' | 'planSets'> & { slotId: string | null }
  setNumber: number
  weightKg?: number | null
  reps?: number | null
  seconds?: number | null
  rir?: number | null
  rpe?: number | null
  technique?: Technique['type']
  segments?: Segment[]
  notes?: string | null
  /** Koha e prekjes kur seti ruhet më vonë se ajo (seti nga njoftimi, V2-E1-08); përndryshe tani. */
  loggedAt?: string
}

export async function saveSet(store: LocalStore, input: SetInput) {
  // Vendi i stërvitjes së lirë (V231) nuk është slot i programit: te baza mbetet null, si puna shtesë (V241).
  const slotId = setSlotId(input.slot, input.setNumber)
  // Një set për seancë, slot dhe numër: një prekje e dytë ose një ekran i vonuar e ndryshon, nuk e dyfishon.
  const logged = await store.where('set_logs', 'session_id', input.sessionId)
  const number = storedNumber(logged, input.slot, input.setNumber)
  const existing = input.id
    ? await store.get('set_logs', input.id)
    : logged.find(
        (row) =>
          (row.slot_id ?? null) === slotId &&
          // Pa slot, i njëjti numër mund të jetë te dy vende të ushtrimit (V270a): vendi i dallon.
          (slotId !== null || (row.exercise_id === input.slot.exerciseId && Number(row.position) === input.slot.position)) &&
          Number(row.set_number) === number,
      )
  // Java e lehtë (V234): seti i parë vendos nëse seanca bëhet e lehtë.
  if (logged.length === 0) await markLightSession(store, input.sessionId)
  return toSet(
    await store.put('set_logs', {
      id: existing?.id ?? input.id ?? input.newId,
      session_id: input.sessionId,
      slot_id: slotId,
      exercise_id: input.slot.exerciseId,
      position: input.slot.position,
      set_number: number,
      weight_kg: input.weightKg ?? null,
      reps: input.reps ?? null,
      seconds: input.seconds ?? null,
      rir: input.rir ?? null,
      rpe: input.rpe ?? null,
      technique: input.technique ?? 'none',
      segments:
        input.segments === undefined
          ? (existing?.segments ?? null)
          : input.segments.length
            ? input.segments.map((segment) => ({ weight_kg: segment.weightKg, reps: segment.reps }))
            : null,
      notes: input.notes ?? null,
      logged_at: existing?.logged_at ?? input.loggedAt ?? store.now().toISOString(),
    }),
  )
}

/**
 * "Zhbëj" te seanca (SPEC §0.3g, V58): heq setin e sapo ruajtur me fshirje të butë, që fshirja të arrijë
 * edhe në Supabase; pas një segmenti heq vetëm segmentin, dhe seti pret segmentin përsëri. Rekordet,
 * peshat dhe njoftimi i seancës e rillogarisin vetë nga setet. Një set që s'ekziston nuk prish asgjë.
 */
export async function undoSet(store: LocalStore, id: string, { segment = false }: { segment?: boolean } = {}) {
  const row = await store.get('set_logs', id)
  if (!row) return
  if (segment) await store.put('set_logs', { id, segments: null })
  else await store.remove('set_logs', id)
}

/**
 * Treguesi kalon përpara, te stërvitja e parë që në këtë xhiro nuk është as e bërë, as e kapërcyer (V210); pa asnjë
 * të mbetur programi shënohet "Përfunduar". Seanca që sapo u mbyll shkruhet para se të thirret.
 */
async function moveForward(store: LocalStore, loaded: LoadedProgram, at: Date) {
  const sessions = await store.where('workout_sessions', 'program_id', loaded.row.id)
  const closed = closedWorkouts(sessions, loaded.queue.run)
  // U mbyll një stërvitje tjetër nga ajo e radhës (V242): radha mbetet te e para e pabërë.
  if (!loaded.queue.completed && !closed(loaded.queue)) return
  const next = advanceOpen(loaded.engine, loaded.queue, closed)
  await store.put('program_state', {
    id: loaded.state.id,
    run: next.run,
    block_id: next.blockId,
    week: next.week,
    day_id: next.dayId,
    completed_at: next.completed ? at.toISOString() : null,
  })
}

/** A është mbyllur (bërë a kapërcyer) stërvitja në këtë xhiro. */
export function closedWorkouts(sessions: readonly LocalRow[], run: number): (at: Pick<Pointer, 'blockId' | 'week' | 'dayId'>) => boolean {
  const closed = new Set(
    sessions.filter((row) => Number(row.run ?? 1) === run && (row.status === 'completed' || row.status === 'skipped')).map((row) => workoutKey(placeOf(row))),
  )
  return (at) => closed.has(workoutKey(at))
}

/** Mbyll stërvitjen dhe e çon treguesin te e radha; e lira (V231c) mbyllet pa e lëvizur, edhe pa program aktiv. */
export async function finishWorkout(store: LocalStore, sessionId: string, endedAt?: Date) {
  const session = await store.get('workout_sessions', sessionId)
  // Edhe ajo që telefoni tjetër e shënoi "e kapërcyer" ndërsa këtu stërvitej (V264c).
  if (!session || (session.status !== 'in_progress' && session.status !== 'skipped')) return
  // Pa asnjë set nuk ka çfarë të mbyllet si e bërë (V251b): ajo anulohet ose kapërcehet.
  if (!(await lastSetAt(store, sessionId))) return
  const free = isFree(session)
  // Programi i vetë seancës: telefoni tjetër mund të ketë nisur një tjetër ndërkohë (V264c).
  const loaded = free ? null : await loadProgram(store, String(session.program_id))
  if (!free && !loaded) return
  const at = store.now()
  // "E bëra, po e shënoj" e jep vetë orën (V251a: "Dje" është dje edhe te njoftimi).
  const ended = (endedAt ?? at).toISOString()
  await store.put('workout_sessions', { id: sessionId, status: 'completed', ended_at: ended })
  // Vetëm kur radha është te kjo stërvitje: telefoni tjetër mund ta ketë çuar tashmë përpara (V251g), ose sot u zgjodh një
  // tjetër (V242).
  if (loaded && !loaded.queue.completed && isAt(session, loaded.queue)) await moveForward(store, loaded, at)
  // Health Connect (V126) dhe dëgjuesit e tjerë: pas mbylljes, pa e pritur dhe pa e ndalur atë.
  trainingSaved({
    kind: 'session',
    sessionId,
    dayId: session.day_id ? String(session.day_id) : null,
    startedAt: session.started_at ? String(session.started_at) : null,
    endedAt: ended,
  })
}

/**
 * "Anulo stërvitjen" (V251b): seanca e hapur pa asnjë set lihet. Treguesi nuk lëviz dhe asgjë nuk shënohet e kapërcyer;
 * rreshti nuk fshihet (`isCancelled`), dhe "Fillo stërvitjen" e merr me orë të re.
 */
export async function cancelWorkout(store: LocalStore, sessionId: string): Promise<void> {
  const session = await store.get('workout_sessions', sessionId)
  if (!session || session.status !== 'in_progress' || isFree(session) || (await lastSetAt(store, sessionId))) return
  const started = Date.parse(String(session.started_at))
  const now = store.now()
  await store.put('workout_sessions', { id: sessionId, ended_at: new Date(Math.max(now.getTime(), started || 0)).toISOString() })
  const key = { sessionId, workout: workoutKey(placeOf(session)) }
  await forgetToday(store, key)
  await forgetExtras(store, key)
}

/** Dy prekje të shpejta ndajnë të njëjtën punë: asnjë kapërcim dhe asnjë kthim i dyfishtë (V210). */
function shared<T>(running: WeakMap<LocalStore, Promise<T>>, store: LocalStore, work: () => Promise<T>): Promise<T> {
  const current = running.get(store)
  if (current) return current
  const next = work().finally(() => running.delete(store))
  running.set(store, next)
  return next
}

const skipping = new WeakMap<LocalStore, Promise<void>>()
const restoring = new WeakMap<LocalStore, Promise<boolean>>()

/** "Kapërce këtë stërvitje": vetëm me dorë, kurrë vetvetiu (§4). */
export function skipWorkout(store: LocalStore): Promise<void> {
  return shared(skipping, store, () => skip(store))
}

async function skip(store: LocalStore) {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.pointer.completed) return
  const at = store.now()
  // Edhe një bosh e lënë: ajo mban kapërcimin, pa një rresht të dytë për të njëjtën stërvitje.
  const open = (await openSession(store, loaded.row.id, loaded.pointer)) ?? (await pointerSessions(store, loaded.row.id, loaded.pointer))[0]
  const values = { status: 'skipped', ended_at: at.toISOString() }
  if (open) {
    // Data e një seance pa sete është dita e kapërcimit, që Sot ta tregojë deri në fund të saj (V210).
    const empty = (await store.where('set_logs', 'session_id', open.id)).length === 0
    await store.put('workout_sessions', { id: open.id, ...values, ...(empty ? { date: localDate(at) } : {}) })
  } else {
    const { pointer } = loaded
    await store.put('workout_sessions', {
      program_id: loaded.row.id,
      run: pointer.run,
      block_id: pointer.blockId,
      week: pointer.week,
      day_id: pointer.dayId,
      date: localDate(at),
      ...values,
    })
  }
  await moveForward(store, loaded, at)
}

/**
 * Një seancë e hapur me sete e një stërvitjeje tjetër: deri sa të mbyllet, kjo nuk kthehet. Ajo e së njëjtës stërvitje
 * (e nisur nga një telefon tjetër) nuk e ndalon: kthimi e vazhdon.
 */
async function openSessionWithSets(store: LocalStore, programId: string, restoring: { run: number; key: string }): Promise<boolean> {
  for (const row of await store.where('workout_sessions', 'program_id', programId)) {
    if (row.status !== 'in_progress' || (Number(row.run ?? 1) === restoring.run && workoutKey(placeOf(row)) === restoring.key)) continue
    if ((await store.where('set_logs', 'session_id', row.id)).length > 0) return true
  }
  return false
}

/** "Ktheje" e kësaj seance të kapërcyer nuk mundet tani, sepse një seancë tjetër e hapur ka sete. */
export async function restoreBlocked(store: LocalStore, sessionId: string): Promise<boolean> {
  const session = await store.get('workout_sessions', sessionId)
  if (!session) return false
  return openSessionWithSets(store, String(session.program_id), { run: Number(session.run ?? 1), key: workoutKey(placeOf(session)) })
}

/** A kanë sete seancat e hapura ose të kapërcyera të një stërvitjeje. */
async function hasSets(store: LocalStore, sessions: readonly LocalRow[]): Promise<boolean> {
  for (const session of sessions) if ((await store.where('set_logs', 'session_id', session.id)).length > 0) return true
  return false
}

/** Seanca e kapërcyer hapet sërish me setet e saj. Sete më të vjetra se 12 orë marrin orën e re, që të mos mbyllen vetë. */
async function reopen(store: LocalStore, session: LocalRow, lastSet: string) {
  const now = store.now()
  const stale = now.getTime() - Date.parse(lastSet) > FORGOTTEN_AFTER_HOURS * 3_600_000
  await store.put('workout_sessions', {
    id: session.id,
    status: 'in_progress',
    ended_at: null,
    ...(stale ? { date: localDate(now), started_at: now.toISOString() } : {}),
  })
}

const lastSetAt = async (store: LocalStore, sessionId: string) =>
  (await store.where('set_logs', 'session_id', sessionId)).map((row) => String(row.logged_at)).sort().at(-1)

/**
 * Stërvitja e radhës me një seancë "të kapërcyer" që ende ia vlen: ajo me sete (app-i u mbyll në mes të "Ktheje", ose
 * setet erdhën nga një telefon tjetër), përndryshe ajo që ishte nisur dhe "Ktheje" e la (setet e saj mund të jenë ende te
 * një telefon tjetër). Hapet ajo, jo një e re.
 */
async function reopenAtPointer(store: LocalStore, programId: string, pointer: Pointer, date?: string): Promise<string | null> {
  const key = workoutKey(pointer)
  const mine = (await store.where('workout_sessions', 'program_id', programId)).filter(
    (session) => session.status === 'skipped' && Number(session.run ?? 1) === pointer.run && workoutKey(placeOf(session)) === key,
  )
  for (const session of mine) {
    const lastSet = await lastSetAt(store, session.id)
    if (!lastSet) continue
    await reopen(store, session, lastSet)
    return session.id
  }
  const empty = mine.find((session) => !!session.started_at)
  if (!empty) return null
  await (await import('./day-choice')).cancelPostponement(store)
  await store.put('workout_sessions', { id: empty.id, status: 'in_progress', ...freshClock(store, date) })
  return empty.id
}

/** Dita dhe ora e nisjes së një seance bosh që fillon tani, ose në një datë të dhënë (kutia e AI-së). */
function freshClock(store: LocalStore, date?: string) {
  const now = store.now()
  const day = date ?? localDate(now)
  // `ended_at` bosh: një seancë e anuluar bëhet sërish e hapur.
  return { date: day, started_at: (day === localDate(now) ? now : new Date(`${day}T12:00:00`)).toISOString(), ended_at: null }
}

/**
 * "Ktheje" (V210): stërvitja e kapërcyer e xhiros së tanishme bëhet sërish e radhës (edhe kur kapërcimi e mbylli
 * programin). Seanca e saj me sete hapet përsëri. Ajo pa sete fshihet vetëm kur s'u nis kurrë; e nisura mbetet (nuk
 * numërohet, `session-days.ts`), sepse një telefon tjetër mund t'i ketë setet, dhe "Fillo stërvitjen" e vazhdon atë.
 * Kur ajo vjen pas treguesit (një më e hershme është kthyer tashmë) dhe s'ka sete, treguesi nuk lëviz:
 * stërvitja hapet dhe bëhet kur t'i vijë radha. Kthen false kur nuk kthehet: një seancë tjetër e hapur ka sete, ose
 * seanca s'është më e kapërcyer. `target`: seanca, ose vendi i një stërvitjeje para treguesit që s'ka asnjë.
 */
export function restoreSkipped(store: LocalStore, target: string | WorkoutPlace): Promise<boolean> {
  return shared(restoring, store, () => restore(store, target))
}

export type WorkoutPlace = { blockId: string; week: number; dayId: string }

/**
 * A është `at` një stërvitje para treguesit pa asnjë seancë në këtë xhiro, p.sh. kur "Ktheje" e saj humbi në bashkimin me
 * një telefon tjetër. Jo ato para bllokut nga u rinis programi.
 */
function passedWithoutRecord({ engine, queue: pointer }: LoadedProgram, sessions: readonly LocalRow[], at: WorkoutPlace): boolean {
  if (sessions.some((row) => (row.status === 'completed' || row.status === 'skipped') && workoutKey(placeOf(row)) === workoutKey(at))) return false
  if (!pointer.completed && !isLater(engine, pointer, at)) return false
  if (pointer.run === 1) return true
  const position = new Map(engine.blocks.map((block) => [block.id, block.position]))
  const started = Math.min(...[pointer.blockId, ...sessions.map((row) => String(row.block_id))].flatMap((id) => position.get(id) ?? []))
  return (position.get(at.blockId) ?? -Infinity) >= started
}

/**
 * Pasi fshihet kjo stërvitje e bërë (V222), vendi i saj mbetet para treguesit pa seancë dhe Programi e kthen me
 * "Ktheje". False për programin jo aktiv, për një xhiro të vjetër, kur vendi është bërë edhe një herë dhe kur treguesi
 * s'e ka kaluar.
 */
export async function reopensAfterDelete(store: LocalStore, sessionId: string): Promise<boolean> {
  const loaded = await activeProgram(store)
  const session = await store.get('workout_sessions', sessionId)
  if (!loaded || !session || session.program_id !== loaded.row.id || Number(session.run ?? 1) !== loaded.pointer.run) return false
  const at = placeOf(session)
  if (!loaded.engine.blocks.some((block) => block.id === at.blockId && at.week <= block.weeks) || !loaded.engine.days.some((day) => day.id === at.dayId)) return false
  const others = (await store.where('workout_sessions', 'program_id', loaded.row.id)).filter((row) => row.id !== sessionId && Number(row.run ?? 1) === loaded.pointer.run)
  return passedWithoutRecord(loaded, others, at)
}

async function restore(store: LocalStore, target: string | WorkoutPlace): Promise<boolean> {
  const loaded = await activeProgram(store)
  if (!loaded) return false
  const { row, state, engine, queue: pointer } = loaded
  const session = typeof target === 'string' ? await store.get('workout_sessions', target) : undefined
  if (typeof target === 'string' && (!session || session.status !== 'skipped' || session.program_id !== row.id || Number(session.run ?? 1) !== pointer.run)) return false
  const at = session ? placeOf(session) : (target as WorkoutPlace)
  const key = workoutKey(at)
  if (!engine.blocks.some((block) => block.id === at.blockId && at.week <= block.weeks) || !engine.days.some((day) => day.id === at.dayId)) return false
  const sessions = (await store.where('workout_sessions', 'program_id', row.id)).filter((other) => Number(other.run ?? 1) === pointer.run)
  if (sessions.some((other) => other.status === 'completed' && workoutKey(placeOf(other)) === key)) return false
  if (!session && !passedWithoutRecord(loaded, sessions, at)) return false
  if (await openSessionWithSets(store, row.id, { run: pointer.run, key })) return false
  const skippedRows = sessions.filter((candidate) => candidate.status === 'skipped' && workoutKey(placeOf(candidate)) === key)
  if (!pointer.completed && isLater(engine, at, pointer)) {
    if (!(await hasSets(store, sessions.filter((other) => workoutKey(placeOf(other)) === key)))) {
      for (const other of skippedRows) await dropSkipped(store, other)
      return true
    }
    // Me sete bëhet e radhës tani. Stërvitjet që mbeten pas saj shënohen të kapërcyera, që asnjëra të mos humbë: kthehen
    // si çdo tjetër. Data e djeshme, që kapërcimi i tyre të mos dalë si lajmi i sotëm.
    const passed = openWorkouts(engine, pointer, closedWorkouts(sessions, pointer.run)).filter((open) => isLater(engine, at, open))
    // Data e tyre nuk është më e re se e kapërcimit që po kthehet: asnjë ditë e kaluar nuk ndryshon.
    const yesterday = shiftDate(localDate(store.now()), -1)
    const skippedOn = String(session!.date).slice(0, 10)
    for (const open of passed) {
      await store.put('workout_sessions', {
        program_id: row.id,
        run: open.run,
        block_id: open.blockId,
        week: open.week,
        day_id: open.dayId,
        date: skippedOn < yesterday ? skippedOn : yesterday,
        status: 'skipped',
        ended_at: store.now().toISOString(),
      })
    }
  }
  // Vend pa rresht (kthim i humbur, ose një ditë e shtuar më vonë): të tjerët pa rresht mes tij dhe treguesit shënohen të
  // kapërcyer, që pas tij treguesi të kthehet aty ku ishte, jo te secili prej tyre. Data e seancës më të vjetër të xhiros,
  // që asnjë ditë e kaluar të mos marrë një kapërcim të ri.
  if (!session) {
    const recorded = new Set(sessions.map((other) => workoutKey(placeOf(other))))
    const between = openWorkouts(engine, { ...pointer, ...at, completed: false }, closedWorkouts(sessions, pointer.run)).filter(
      (open) => isLater(engine, open, at) && (pointer.completed || isLater(engine, pointer, open)) && !recorded.has(workoutKey(open)),
    )
    const date = sessions.map((other) => String(other.date).slice(0, 10)).sort()[0] ?? shiftDate(localDate(store.now()), -1)
    for (const open of between) {
      await store.put('workout_sessions', {
        program_id: row.id,
        run: open.run,
        block_id: open.blockId,
        week: open.week,
        day_id: open.dayId,
        date,
        status: 'skipped',
        ended_at: store.now().toISOString(),
      })
    }
  }
  // Radha e shkrimeve e lë bazën të saktë edhe kur app-i mbyllet në mes: treguesi, pastaj e kapërcyera (një rresht "i
  // kapërcyer" te stërvitja e radhës nuk numërohet, dhe hapet te `startWorkout`). Seanca e hapur e stërvitjes që ishte e
  // radhës mbetet siç është.
  if (!pointer.completed && workoutKey(pointer) !== key) {
    // E lënë "e kapërcyer" nga një kthim i mëparshëm: larg treguesit ajo do ta mbyllte stërvitjen, ndaj hapet.
    for (const other of sessions) {
      if (other.status !== 'skipped' || !other.started_at || workoutKey(placeOf(other)) !== workoutKey(pointer)) continue
      if (!(await lastSetAt(store, other.id))) await store.put('workout_sessions', { id: other.id, status: 'in_progress', ended_at: null })
    }
  }
  await store.put('program_state', { id: state.id, block_id: at.blockId, week: at.week, day_id: at.dayId, completed_at: null })
  // E kthyera është stërvitja që u kërkua: zgjedhja e sotme (V242) nuk del para saj.
  await dropTodayPick(store)
  // Edhe dyfishi nga një telefon tjetër: asnjë rresht i kapërcyer i kësaj stërvitjeje nuk mbetet.
  for (const other of skippedRows) {
    const lastSet = await lastSetAt(store, other.id)
    if (lastSet) await reopen(store, other, lastSet)
    else if (!other.started_at) await store.remove('workout_sessions', other.id)
  }
  return true
}

/** E kapërcyer pa sete që "Ktheje" e lë pas treguesit: e nisura hapet (mund të ketë sete te një telefon tjetër). */
async function dropSkipped(store: LocalStore, row: LocalRow) {
  if (row.started_at) await store.put('workout_sessions', { id: row.id, status: 'in_progress', ended_at: null })
  else await store.remove('workout_sessions', row.id)
}

/**
 * Seanca e një stërvitjeje të xhiros së tanishme, për faqen e saj te Programi (V210): e bëra, përndryshe e kapërcyera;
 * e fundit kur janë disa. Null kur stërvitja s'ka seancë të mbyllur.
 */
export async function workoutRecord(store: LocalStore, at: WorkoutPlace) {
  const loaded = await activeProgram(store)
  if (!loaded) return null
  const key = workoutKey(at)
  const run = (await store.where('workout_sessions', 'program_id', loaded.row.id)).filter((row) => Number(row.run ?? 1) === loaded.pointer.run)
  const mine = run.filter((row) => workoutKey(placeOf(row)) === key).sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at)))
  const session = mine.filter((row) => row.status === 'completed').at(-1) ?? mine.filter((row) => row.status === 'skipped').at(-1)
  if (!session) {
    if (!passedWithoutRecord(loaded, run, at)) return null
    // E kapërcyer pa rresht: kthehet me vendin e saj.
    const canRestore = !(await openSessionWithSets(store, loaded.row.id, { run: loaded.pointer.run, key }))
    return { sessionId: null, status: 'skipped' as const, date: null, canRestore, later: false }
  }
  const { engine, queue: pointer } = loaded
  return {
    sessionId: session.id,
    status: session.status as 'completed' | 'skipped',
    date: String(session.date).slice(0, 10),
    canRestore: session.status === 'skipped' && !(await restoreBlocked(store, session.id)),
    // Kthimi nuk e bën të radhës, por e kthen te vendi i saj pas asaj të tanishmes (`restore`).
    later: session.status === 'skipped' && !pointer.completed && isLater(engine, at, pointer) && !(await hasSets(store, mine)),
  }
}

const restarting = new WeakMap<LocalStore, Promise<void>>()
/** Sa kohë një rinisje e dytë, me xhiron e re ende bosh, merret si prekje e dyfishtë. */
const RESTART_REPEAT_MS = 10_000

/** Rinis programin e përfunduar nga një bllok (Shortcut to Size: Faza 1), si xhiro e re. */
export function restartProgram(store: LocalStore, blockId: string): Promise<void> {
  return shared(restarting, store, () => restartRun(store, blockId))
}

/** Xhiroja e sapohapur nga ky bllok: asnjë seancë dhe treguesi i shkruar pak sekonda më parë. */
async function justRestarted(store: LocalStore, { row, state, queue: pointer }: LoadedProgram, next: Pointer): Promise<boolean> {
  if (pointer.completed || pointer.run === 1 || workoutKey(pointer) !== workoutKey(next)) return false
  if (store.now().getTime() - Date.parse(String(state.updated_at)) > RESTART_REPEAT_MS) return false
  return !(await store.where('workout_sessions', 'program_id', row.id)).some((session) => Number(session.run ?? 1) === pointer.run)
}

async function restartRun(store: LocalStore, blockId: string) {
  // Seanca në ekran (V264c) mbyllet para xhiros së re, si te ndërrimi i programit; ndryshe do të mbetej para saj.
  const running = await runningSession(store)
  if (running) await closeOpenSession(store, running.id)
  const loaded = await activeProgram(store)
  if (!loaded) return
  const next = restart(loaded.engine, loaded.pointer, blockId)
  if (await justRestarted(store, loaded, next)) return
  await keepGap(store)
  await store.put('program_state', {
    id: loaded.state.id,
    run: next.run,
    block_id: next.blockId,
    week: next.week,
    day_id: next.dayId,
    started_at: null,
    completed_at: null,
  })
  await markProgrammeStart(store, loaded.row.id, localDate(store.now()))
}

/** Treguesi i programit te java 1 e bllokut të parë, dita e parë, kur programi s'ka ende një. */
export async function ensureProgramState(store: LocalStore, programId: string) {
  const [state] = await store.where('program_state', 'program_id', programId)
  if (state) return
  const [block] = (await store.where('program_blocks', 'program_id', programId)).sort(byPosition)
  const [day] = (await store.where('program_days', 'program_id', programId)).sort(byPosition)
  await store.put('program_state', { program_id: programId, run: 1, block_id: block?.id ?? null, week: 1, day_id: day?.id ?? null })
}

/** Seancat e hapura që mbyll ndërrimi te `programId` (null: një program i ri); e lira nuk është e asnjë programi. */
async function leftOpen(store: LocalStore, programId: string | null) {
  const open = (await store.all('workout_sessions')).filter((row) => row.status !== 'completed' && !isFree(row) && row.program_id !== programId)
  return Promise.all(open.map(async (session) => ({ session, sets: await store.where('set_logs', 'session_id', session.id) })))
}

/**
 * Për fletën "Ndërro programin?": sa sete ka seanca e hapur që do të mbyllet, dhe te cila javë ndalon programi aktiv pasi
 * ajo të mbyllet; null kur asnjë seancë e hapur s'ka sete.
 */
export async function openBeforeSwitch(store: LocalStore, programId: string | null) {
  const left = await leftOpen(store, programId)
  const sets = left.reduce((total, entry) => total + entry.sets.length, 0)
  if (sets === 0) return null
  const loaded = await activeProgram(store)
  const atPointer = loaded && left.some((entry) => entry.sets.length > 0 && entry.session.program_id === loaded.row.id && isAt(entry.session, loaded.queue))
  if (!loaded || !atPointer) return { sets }
  const sessions = await store.where('workout_sessions', 'program_id', loaded.row.id)
  const next = advanceOpen(loaded.engine, loaded.queue, closedWorkouts(sessions, loaded.queue.run))
  const block = loaded.engine.blocks.find((candidate) => candidate.id === next.blockId)!
  return { sets, stops: next.completed ? null : { blockName: block.name, blockWeeks: block.weeks, week: next.week, run: next.run } }
}

/**
 * Programi aktiv ndërrohet; secili mban historinë dhe treguesin e vet. Seanca e hapur e programit të lënë me sete mbyllet
 * si e bërë në orën e setit të fundit. Ajo pa sete mbetet e hapur: një telefon tjetër mund të ketë sete të saj pa dërguar,
 * dhe fshirja do t'i nxirrte nga historia; kur vijnë, e mbyll `closeForgotten`. `values`: çka tjetër ndryshon bashkë me
 * programin, në të njëjtin shkrim (ditët e stërvitjes).
 */
export async function switchProgram(store: LocalStore, programId: string, values: { training_days?: number[]; training_times?: Record<string, string> } = {}) {
  await ensureProgramState(store, programId)
  await keepGap(store)
  for (const { session, sets } of await leftOpen(store, programId)) {
    if (sets.length > 0) await closeAsDone(store, session, (await lastSetAt(store, session.id))!)
  }
  if (values.training_days) await keepPastTrainingDays(store, values.training_days, localDate(store.now()))
  const row = await settings(store)
  // Programi i nisur, dhe ai që lihet (ishte në përdorim), nuk janë më "të hequr" (V264a). I lënë shkruhet vetëm kur
  // shenja ka ardhur këtu: ndryshe do të mbyste heqjen që një kopje e sjell më pas.
  const leaving = row?.active_program_id as string | undefined
  await store.put('user_settings', { id: row?.id, active_program_id: programId, ...values })
  await markRemoved(store, programId, false)
  if (leaving && leaving !== programId && isMarked(row, leaving)) await markRemoved(store, leaving, false)
  await markProgrammeStart(store, programId, localDate(store.now()))
}

/**
 * Një mbajtje statike e ruajtur me përsëritje (versionet e vjetra) kalon te koha (V211). Setet mbeten siç u regjistruan.
 */
export async function holdByTime(store: LocalStore, exercise: LocalRow) {
  if (exercise.tracking === 'bodyweight_reps') await store.put('exercises', { id: exercise.id, tracking: 'timed' })
}

/** Në hapje: Plank dhe mbajtjet e tjera të bibliotekës që u shtuan me përsëritje. */
export async function upgradeHeldExercises(store: LocalStore) {
  for (const row of await store.all('exercises')) if (HELD_LIBRARY_IDS.has(String(row.library_id))) await holdByTime(store, row)
}

/**
 * Ushtrimi i bibliotekës si ushtrim i përdoruesit, një herë për çdo ushtrim të bibliotekës. Një
 * ushtrim me të njëjtin emër (p.sh. nga Shortcut to Size) ripërdoret, që historia të mbetet bashkë.
 */
export async function exerciseFromLibrary(store: LocalStore, library: LibraryExercise) {
  const own = library.exerciseId ? await store.get('exercises', library.exerciseId) : undefined
  const existing =
    own ??
    (await store.where('exercises', 'library_id', library.id))[0] ??
    (await store.all('exercises')).find((row) => String(row.name).toLowerCase() === library.name.toLowerCase())
  if (existing) {
    if (libraryTracking(library) === 'timed') await holdByTime(store, existing)
    return existing.id
  }
  const row = await store.put('exercises', {
    library_id: library.id,
    name: library.name,
    equipment: library.equipment,
    tracking: libraryTracking(library),
    primary_muscles: muscleKeys(library.primary),
    secondary_muscles: muscleKeys(library.secondary).filter((key) => !muscleKeys(library.primary).includes(key)),
  })
  return row.id
}

/**
 * "Vetëm sot" (V111, V144): ushtrimi i zgjedhur zë vendin e slotit për seancën e hapur. Ushtrimi i bibliotekës shtohet te
 * `exercises` para se të ruhet ndërrimi (si te editori, `exerciseFromLibrary`), që `set_logs.exercise_id` të tregojë gjithmonë
 * një rresht që ekziston (çelës i huaj te serveri); një id që s'është te `exercises` refuzohet. Kthen id-në e ushtrimit.
 */
export async function swapExerciseToday(
  store: LocalStore,
  change: { sessionId: string; workout: string; slotId: string } & ({ exerciseId: string } | { library: LibraryExercise }),
): Promise<string> {
  const exerciseId = 'library' in change ? await exerciseFromLibrary(store, change.library) : change.exerciseId
  if (!(await store.get('exercises', exerciseId))) throw new Error('Ushtrimi i zgjedhur nuk është te ushtrimet e përdoruesit.')
  // Shënimi para ndërrimit: ekrani ndryshon me shkrimin e fundit, dhe fleta mbyllet menjëherë pas tij.
  await rememberSwap(store, { slotId: change.slotId, sessionId: change.sessionId, exerciseId })
  await swapToday(store, { sessionId: change.sessionId, workout: change.workout, slotId: change.slotId, exerciseId })
  return exerciseId
}

/**
 * "Ndrysho ushtrimin për këtë fazë" (§6): ushtrimi i ri zë vendin e të tanishmit në çdo javë të
 * bllokut ku sloti e ka këtë ushtrim. Blloqet e tjera dhe seancat e kaluara nuk ndryshojnë.
 */
export async function replaceExerciseForBlock(
  store: LocalStore,
  change: { plan: SessionPlan; slotId: string } & ({ exerciseId: string } | { library: LibraryExercise }),
) {
  const loaded = await activeProgram(store)
  if (!loaded) return
  const { plan, slotId } = change
  const current = plan.slots.find((slot) => slot.slotId === slotId)?.exerciseId
  const exerciseId = 'library' in change ? await exerciseFromLibrary(store, change.library) : change.exerciseId
  const weeks = Array.from({ length: plan.blockWeeks }, (_, index) => index + 1)
  const sameIn = weeks.filter((week) => {
    const weekPlan = planSession(loaded.engine, { ...loaded.pointer, blockId: plan.blockId, week, dayId: plan.dayId })
    return weekPlan.slots.find((slot) => slot.slotId === slotId)?.exerciseId === current
  })
  const scopes = sameIn.length === weeks.length ? [null] : sameIn
  const rows = await store.where('slot_prescriptions', 'slot_id', slotId)
  await keepingSeconds(store, slotId, async () => {
    for (const week of scopes) {
      const row = rows.find((candidate) => candidate.block_id === plan.blockId && (candidate.week ?? null) === week)
      await store.put('slot_prescriptions', {
        id: row?.id,
        program_id: loaded.row.id,
        slot_id: slotId,
        block_id: plan.blockId,
        week,
        exercise_id: exerciseId,
      })
    }
  })
  // Me seancën e hapur, ushtrimi i ri vlen që sot (V111): setet e bëra me ushtrimin e vjetër nuk e kthejnë si "Vetëm sot".
  const today = loaded.pointer.blockId === plan.blockId && loaded.pointer.dayId === plan.dayId && sameIn.includes(loaded.pointer.week)
  const session = today ? await openSession(store, loaded.row.id, loaded.pointer) : null
  if (session) await swapToday(store, { sessionId: session.id, workout: workoutKey(loaded.pointer), slotId, exerciseId })
}

export interface TrainingHistory {
  sets: HistorySet[]
  worked: WorkedSession[]
  overrides: Record<string, { oneRmKg: number; setAt: string }>
  weightSteps: Partial<Record<Equipment, number>>
  /** Dumbbell-i më i rëndë i palestrës (V227d). */
  maxDumbbellKg?: number | null
  /** Pajisjet e palestrës janë thënë (V227d). */
  gymKnown?: boolean
  /** Disqet e palestrës (vetëm në kg) dhe shufra e zgjedhur e ushtrimeve me histori (V227d). */
  plates?: number[]
  bars?: Record<string, number>
}

const builders = new WeakMap<LocalStore, ReturnType<typeof historyBuilder>>()

/** Historia e të gjitha stërvitjeve, për 1RM-në, referencat, rekordet dhe rikuperimin. */
export async function trainingHistory(store: LocalStore): Promise<TrainingHistory> {
  const [sessions, blocks, setRows, exerciseRows, overrideRows, row, programs] = await Promise.all([
    store.all('workout_sessions'),
    store.all('program_blocks'),
    store.all('set_logs'),
    store.all('exercises'),
    store.all('one_rm_overrides'),
    settings(store),
    store.all('programs'),
  ])
  checkZone(store.now())
  let build = builders.get(store)
  if (!build) builders.set(store, (build = historyBuilder()))
  const { sets, worked } = build({ sessions, blocks, sets: setRows, exercises: exerciseRows, programs })
  const overrides: TrainingHistory['overrides'] = {}
  for (const override of overrideRows.sort((a, b) => compareText(String(a.set_at), String(b.set_at)))) {
    overrides[String(override.exercise_id)] = { oneRmKg: Number(override.one_rm_kg), setAt: String(override.set_at) }
  }
  const gym = parseGym(row?.reminders)
  const unit = weightUnit.get()
  const known = (id: string) => setsOf(sets, id).length > 0 || !!overrides[id]
  const onBar = exerciseRows.filter((exercise) => exercise.equipment === 'barbell' && known(exercise.id))
  const bars = Object.fromEntries(await Promise.all(onBar.map(async (exercise) => [exercise.id, await exerciseBar(store, exercise.id)] as const)))
  return {
    sets,
    worked,
    overrides,
    weightSteps: stepsKgFor(unit, stepsWithGym(row)),
    maxDumbbellKg: gym.maxDumbbellKg,
    gymKnown: gymKnown(row?.reminders),
    ...(unit === 'kg' ? { plates: gym.plates, bars } : {}),
  }
}

export interface ProgramView {
  programId: string
  programName: string
  template: string | null
  /** Stërvitja e sotme (e zgjedhura për sot, V242, përndryshe radha). */
  pointer: Pointer
  /** Radha e programit; ndryshon nga `pointer` vetëm kur sot u zgjodh një tjetër (V242). */
  queue: Pointer
  overview: ProgramOverview
  exercises: Record<string, ExerciseRecord>
  /** Plani i çdo stërvitjeje të programit, jo vetëm i asaj të radhës. */
  plan: (blockId: string, week: number, dayId: string) => SessionPlan
}

/** Programi javë pas jave (ai aktiv, ose `programId`): ekrani Programi, harta dhe rezultatet. */
export async function programView(store: LocalStore, programId?: string): Promise<ProgramView | null> {
  const loaded = await (programId ? loadProgram(store, programId) : activeProgram(store))
  if (!loaded) return null
  const sessions = await store.where('workout_sessions', 'program_id', loaded.row.id)
  const marks: SessionMark[] = sessions.map((session) => ({
    run: Number(session.run ?? 1),
    blockId: String(session.block_id),
    week: Number(session.week),
    dayId: String(session.day_id),
    status: session.status as SessionMark['status'],
  }))
  const { engine, pointer, queue } = loaded
  return {
    programId: loaded.row.id,
    programName: String(loaded.row.name),
    template: templateOf(loaded.row),
    pointer,
    queue,
    overview: programOverview(engine, queue, marks, pointer),
    exercises: loaded.exercises,
    plan: (blockId, week, dayId) => planSession(engine, { ...pointer, blockId, week, dayId, completed: false }),
  }
}

/** Link-u i videos së ushtrimit; null e heq. */
export async function setExerciseVideo(store: LocalStore, exerciseId: string, url: string | null) {
  await store.put('exercises', { id: exerciseId, video_url: url })
}

/** Shënimi i ushtrimit (V182), një për ushtrim, i njëjti në çdo program; bosh e heq. */
export async function setExerciseNote(store: LocalStore, exerciseId: string, text: string) {
  await store.put('exercises', { id: exerciseId, notes: text.trim().slice(0, EXERCISE_NOTE_MAX) || null })
}

export interface SummaryRecord {
  exerciseId: string
  exerciseName: string
  setId: string
  setNumber: number
  weightKg: number
  reps: number
  e1rmKg: number
  previousBestKg: number
  gainKg: number
}

export interface SessionSummary {
  id: string
  status: string
  run: number
  /** "Java 0", "Faza 1", siç ruhet te blloku (emri sipas gjuhës: `programBlockName`). */
  blockName: string
  blockWeeks: number
  /** Java brenda bllokut, nga 1. */
  week: number
  /** "Stërvitja N"; 0 te stërvitja e lirë (V231). */
  dayNumber: number
  /** Emri i ditës; te stërvitja e lirë, shenja nga muskujt (`free-name.ts`), që e thotë `programDayName`. */
  dayName: string
  /** Stërvitje e lirë: mbyllja pa "Java" e programit (V231f). */
  free: boolean
  /** E shtuar pasi u bë (importi, V236): hapet te Historiku, pa mbyllje dhe pa festim. */
  addedAfter: boolean
  /** `programs.template` i programit të seancës. */
  template: string | null
  startedAt: string | null
  endedAt: string | null
  /** Nga fillimi te mbyllja; null kur seanca s'ka të dyja ose u shënua më pas (V74). */
  durationSeconds: number | null
  /** Setet e regjistruara pa ngrohjet; segmentet janë pjesë e setit të tyre. */
  workSets: number
  /** Rekordet e e1RM-së kundrejt historisë para seancës (si te historiku), më i madhi i pari. */
  records: SummaryRecord[]
  /** "Pesha më e madhe për N përsëritje" pa rekord e1RM (V217). */
  weightRecords: { exerciseId: string; exerciseName: string; setNumber: number; weightKg: number; reps: number }[]
  /**
   * Volumi javor i grupit me më shumë sete në seancë (kryesori 1, ndihmësi 0,5; SPEC §11): java
   * kalendarike deri te mbyllja e seancës dhe pjesa e vetë seancës. Null pa sete pune.
   */
  volume: { groupId: string; week: number; today: number } | null
  /** Numri i stërvitjes në llogari, nga 1 (V151). */
  ordinal: number
  /**
   * Volumi i seteve të punës me peshë (kg) dhe krahasimi me të njëjtin plan (V151, V169b); null pa sete me
   * peshë. `week` është java e referencës kur ajo s'është hera e fundit, që ekrani ta quajë me emër.
   */
  load: (VolumeComparison & { week: ProgramWeek | null; /** U përshtat (V181), ose ishte e një jave të lehtë (V234): volumi nuk krahasohet. */ adapted: boolean }) | null
}

/** Grupi kryesor i seancës (`sessionVolume` i historikut), me volumin e javës deri te mbyllja e saj. */
function weekVolume(history: HistorySet[], sessionId: string, exercises: LocalRow[], at: Date): SessionSummary['volume'] {
  const primary = Object.fromEntries(exercises.map((row) => [row.id, (row.primary_muscles as string[] | undefined) ?? []]))
  const secondary = Object.fromEntries(exercises.map((row) => [row.id, (row.secondary_muscles as string[] | undefined) ?? []]))
  const muscles = Object.fromEntries(exercises.map((row) => [row.id, { primary: primary[row.id], secondary: secondary[row.id] }]))
  const mine = history.filter((set) => set.sessionId === sessionId && !set.isWarmup)
  const [top] = sessionVolume(mine, muscles, MUSCLE_GROUPS)
  const group = MUSCLE_GROUPS.find((candidate) => candidate.id === top?.groupId)
  if (!top || !group) return null
  const until = history.filter((set) => set.loggedAt <= at.toISOString())
  return { groupId: group.id, week: muscleLoad(until, primary, secondary, [group], at).get(group.id) ?? 0, today: top.sets }
}

/** Firma e planit të stërvitjes së një seance (V169b): slotet, setet dhe intervalet, pa ushtrimet dhe sekondat. */
function planSignature(program: Program, session: LocalRow): string | null {
  if (!program.blocks.some((block) => block.id === session.block_id) || !program.days.some((day) => day.id === session.day_id)) return null
  const plan = basePlan(program, { run: 1, blockId: String(session.block_id), week: Number(session.week ?? 1), dayId: String(session.day_id), completed: false })
  return plan.slots
    .map(({ slotId, sets, target }) => `${slotId}:${sets}:${target.kind}:${target.kind === 'reps' ? `${target.min}-${target.max}` : target.kind === 'timed' ? '' : target.reps}`)
    .join('|')
}

/** Krahasimi i volumit me firmën e çdo seance të së njëjtës ditë dhe emrin e javës së referencës (V169b). */
async function closeLoad(store: LocalStore, sessions: LocalRow[], closeSessions: CloseSession[], setsBySession: Record<string, CloseSet[]>, session: LocalRow): Promise<SessionSummary['load']> {
  const [model, lighter, adaptedIds, lightWeek] = await Promise.all([session.program_id ? programModel(store, String(session.program_id)) : null, lighterSessions(store), adaptedSessions(store), lightWeekSessions(store)])
  const adapted = adaptedIds.has(session.id) || lightWeek.has(session.id)
  // Plani lexohet një herë për çdo (bllok, javë), jo për çdo seancë të historisë.
  const signatures = new Map<string, string | null>()
  const signatureOf = (row: LocalRow) => {
    if (!model || row.program_id !== session.program_id || row.day_id !== session.day_id) return null
    const key = `${row.block_id}|${row.week}`
    if (!signatures.has(key)) signatures.set(key, planSignature(model.engine, row))
    return signatures.get(key) ?? null
  }
  const rows = new Map(sessions.map((row) => [row.id, row]))
  const load = compareVolume(
    closeSessions.map((entry) => ({ ...entry, signature: signatureOf(rows.get(entry.id)!), lighter: lighter.has(entry.id) || adaptedIds.has(entry.id) })),
    setsBySession,
    session.id,
  )
  if (!load) return null
  // Një stërvitje e shkurtuar, me ushtrime të tjera (V181) ose e një jave të lehtë (V234) tregon volumin e saj, pa e krahasuar me një të plotë.
  if (adapted) return { ...load, previousKg: null, deltaKg: null, planOnly: false, reference: null, lastTime: false, adapted, week: null }
  const reference = load.reference && !load.lastTime ? rows.get(load.reference) : undefined
  const block = reference ? model?.engine.blocks.find((candidate) => candidate.id === reference.block_id) : undefined
  return {
    ...load,
    adapted,
    // Xhiroja thuhet vetëm kur referenca është e një xhiroje tjetër.
    week: block && reference ? { blockName: block.name, blockWeeks: block.weeks, week: Number(reference.week ?? 1), run: Number(reference.run ?? 1) === Number(session.run ?? 1) ? 1 : Number(reference.run ?? 1) } : null,
  }
}

/**
 * Mbyllja e seancës (bordi "Mbyll"): stërvitja, kohëzgjatja, setet e punës, rekordet dhe volumi i javës.
 * Karta e mikut lexon shumë seanca njëherësh: jep historinë që ka dhe lë jashtë krahasimin e volumit.
 */
export async function sessionSummary(store: LocalStore, sessionId: string, options: { history?: TrainingHistory; withLoad?: boolean } = {}): Promise<SessionSummary | null> {
  const session = await store.get('workout_sessions', sessionId)
  if (!session) return null
  const [block, days, sets, exercises, history] = await Promise.all([
    store.get('program_blocks', String(session.block_id)),
    store.where('program_days', 'program_id', String(session.program_id)),
    store.where('set_logs', 'session_id', sessionId),
    store.all('exercises'),
    options.history ?? trainingHistory(store),
  ])
  const ordered = days.sort(byPosition)
  const dayIndex = ordered.findIndex((day) => day.id === session.day_id)
  const names = new Map(exercises.map((row) => [row.id, String(row.name)]))
  const byId = new Map(history.sets.map((set) => [set.id, set]))
  const startedAt = (session.started_at as string | null | undefined) ?? null
  const endedAt = (session.ended_at as string | null | undefined) ?? null
  const [allSessions, allSets] = await Promise.all([store.all('workout_sessions'), store.all('set_logs')])
  const setsBySession: Record<string, CloseSet[]> = {}
  for (const row of allSets) {
    const key = String(row.session_id)
    ;(setsBySession[key] ??= []).push({ weightKg: numberOrNull(row.weight_kg), reps: numberOrNull(row.reps), seconds: numberOrNull(row.seconds), isWarmup: Boolean(row.is_warmup), extra: (row.slot_id ?? null) === null })
  }
  const closeSessions: CloseSession[] = allSessions.map((row) => ({
    id: row.id,
    status: String(row.status),
    endedAt: (row.ended_at as string | null | undefined) ?? null,
    programId: (row.program_id as string | null | undefined) ?? null,
    dayId: (row.day_id as string | null | undefined) ?? null,
    setCount: setsBySession[row.id]?.length ?? 0,
  }))
  const free = isFree(session)
  const added = new Set(allSessions.filter(isAddedAfter).map((row) => row.id))
  return {
    id: session.id,
    status: String(session.status),
    free,
    addedAfter: isAddedAfter(session),
    run: Number(session.run ?? 1),
    blockName: String(block?.name ?? ''),
    blockWeeks: Number(block?.weeks ?? 1),
    week: Number(session.week ?? 1),
    dayNumber: dayIndex + 1,
    dayName: free ? await freeDayName(store, sessionId) : String(ordered[dayIndex]?.name ?? ''),
    template: templateOf(await store.get('programs', String(session.program_id))),
    startedAt,
    endedAt,
    // Fillim dhe mbyllje në të njëjtën orë: stërvitje e shënuar më pas (V74), pa kohëzgjatje të matur.
    durationSeconds: startedAt && endedAt && startedAt !== endedAt ? Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000)) : null,
    workSets: sets.filter((set) => !set.is_warmup).length,
    records: sessionBests(history.sets, sessionId).map((record) => {
      const set = byId.get(record.setId)
      return {
        exerciseId: record.exerciseId,
        exerciseName: names.get(record.exerciseId) ?? '',
        setId: record.setId,
        setNumber: set?.setNumber ?? 0,
        weightKg: set?.weightKg ?? 0,
        reps: set?.reps ?? 0,
        e1rmKg: record.e1rmKg,
        previousBestKg: record.previousBestKg,
        gainKg: record.gainKg,
      }
    }),
    weightRecords: standingWeightRecords(sessionWeightRecords(history.sets, sessionId)).map((record) => ({ ...record, exerciseName: names.get(record.exerciseId) ?? '' })),
    volume: weekVolume(history.sets, sessionId, exercises, new Date(endedAt ?? store.now().toISOString())),
    // Ato të shtuara më pas nuk numërohen, si te medaljet (V159).
    ordinal: workoutOrdinal(closeSessions.filter((entry) => entry.id === sessionId || !added.has(entry.id)), sessionId),
    load: options.withLoad === false ? null : await closeLoad(store, allSessions, closeSessions, setsBySession, session),
  }
}

/** Muskujt kryesorë të çdo ushtrimi, për emrin e stërvitjes së lirë (V231d). */
const musclesById = (exercises: readonly LocalRow[]) => new Map(exercises.map((row) => [row.id, (row.primary_muscles as string[] | undefined) ?? []]))

/** Emri i stërvitjes së lirë për `programDayName`: ai i dhënë (V263a), përndryshe shenja e emrit nga muskujt. */
export async function freeDayName(store: LocalStore, sessionId: string): Promise<string> {
  return givenName((await store.get('workout_sessions', sessionId))?.notes) ?? freeMuscleName(store, sessionId)
}

/** Shenja e emrit nga muskujt e seteve (V231d); Miqtë shohin vetëm këtë. */
export async function freeMuscleName(store: LocalStore, sessionId: string): Promise<string> {
  const [sets, exercises] = await Promise.all([store.where('set_logs', 'session_id', sessionId), store.all('exercises')])
  return freeNameOf(
    sets.map((set) => ({ exerciseId: String(set.exercise_id), loggedAt: String(set.logged_at), isWarmup: Boolean(set.is_warmup) })),
    musclesById(exercises),
  )
}

/** E hapur pa asnjë set prej më shumë se 12 orësh: nuk po ecën askund, ndaj rripi nuk i numëron orët; Sot e rinis orën e saj. */
async function staleEmpty(store: LocalStore, session: LocalRow): Promise<boolean> {
  const started = session.started_at ? Date.parse(String(session.started_at)) : NaN
  return store.now().getTime() - started > FORGOTTEN_AFTER_HOURS * 3_600_000 && !(await hasSets(store, [session]))
}

/** Seanca e hapur për rripin mbi tab-bar-in (V148): ajo që hap `/seanca`, me emrin e ditës; null kur nuk ka asnjë. */
export async function openSessionStrip(store: LocalStore): Promise<{ id: string; startedAt: string | null; dayName: string | null; template: string | null } | null> {
  const loaded = await activePointer(store)
  const mine = loaded ? await openSession(store, loaded.row.id, loaded.pointer) : undefined
  const started = (row: LocalRow) => (row.started_at ? String(row.started_at) : null)
  const free = await freeInFront(store, mine ? { id: mine.id, startedAt: started(mine) } : null)
  if (free) return (await staleEmpty(store, free)) ? null : { id: free.id, startedAt: started(free), dayName: await freeDayName(store, free.id), template: null }
  if (!mine || (await staleEmpty(store, mine))) return null
  const day = mine.day_id ? await store.get('program_days', String(mine.day_id)) : undefined
  return { id: mine.id, startedAt: started(mine), dayName: day?.name ? String(day.name) : null, template: templateOf(loaded!.row) }
}
