import { templateOf } from './program-template'
import { stepsWithGym } from '@/program/gym'
import { planSession } from '@/program/engine'
import { stepsKgFor, weightUnit } from '@/lib/weight-unit'
import { e1rm, type HistorySet } from '@/program/loads'
import { MUSCLE_GROUPS } from '@/program/muscles'
import type { Equipment, PlannedSlot, Target, Technique, Tracking } from '@/program/types'
import {
  byProgramWeek,
  type DayTheme,
  dayTheme,
  durationMinutes,
  type ExerciseRecord,
  recordsAtTheTime,
  recordsBySession,
  sessionVolume,
  type SetRecord,
  targetSummary,
  type TargetSummary,
} from '@/progress/history'
import { lighterSessions } from './lighter-day'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import type { CardioEntry } from './cardio'
import { goalDate, toCardioEntry } from './cardio'
import { readProfile } from './profile'
import { freeNameOf } from '@/progress/free-name'
import { givenName, withName } from '@/progress/workout-name'
import { mondayOf } from '@/progress/weekly-goals'
import { localDate, shiftDate } from '@/lib/calendar'
import { type PastPause, pastPauses } from '@/program/pause'
import { readPauses } from './pause'
import { isAddedAfter, isFree } from './session-days'
import { programModel, reopensAfterDelete, trainingHistory } from './training'
import { trainingSaved } from './training-saved'
import { numberOrNull } from '@/lib/number'

// Historiku i seancave (V2-E1-15; bordet "Hist-Seancat" dhe "Hist-Seanca"): seancat e mbyllura sipas
// javës së programit, seanca e kaluar me setet dhe rekordet, dhe ndryshimi i një seti. Rekordet nuk
// ruhen: llogariten nga setet (src/progress/history.ts), ndaj një set i ndryshuar i rillogarit kudo,
// edhe te një telefon tjetër pas sinkronizimit. Logjika e stërvitjes mbetet te training.ts.

export interface SessionRecordLine {
  exerciseId: string
  name: string
  e1rmKg: number
}

export interface HistorySession {
  id: string
  programId: string | null
  run: number
  template: string | null
  blockId: string | null
  week: number
  /** Data lokale e seancës (YYYY-MM-DD). */
  date: string
  startedAt: string | null
  endedAt: string
  minutes: number | null
  /** "Java 0", "Faza 1"; null kur blloku nuk ekziston më. */
  blockName: string | null
  blockWeeks: number
  /** Null te stërvitja e lirë dhe kur dita nuk ekziston më. */
  dayNumber: number | null
  /** Te stërvitja e lirë emri i dhënë (V263a) ose shenja e emrit nga muskujt (V231d), që i thotë `programDayName`. */
  dayName: string | null
  /** Vetëm te e lira: emri i dhënë dhe shenja e emrit nga muskujt. */
  givenName: string | null
  muscleName: string | null
  /** Stërvitje e lirë (V231). */
  free: boolean
  /** Setet e punës (pa ngrohjet); segmentet e rest-pause janë pjesë e setit. */
  workSets: number
  /** Dita ishte "Seanca më e lehtë" (V50): shënimi "Më e lehtë". */
  lighter: boolean
  records: SessionRecordLine[]
}

export interface HistoryWeek {
  key: string
  programName: string | null
  run: number
  template: string | null
  blockName: string | null
  blockWeeks: number
  week: number
  /** Stërvitjet e mbyllura të programit në javë dhe ditët e tij ("1 nga 4"); të lirat nuk numërohen (V231c). */
  done: number
  days: number
  /** Seancat e javës, më e reja e para, me stërvitjet e lira të atyre ditëve. */
  sessions: HistorySession[]
  /** Kardio e javës së programit (V112): nga dita ku nis java deri para javës tjetër. */
  cardio: CardioEntry[]
}

export interface LooseWeek {
  monday: string
  sessions: HistorySession[]
  entries: CardioEntry[]
}

export interface HistoryOverview {
  /** Programi aktiv ("Shortcut to Size"). */
  programName: string | null
  /** Programi aktiv. */
  programId: string | null
  template: string | null
  total: number
  /** Data e seancës së parë. */
  first: string | null
  /** Dita e javës kur nis java e programit: 0 = e diel … 6 = e shtunë. */
  weekStart: number
  weeks: HistoryWeek[]
  /** Stërvitjet e lira dhe kardio jashtë javëve të programit, sipas javës kalendarike (hëna), nga më e reja. */
  looseWeeks: LooseWeek[]
  /** Pauzat (V233) deri sot, nga më e reja: ditë gri me emër te kalendari dhe te lista. */
  pauses: PastPause[]
  /** Seancat dhe rekordet e çdo date, për kalendarin e muajit. */
  byDate: Record<string, { sessions: number; records: number }>
  /** Të gjitha seancat, nga më e reja, dhe ushtrimet e secilës: për kërkimin (V263b). */
  sessions: HistorySession[]
  exercises: Map<string, SessionExercise[]>
}

export interface SessionExercise {
  id: string
  name: string
  primary: string[]
  /** Seti më i mirë i asaj seance. */
  best: { weightKg: number | null; reps: number | null; seconds: number | null }
}

/**
 * Më i miri sipas formulës së Epley-t, pa kufirin 15 të e1RM-së dhe pa RIR: një set me peshë dhe përsëritje jo më të
 * vogla fiton gjithmonë. Pa peshë ose me kohë: sipas peshës, përsëritjeve, sekondave.
 */
function betterSet(a: HistorySet, b: HistorySet): HistorySet {
  const order = (set: HistorySet) => [(set.weightKg ?? 0) * (1 + (set.reps ?? 0) / 30), set.weightKg ?? 0, set.reps ?? 0, set.seconds ?? 0]
  const [mine, theirs] = [order(a), order(b)]
  const differs = mine.findIndex((value, index) => value !== theirs[index])
  return differs >= 0 && theirs[differs] > mine[differs] ? b : a
}

function exercisesOf(sets: readonly HistorySet[], data: Context): SessionExercise[] {
  const best = new Map<string, HistorySet>()
  for (const set of sets) {
    const held = best.get(set.exerciseId)
    best.set(set.exerciseId, held ? betterSet(held, set) : set)
  }
  return [...best].map(([id, set]) => ({ id, name: data.names.get(id) ?? '', primary: data.primary.get(id) ?? [], best: { weightKg: set.weightKg, reps: set.reps, seconds: set.seconds ?? null } }))
}

const byPosition = (a: LocalRow, b: LocalRow) => Number(a.position) - Number(b.position)

async function activeProgramId(store: LocalStore) {
  const [settings] = await store.all('user_settings')
  return (settings?.active_program_id as string | null | undefined) ?? null
}

interface Context {
  history: HistorySet[]
  /** Setet e punës të çdo seance. */
  work: Map<string, HistorySet[]>
  records: Map<string, SetRecord>
  /** Rekordet e çdo seance, me një kalim (V249d). */
  bySession: ReturnType<typeof recordsBySession>
  names: Map<string, string>
  /** Muskujt kryesorë të çdo ushtrimi, për emrin e stërvitjes së lirë. */
  primary: Map<string, string[]>
  blocks: Map<string, LocalRow>
  days: Map<string, LocalRow[]>
  /** Seancat e ndërmarra si më të lehta (V50). */
  lighter: Set<string>
  /** `programs.template` për çdo program. */
  templates: Map<string, string | null>
}

async function context(store: LocalStore): Promise<Context & { sessions: LocalRow[]; programs: LocalRow[] }> {
  const [sessions, blocks, dayRows, exercises, programs, history, lighter] = await Promise.all([
    store.all('workout_sessions'),
    store.all('program_blocks'),
    store.all('program_days'),
    store.all('exercises'),
    store.all('programs'),
    trainingHistory(store),
    lighterSessions(store),
  ])
  const days = new Map<string, LocalRow[]>()
  for (const day of [...dayRows].sort(byPosition)) days.set(String(day.program_id), [...(days.get(String(day.program_id)) ?? []), day])
  const records = recordsAtTheTime(history.sets)
  const work = new Map<string, HistorySet[]>()
  for (const set of history.sets) {
    if (set.isWarmup) continue
    const sets = work.get(set.sessionId)
    if (sets) sets.push(set)
    else work.set(set.sessionId, [set])
  }
  return {
    sessions,
    programs,
    history: history.sets,
    work,
    records,
    bySession: recordsBySession(history.sets, records),
    names: new Map(exercises.map((row) => [row.id, String(row.name)])),
    primary: new Map(exercises.map((row) => [row.id, (row.primary_muscles as string[] | undefined) ?? []])),
    blocks: new Map(blocks.map((row) => [row.id, row])),
    days,
    lighter,
    templates: new Map(programs.map((row) => [row.id, templateOf(row)])),
  }
}

function toSession(row: LocalRow, data: Context): HistorySession {
  const block = row.block_id ? data.blocks.get(String(row.block_id)) : undefined
  const days = data.days.get(String(row.program_id)) ?? []
  const dayIndex = days.findIndex((day) => day.id === row.day_id)
  const sets = data.work.get(row.id) ?? []
  const free = isFree(row)
  const muscleName = free ? freeNameOf(sets, data.primary) : null
  const given = free ? givenName(row.notes) : null
  return {
    id: row.id,
    programId: (row.program_id as string | null) ?? null,
    run: Number(row.run ?? 1),
    template: data.templates.get(String(row.program_id)) ?? null,
    blockId: (row.block_id as string | null) ?? null,
    week: Number(row.week ?? 1),
    date: String(row.date),
    startedAt: (row.started_at as string | null) ?? null,
    endedAt: String(row.ended_at),
    minutes: durationMinutes((row.started_at as string | null) ?? null, (row.ended_at as string | null) ?? null),
    blockName: block ? String(block.name) : null,
    blockWeeks: Number(block?.weeks ?? 1),
    dayNumber: dayIndex >= 0 ? dayIndex + 1 : null,
    dayName: free ? (given ?? muscleName) : dayIndex >= 0 ? String(days[dayIndex].name) : null,
    givenName: given,
    muscleName,
    free,
    workSets: sets.length,
    lighter: data.lighter.has(row.id),
    records: (data.bySession.get(row.id) ?? []).map((record) => ({
      exerciseId: record.exerciseId,
      name: data.names.get(record.exerciseId) ?? '',
      e1rmKg: record.e1rmKg,
    })),
  }
}

const completed = (row: LocalRow) => row.status === 'completed' && Boolean(row.ended_at)

const dayOfWeek = (date: string) => new Date(`${date}T12:00:00`).getDay()

/**
 * Kardio (V112) dhe stërvitja e lirë (V231) te java e programit ku bien: java nis te dita `weekStart` e seancës së parë të saj
 * dhe vazhdon 7 ditë. Ato që nuk bien te asnjë javë programi kthehen sipas javës kalendarike (hëna).
 */
function attachLoose(weeks: HistoryWeek[], free: HistorySession[], entries: CardioEntry[], weekStart: number, wake: string): LooseWeek[] {
  const windows = weeks.map((week) => {
    const first = week.sessions.map((session) => session.date).sort()[0]
    const start = shiftDate(first, -((dayOfWeek(first) - weekStart + 7) % 7))
    return { week, first, start, end: shiftDate(start, 7) }
  })
  const loose = new Map<string, LooseWeek>()
  // Dy javë të programit në të njëjtat 7 ditë (e para e javës së re u bë më herët): vlen ajo që kishte nisur atë ditë.
  const weekOf = (date: string) => {
    const around = windows.filter((window) => date >= window.start && date < window.end)
    return (around.find((window) => window.first <= date) ?? around.at(-1))?.week
  }
  const looseOf = (date: string) => {
    const monday = mondayOf(date)
    const week = loose.get(monday) ?? { monday, sessions: [], entries: [] }
    loose.set(monday, week)
    return week
  }
  for (const session of free) (weekOf(session.date) ?? looseOf(session.date)).sessions.push(session)
  for (const entry of [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt.localeCompare(b.loggedAt))) {
    // Data si te qëllimet e javës (V145): kardio pas mesnate të hënën bie te java e re, si një stërvitje në të njëjtën orë.
    const date = goalDate(entry, wake)
    const week = weekOf(date)
    if (week) week.cardio.push(entry)
    else looseOf(date).entries.push(entry)
  }
  const found = [...loose.values()]
  for (const { sessions } of [...weeks, ...found]) sessions.sort((a, b) => b.endedAt.localeCompare(a.endedAt))
  return found.sort((a, b) => b.monday.localeCompare(a.monday))
}

/** Seancat e mbyllura sipas javës së programit, për ekranin Historiku. */
export async function historyOverview(store: LocalStore): Promise<HistoryOverview> {
  const data = await context(store)
  const activeId = await activeProgramId(store)
  const programs = new Map(data.programs.map((row) => [row.id, String(row.name)]))
  const sessions = data.sessions.filter(completed).map((row) => toSession(row, data))
  const weeks = byProgramWeek(sessions.filter((session) => !session.free)).map(({ key, sessions: list }): HistoryWeek => {
    const [newest] = list
    return {
      key,
      programName: newest.programId ? (programs.get(newest.programId) ?? null) : null,
      run: newest.run,
      template: newest.template,
      blockName: newest.blockName,
      blockWeeks: newest.blockWeeks,
      week: newest.week,
      done: list.length,
      days: newest.programId ? (data.days.get(newest.programId)?.length ?? 0) : 0,
      sessions: list,
      cardio: [],
    }
  })
  const byDate: HistoryOverview['byDate'] = {}
  for (const session of sessions) {
    const entry = (byDate[session.date] ??= { sessions: 0, records: 0 })
    entry.sessions += 1
    entry.records += session.records.length
  }
  const dates = sessions.map((session) => session.date).sort()
  const [state] = activeId ? await store.where('program_state', 'program_id', activeId) : []
  // Java e programit nis ditën kur nisi programi (Shortcut to Size: e diela e Javës 0).
  const startedAt = (state?.started_at as string | null | undefined) ?? sessions.map((session) => session.startedAt).filter(Boolean).sort()[0] ?? null
  const weekStart = startedAt ? new Date(startedAt).getDay() : 1
  const free = sessions.filter((session) => session.free)
  const looseWeeks = attachLoose(weeks, free, (await store.all('cardio_logs')).map(toCardioEntry), weekStart, (await readProfile(store)).wakeTime)
  return {
    programName: activeId ? (programs.get(activeId) ?? null) : null,
    programId: activeId,
    template: activeId ? (data.templates.get(activeId) ?? null) : null,
    total: sessions.length,
    first: dates[0] ?? null,
    weekStart,
    weeks,
    looseWeeks,
    pauses: pastPauses(await readPauses(store), localDate(store.now())),
    byDate,
    sessions: [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.endedAt.localeCompare(a.endedAt)),
    exercises: new Map(sessions.map((session) => [session.id, exercisesOf(data.work.get(session.id) ?? [], data)])),
  }
}

export interface PastSet {
  id: string
  setNumber: number
  weightKg: number | null
  reps: number | null
  seconds: number | null
  rir: number | null
  technique: Technique['type']
  segments: { weightKg: number | null; reps: number }[]
  e1rmKg: number | null
  /** Rekordi i setit në kohën kur u bë. */
  record: SetRecord | null
}

export interface PastExercise {
  exerciseId: string
  name: string
  /** ID-ja e free-exercise-db për foton (`ExercisePhoto`); null për ushtrimin e përdoruesit. */
  libraryId: string | null
  equipment: Equipment
  tracking: Tracking
  primary: string[]
  sets: PastSet[]
  bestE1rmKg: number | null
  record: ExerciseRecord | null
  /** Receta e javës për slotin, kur programi ekziston ende. */
  target: Target | null
  technique: Technique | null
}

export interface PastSession extends HistorySession {
  theme: DayTheme | null
  recordsCount: number
  exercises: PastExercise[]
  volume: { groupId: string; sets: number }[]
  summary: TargetSummary | null
  /** E bërë: vetëm ajo fshihet, edhe setet e saj (V222). */
  completed: boolean
  /** Pas fshirjes, Programi e bën sërish me "Ktheje". */
  reopens: boolean
  /** Historia e të gjitha seteve, për parapamjen e një ndryshimi. */
  history: HistorySet[]
  weightSteps: Partial<Record<Equipment, number>>
}


function plannedSlots(model: Awaited<ReturnType<typeof programModel>>, row: LocalRow): Map<string, PlannedSlot> {
  if (!model || !row.block_id || !row.day_id) return new Map()
  try {
    const plan = planSession(model.engine, { run: Number(row.run ?? 1), blockId: String(row.block_id), week: Number(row.week ?? 1), dayId: String(row.day_id), completed: false })
    return new Map(plan.slots.map((slot) => [slot.slotId, slot]))
  } catch {
    // Blloku ose dita u fshi nga editori: seanca shfaqet pa recetat.
    return new Map()
  }
}

const groupOf = (primary: string[]) => MUSCLE_GROUPS.find((group) => primary.some((key) => group.keys.includes(key)))?.id ?? null

/** Seanca e kaluar me ushtrimet, setet, e1RM-në, rekordet, volumin dhe recetat e javës. */
export async function pastSession(store: LocalStore, id: string): Promise<PastSession | null> {
  const row = await store.get('workout_sessions', id)
  if (!row || !row.ended_at) return null
  const [data, setRows, exerciseRows, [settings]] = await Promise.all([
    context(store),
    store.where('set_logs', 'session_id', id),
    store.all('exercises'),
    store.all('user_settings'),
  ])
  const model = row.program_id ? await programModel(store, String(row.program_id)) : null
  const slots = plannedSlots(model, row)
  const exercises = new Map(exerciseRows.map((exercise) => [exercise.id, exercise]))
  const working = setRows
    .filter((set) => !set.is_warmup)
    .sort((a, b) => Number(a.position) - Number(b.position) || String(a.logged_at).localeCompare(String(b.logged_at)))
  const order = [...new Set(working.map((set) => String(set.exercise_id)))]
  const records = data.bySession.get(id) ?? []

  const list = order.map((exerciseId): PastExercise => {
    const exercise = exercises.get(exerciseId)
    const sets = working
      .filter((set) => set.exercise_id === exerciseId)
      .sort((a, b) => Number(a.set_number) - Number(b.set_number) || String(a.logged_at).localeCompare(String(b.logged_at)))
      .map((set, index): PastSet => {
        const weightKg = numberOrNull(set.weight_kg)
        const reps = numberOrNull(set.reps)
        const rir = numberOrNull(set.rir)
        return {
          id: set.id,
          // Numri sipas radhës (V222): një set i fshirë nuk lë vrimë; rreshtat në bazë nuk rinumërohen.
          setNumber: index + 1,
          weightKg,
          reps,
          seconds: numberOrNull(set.seconds),
          rir,
          technique: (set.technique as Technique['type'] | null) ?? 'none',
          segments: ((set.segments as { weight_kg: number | null; reps: number }[] | null) ?? []).map((segment) => ({ weightKg: segment.weight_kg, reps: segment.reps })),
          e1rmKg: e1rm(weightKg, reps, rir),
          record: data.records.get(set.id) ?? null,
        }
      })
    const planned = slots.get(String(working.find((set) => set.exercise_id === exerciseId && set.slot_id)?.slot_id))
    const values = sets.map((set) => set.e1rmKg).filter((value): value is number => value !== null)
    return {
      exerciseId,
      name: String(exercise?.name ?? ''),
      libraryId: (exercise?.library_id as string | null | undefined) ?? null,
      equipment: (exercise?.equipment as Equipment | undefined) ?? 'other',
      tracking: (exercise?.tracking as Tracking | undefined) ?? 'weight_reps',
      primary: (exercise?.primary_muscles as string[] | undefined) ?? [],
      sets,
      bestE1rmKg: values.length ? Math.max(...values) : null,
      record: records.find((record) => record.exerciseId === exerciseId) ?? null,
      target: planned?.target ?? null,
      technique: planned?.technique ?? null,
    }
  })

  const muscles = Object.fromEntries(
    exerciseRows.map((exercise) => [
      exercise.id,
      { primary: (exercise.primary_muscles as string[] | undefined) ?? [], secondary: (exercise.secondary_muscles as string[] | undefined) ?? [] },
    ]),
  )
  const planned = list.filter((exercise) => exercise.target && exercise.technique)
  const done = completed(row)
  return {
    ...toSession(row, data),
    completed: done,
    reopens: done && (await reopensAfterDelete(store, id)),
    theme: dayTheme(list[0]?.primary ?? []),
    recordsCount: records.length,
    exercises: list,
    volume: sessionVolume(
      working.map((set) => ({ exerciseId: String(set.exercise_id), isWarmup: false })),
      muscles,
      MUSCLE_GROUPS,
    ),
    summary: planned.length ? targetSummary(planned.map((exercise) => ({ target: exercise.target!, technique: exercise.technique!, groupId: groupOf(exercise.primary) }))) : null,
    history: data.history,
    // Hapat për motorin (kg): me lb, hapat e lb të kthyer saktë; weight_steps vlen vetëm në kg (V115).
    weightSteps: stepsKgFor(weightUnit.get(), stepsWithGym(settings)),
  }
}

/** Sa seanca të mbyllura ka dhe data e së fundit, për rreshtin "Historiku" te Progresi. */
export async function historyGlance(store: LocalStore): Promise<{ total: number; last: string | null }> {
  const sessions = (await store.all('workout_sessions')).filter(completed)
  const dates = sessions.map((row) => String(row.date)).sort()
  return { total: sessions.length, last: dates.at(-1) ?? null }
}

export interface SetChange {
  weightKg: number | null
  /** Null vetëm te një set me kohë, që ka `seconds`. */
  reps: number | null
  /** Sekondat e mbajtura; pa to kolona mbetet si është. */
  seconds?: number | null
  rir: number | null
}

/** Kufijtë e `set_logs` për një set të shkruar me dorë. */
export const MAX_REPS = 200
export const MAX_SECONDS = 3600

/** Kufijtë e kolonave të `set_logs` (numeric(6,2), smallint 0–200, RIR 0–10). */
export function validChange({ weightKg, reps, seconds, rir }: SetChange): boolean {
  const weightOk = weightKg === null || (Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= 9999.99)
  const repsOk = reps === null ? typeof seconds === 'number' : Number.isInteger(reps) && reps >= 1 && reps <= MAX_REPS
  const secondsOk = seconds === undefined || seconds === null || (Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_SECONDS)
  const rirOk = rir === null || (Number.isInteger(rir) && rir >= 0 && rir <= 10)
  return weightOk && repsOk && secondsOk && rirOk
}

/**
 * "Ndrysho një set": pesha, përsëritjet (ose sekondat) dhe RIR-i i një seti të ruajtur, në telefon së pari dhe pastaj
 * në Supabase me sinkronizimin. Numri, teknika dhe segmentet mbeten; e1RM-ja, rekordet dhe
 * peshat e sugjeruara rillogariten nga setet.
 */
export async function editSet(store: LocalStore, id: string, change: SetChange) {
  if (!validChange(change)) throw new Error('Vlerat e setit nuk vlejnë.')
  const row = await store.get('set_logs', id)
  if (!row) throw new Error('Seti nuk ekziston.')
  await store.put('set_logs', { id, weight_kg: change.weightKg, reps: change.reps, rir: change.rir, ...(change.seconds === undefined ? {} : { seconds: change.seconds }) })
}

/**
 * "Shto set" te një stërvitje e mbyllur (V241d): seti vjen pas atyre të ushtrimit dhe me kohën e tyre, ndaj mbyllja,
 * rekordet dhe arritjet e lexojnë si të bërë atëherë. Kur plani i asaj dite kishte ende sete të pabëra te ushtrimi, ai i
 * plotëson; përndryshe ruhet pa slot, si çdo set shtesë.
 */
export async function addSet(store: LocalStore, sessionId: string, exerciseId: string, change: SetChange): Promise<string> {
  if (!validChange(change)) throw new Error('Vlerat e setit nuk vlejnë.')
  const session = await store.get('workout_sessions', sessionId)
  if (!session || !completed(session)) throw new Error('Seti i shtohet vetëm një stërvitjeje të mbyllur.')
  const mine = (await store.where('set_logs', 'session_id', sessionId)).filter((set) => set.exercise_id === exerciseId && !set.is_warmup)
  if (mine.length === 0) throw new Error('Ushtrimi nuk është te kjo stërvitje.')
  const last = mine.reduce((latest, set) => (String(set.logged_at) > String(latest.logged_at) ? set : latest))
  const slotId = (mine.find((set) => set.slot_id)?.slot_id as string | undefined) ?? null
  const planned = slotId && session.program_id ? (plannedSlots(await programModel(store, String(session.program_id)), session).get(slotId)?.sets ?? 0) : 0
  const row = await store.put('set_logs', {
    session_id: sessionId,
    slot_id: mine.filter((set) => set.slot_id === slotId).length < planned ? slotId : null,
    exercise_id: exerciseId,
    position: last.position,
    set_number: Math.max(...mine.map((set) => Number(set.set_number))) + 1,
    weight_kg: change.weightKg,
    reps: change.reps,
    seconds: change.seconds ?? null,
    rir: change.rir,
    rpe: null,
    technique: 'none',
    segments: null,
    notes: null,
    logged_at: new Date(Date.parse(String(last.logged_at)) + 1).toISOString(),
  })
  return row.id
}

/**
 * "Emërtoje" (V263a): emri i një stërvitjeje të lirë te rreshti i parë i shënimit; bosh e heq. Shënimi i importit mbetet.
 * Ajo që u bë te Vrull shkruhet sërish te Health Connect me emrin e ri; importi s'u shkrua atje.
 */
export async function renameWorkout(store: LocalStore, id: string, name: string) {
  const session = await store.get('workout_sessions', id)
  if (!session || !isFree(session) || !completed(session)) throw new Error('Emërtohet vetëm një stërvitje e lirë e mbyllur.')
  const notes = withName(session.notes, name)
  if (notes === ((session.notes as string | null | undefined) ?? null)) return
  await store.put('workout_sessions', { id, notes })
  if (isAddedAfter(session)) return
  trainingSaved({ kind: 'session', sessionId: id, dayId: null, startedAt: session.started_at ? String(session.started_at) : null, endedAt: String(session.ended_at) })
}

/** "Zhbëj" i një fshirjeje. */
export type Undo = () => Promise<void>

/** Stërvitja e bërë e një seti ose seance; vetëm ajo fshihet te historiku. */
async function doneSession(store: LocalStore, id: string): Promise<LocalRow> {
  const session = await store.get('workout_sessions', id)
  if (!session || !completed(session)) throw new Error('Fshihet vetëm një stërvitje e mbyllur.')
  return session
}

const setRowsOf = (sets: readonly LocalRow[]) => sets.map((set) => ({ table: 'set_logs' as const, id: set.id }))

/**
 * "Fshi setin" (V222): fshirje e butë; segmentet janë te i njëjti rresht. Kur ishte seti i fundit i punës i ushtrimit,
 * hiqen edhe ngrohjet e tij, që ushtrimi të dalë nga stërvitja.
 */
export async function deleteSet(store: LocalStore, id: string): Promise<Undo> {
  const row = await store.get('set_logs', id)
  if (!row) throw new Error('Seti nuk ekziston.')
  await doneSession(store, String(row.session_id))
  const mine = (await store.where('set_logs', 'session_id', row.session_id)).filter((set) => set.exercise_id === row.exercise_id)
  const removed = mine.some((set) => set.id !== id && !set.is_warmup) ? [row] : mine
  await store.setDeleted(setRowsOf(removed), true)
  return () => store.setDeleted(setRowsOf(removed), false)
}

/**
 * "Fshi stërvitjen" (V222): seanca dhe setet fshihen, dhe "Zhbëj" i kthen, me një shkrim të vetëm (gjithçka ose asgjë).
 * Treguesi i programit nuk lëviz. Setet që një telefon tjetër i dërgon më vonë nuk
 * lexohen, sepse seanca mungon. Te Health Connect stërvitja hiqet dhe shkruhet sërish.
 */
export async function deleteSession(store: LocalStore, id: string): Promise<Undo> {
  const session = await doneSession(store, id)
  const sets = await store.where('set_logs', 'session_id', id)
  const rows = [...setRowsOf(sets), { table: 'workout_sessions' as const, id }]
  await store.setDeleted(rows, true)
  trainingSaved({ kind: 'removed', id })
  return async () => {
    await store.setDeleted(rows, false)
    trainingSaved({
      kind: 'session',
      sessionId: id,
      dayId: session.day_id ? String(session.day_id) : null,
      startedAt: session.started_at ? String(session.started_at) : null,
      endedAt: String(session.ended_at),
    })
  }
}
