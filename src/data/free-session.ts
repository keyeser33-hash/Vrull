import { localDate } from '@/lib/calendar'
import { numberOrNull } from '@/lib/number'
import { extraSlots } from '@/program/extra-work'
import { addExercise, type FreeExercise, freeList, freePlan, freeSlotId, lastTimeSets, moveExercise, removeExercise, repeatList, setCount } from '@/program/free-workout'
import type { LibraryExercise } from '@/program/library'
import { weightStep, withinGym } from '@/program/loads'
import { freeNameOf } from '@/progress/free-name'
import { lighterWeight } from '@/progress/weekly-goals'
import { givenName } from '@/progress/workout-name'
import { lighterDay, workoutKey } from './lighter-day'
import { freeInFront, isFree, openFreeSession } from './session-days'
import { earlierSets, freeSetOf } from './session-extras'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { closeOpenSession, exerciseFromLibrary, freeDayName, toExercise, toSet, trainingHistory, type TrainingSnapshot, trainingSnapshot } from './training'
import { type StartRead, withStartWeights, type WorkoutWeight, workoutWeights } from './week-weights'
import { lighterFirstSession } from './welcome-back'

// Stërvitja e lirë (V231): një seancë pa program (`workout_sessions.program_id` null), që përdor të gjithë ekranin e
// seancës përmes një `TrainingSnapshot`-i pa program (`sessionSnapshot`). Setet, orët dhe mbyllja sinkronizohen si te çdo
// seancë. Lista e ushtrimeve (radha, numri i seteve dhe ushtrimet ende pa sete) rri në telefon me id-në e seancës, si
// "Më vonë" (`session-order.ts`); çdo ushtrim me një set të ruajtur del nga setet, ndaj telefoni i dytë e vazhdon seancën
// pa atë listë. Logjika pa bazë: `program/free-workout.ts`.

export const FREE_LIST_KEY = 'free-session'
/** Rreshtat e lirë që i krijoi ky telefon: vetëm ata ripërdoren kur janë bosh (V264b). */
const OWN_FREE_KEY = 'own-free-sessions'
/** Mjafton për boshet që mund të jenë ende të hapura. */
const OWN_FREE_KEPT = 20

interface StoredList {
  sessionId: string
  exercises: FreeExercise[]
}

function parse(raw: unknown): StoredList | null {
  if (!raw || typeof raw !== 'object') return null
  const { sessionId, exercises } = raw as Record<string, unknown>
  if (typeof sessionId !== 'string' || !Array.isArray(exercises)) return null
  return {
    sessionId,
    exercises: exercises.flatMap((entry): FreeExercise[] => {
      const { exerciseId, sets } = (entry ?? {}) as Record<string, unknown>
      return typeof exerciseId === 'string' && typeof sets === 'number' && sets >= 1 ? [{ exerciseId, sets }] : []
    }),
  }
}

async function keptList(store: LocalStore, sessionId: string): Promise<FreeExercise[]> {
  const stored = parse(await store.readDevice(FREE_LIST_KEY))
  return stored?.sessionId === sessionId ? stored.exercises : []
}

const writeList = (store: LocalStore, sessionId: string, exercises: FreeExercise[]) => store.writeDevice(FREE_LIST_KEY, { sessionId, exercises } satisfies StoredList)

async function currentList(store: LocalStore, sessionId: string): Promise<FreeExercise[]> {
  const [kept, sets] = await Promise.all([keptList(store, sessionId), store.where('set_logs', 'session_id', sessionId)])
  return freeList(kept, sets.map(freeSetOf))
}

/** Ushtrimet e një stërvitjeje të lirë: të hapurës me listën e telefonit, të mbyllurës vetëm ato me sete. */
export async function freeExercises(store: LocalStore, sessionId: string): Promise<FreeExercise[]> {
  const session = await store.get('workout_sessions', sessionId)
  if (session?.status === 'in_progress') return currentList(store, sessionId)
  return freeList([], (await store.where('set_logs', 'session_id', sessionId)).map(freeSetOf))
}

async function freeSnapshot(store: LocalStore, session: LocalRow): Promise<TrainingSnapshot> {
  const [rows, kept, exerciseRows] = await Promise.all([store.where('set_logs', 'session_id', session.id), keptList(store, session.id), store.all('exercises')])
  const exercises = Object.fromEntries(exerciseRows.map((row) => [row.id, toExercise(row)]))
  const list = freeList(kept, rows.map(freeSetOf))
  const history = await earlierSets(store, list.map((entry) => entry.exerciseId), session.id)
  const plan = freePlan(list, exercises, history)
  const sets = rows.map(toSet).map((set) => ({ ...set, slotId: freeSlotId(set.exerciseId) }))
  sets.sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  return {
    free: true,
    programId: '',
    programName: '',
    template: null,
    stateId: '',
    pointer: { run: plan.run, blockId: plan.blockId, week: plan.week, dayId: plan.dayId, completed: false },
    completed: false,
    label: '',
    blocks: [],
    plan: { ...plan, dayName: await freeDayName(store, session.id) },
    exercises,
    session: { id: session.id, startedAt: String(session.started_at), sets },
    swaps: {},
    lastRun: null,
    dropped: [],
  }
}

/**
 * Seanca që hap `/seanca`: e lira kur është e hapur, përndryshe stërvitja e radhës e programit (me seancën e saj, nëse
 * është nisur). E lexojnë seanca, njoftimi dhe widget-i; Sot dhe Programi mbeten te programi (`trainingSnapshot`).
 */
export async function sessionSnapshot(store: LocalStore): Promise<TrainingSnapshot | null> {
  const programme = await trainingSnapshot(store)
  const free = await freeInFront(store, programme?.session ?? null)
  return free ? freeSnapshot(store, free) : programme
}

/**
 * Pesha e setit të parë për çdo ushtrim: e setit të parë të herës së fundit; pa asnjë peshë të njohur, pesha e nisjes
 * (V212). Pa propozimin e §7: ai është për intervalin e javës së programit.
 */
async function freeWeights(store: LocalStore, snapshot: TrainingSnapshot): Promise<Map<string, WorkoutWeight>> {
  const { plan, exercises, session } = snapshot
  const history = await earlierSets(store, plan.slots.map((slot) => slot.exerciseId), session!.id)
  const gym = await trainingHistory(store)
  const rows = new Map<string, WorkoutWeight>()
  for (const slot of plan.slots) {
    const { tracking, equipment } = exercises[slot.exerciseId]
    if (tracking === 'timed') continue
    const mine = history.filter((set) => set.exerciseId === slot.exerciseId && (set.weightKg ?? 0) > 0)
    const previousKg = lastTimeSets(mine, slot.exerciseId)[0]?.weightKg ?? null
    // Te pesha e trupit pesha shtesë e herës së fundit vlen; pa të s'ka çfarë të propozohet.
    if (tracking !== 'weight_reps' && previousKg === null) continue
    const proposal = withinGym(
      {
        weightKg: previousKg,
        basis: previousKg !== null ? { kind: 'last_weight', weightKg: previousKg } : slot.target.kind === 'reps' ? { kind: 'choose', min: slot.target.min, max: slot.target.max } : null,
      },
      { exercise: { equipment }, steps: gym.weightSteps, maxDumbbellKg: gym.maxDumbbellKg, gymKnown: gym.gymKnown, plates: gym.plates, barKg: gym.bars?.[slot.exerciseId] },
    )
    rows.set(slot.slotId, {
      slotId: slot.slotId,
      dayId: '',
      dayNumber: 0,
      exerciseId: slot.exerciseId,
      sets: slot.sets,
      target: slot.target,
      previousKg,
      sameRange: true,
      proposal,
      decision: null,
      weightKg: proposal.weightKg,
      weekKg: null,
      start: null,
    })
  }
  if (![...rows.values()].some((row) => row.weightKg === null)) return rows
  return withStartWeights(store, { history: gym, exercises, openId: session!.id } satisfies StartRead, rows)
}

/** Pesha e propozuar e çdo vendi të seancës: ajo e javës te programi, ajo e herës së fundit te stërvitja e lirë dhe te ushtrimi i shtuar sot (V241). */
export async function sessionWeights(store: LocalStore, snapshot: TrainingSnapshot): Promise<Map<string, WorkoutWeight>> {
  if (snapshot.free) return freeWeights(store, snapshot)
  const weights = await workoutWeights(store, snapshot.plan)
  const slots = extraSlots(snapshot.plan.slots)
  if (slots.length === 0 || !snapshot.session) return weights
  const added = await freeWeights(store, { ...snapshot, plan: { ...snapshot.plan, slots } })
  return new Map([...weights, ...(await followDay(store, snapshot, added))])
}

/**
 * Ushtrimi i shtuar ndjek ditën (V270c): te java e lehtë, te kthimi nga pauza dhe te "Seanca më e lehtë" (vetëm pa RIR, si
 * ushtrimet e planit) pesha është 90%, poshtë sipas hapit; `weekKg` mban të plotën.
 */
async function followDay(store: LocalStore, snapshot: TrainingSnapshot, rows: Map<string, WorkoutWeight>): Promise<Map<string, WorkoutWeight>> {
  const { plan, exercises, pointer } = snapshot
  const session = await store.get('workout_sessions', snapshot.session!.id)
  const date = session?.date ? String(session.date).slice(0, 10) : localDate(store.now())
  const every = plan.light || (await lighterFirstSession(store, date))
  if (!every && !(await lighterDay(store, workoutKey(pointer), { startedAt: snapshot.session!.startedAt, date }))) return rows
  const { weightSteps } = await trainingHistory(store)
  return new Map(
    [...rows].map(([slotId, row]): [string, WorkoutWeight] => {
      if (row.weightKg === null || (!every && row.target.kind === 'reps' && row.target.rir)) return [slotId, row]
      const weightKg = lighterWeight(row.weightKg, weightStep(exercises[row.exerciseId].equipment, weightSteps))
      return [slotId, { ...row, weightKg, weekKg: weightKg === row.weightKg ? null : row.weightKg }]
    }),
  )
}

/**
 * Nis një stërvitje të lirë, bosh ose me ushtrimet e një tjetre. Një bosh e hapur që e krijoi ky telefon merret sërish me
 * orë të re, pa shtuar rresht. Ajo e telefonit tjetër mund të ketë sete që s'kanë ardhur ende (V264b).
 */
export async function startFreeSession(store: LocalStore, exercises: readonly FreeExercise[] = []): Promise<string> {
  const now = store.now()
  const clock = { date: localDate(now), started_at: now.toISOString() }
  const kept = await store.readDevice(OWN_FREE_KEY)
  const own = Array.isArray(kept) ? (kept as string[]) : []
  const open = (await store.all('workout_sessions')).filter((row) => row.status === 'in_progress' && isFree(row) && own.includes(row.id))
  let empty: LocalRow | undefined
  for (const row of open) if ((await store.where('set_logs', 'session_id', row.id)).length === 0) empty ??= row
  // `ended_at` bosh: e anuluara bëhet sërish e hapur.
  const session = await store.put('workout_sessions', empty ? { id: empty.id, ...clock, ended_at: null } : { program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'in_progress', ...clock })
  if (!empty) await store.writeDevice(OWN_FREE_KEY, [...own, session.id].slice(-OWN_FREE_KEPT))
  await writeList(store, session.id, [...exercises])
  return session.id
}

/** Lista e re, dhe vendi i ri i seteve të bëra: Historiku dhe telefoni i dytë e lexojnë radhën nga `position`. */
async function changeList(store: LocalStore, sessionId: string, next: (list: FreeExercise[]) => FreeExercise[]) {
  const list = next(await currentList(store, sessionId))
  await writeList(store, sessionId, list)
  const position = new Map(list.map((entry, index) => [entry.exerciseId, index]))
  for (const row of await store.where('set_logs', 'session_id', sessionId)) {
    const at = position.get(String(row.exercise_id))
    if (at !== undefined && at !== Number(row.position)) await store.put('set_logs', { id: row.id, position: at })
  }
}

/** Shton një ushtrim nga biblioteka në fund, me 3 sete; kthen id-në e ushtrimit. Ai që është aty mbetet ku është. */
export async function addFreeExercise(store: LocalStore, sessionId: string, library: LibraryExercise): Promise<string> {
  const exerciseId = await exerciseFromLibrary(store, library)
  await changeList(store, sessionId, (list) => addExercise(list, exerciseId))
  return exerciseId
}

export async function setFreeSets(store: LocalStore, sessionId: string, exerciseId: string, sets: number) {
  const done = (await store.where('set_logs', 'session_id', sessionId)).filter((row) => row.exercise_id === exerciseId).length
  await changeList(store, sessionId, (list) => setCount(list, exerciseId, sets, done))
}

export const moveFreeExercise = (store: LocalStore, sessionId: string, exerciseId: string, direction: -1 | 1) =>
  changeList(store, sessionId, (list) => moveExercise(list, exerciseId, direction))

/**
 * Videot e formës e njohin setin nga numri (`form_videos.set_number`), ndaj ndjekin çdo rinumërim. `null`: seti u fshi;
 * videoja mbetet te faqja e ushtrimit, pa set, si pas fshirjes te Historiku (V222a).
 */
async function moveVideos(store: LocalStore, sessionId: string, exerciseId: string, numberNow: (setNumber: number) => number | null) {
  const changed = (await store.where('form_videos', 'session_id', sessionId)).flatMap((row) => {
    const before = row.exercise_id === exerciseId ? numberOrNull(row.set_number) : null
    const now = before === null ? null : numberNow(before)
    return before === now ? [] : [{ id: row.id, set_number: now }]
  })
  await store.updateMany('form_videos', changed)
}

/** Heq ushtrimin me setet e tij: pa i fshirë ato, lista do ta kthente. */
export async function removeFreeExercise(store: LocalStore, sessionId: string, exerciseId: string) {
  const sets = (await store.where('set_logs', 'session_id', sessionId)).filter((row) => row.exercise_id === exerciseId)
  if (sets.length > 0) await store.setDeleted(sets.map((row) => ({ table: 'set_logs' as const, id: row.id })), true)
  await moveVideos(store, sessionId, exerciseId, () => null)
  await changeList(store, sessionId, (list) => removeExercise(list, exerciseId))
}

/**
 * Heq një set të bërë të stërvitjes së hapur. Të tjerët rinumërohen: seti i radhës merr numrin pas atyre të bërë, dhe një
 * vrimë do ta shkruante mbi një që ekziston. Videot ndjekin setin e tyre, edhe ajo e setit të radhës, ende pa u ruajtur.
 */
export async function removeFreeSet(store: LocalStore, setId: string) {
  const row = await store.get('set_logs', setId)
  if (!row) return
  await store.remove('set_logs', setId)
  const rest = (await store.where('set_logs', 'session_id', row.session_id))
    .filter((other) => other.exercise_id === row.exercise_id)
    .sort((a, b) => Number(a.set_number) - Number(b.set_number) || String(a.logged_at).localeCompare(String(b.logged_at)))
  const numbers = new Map<number, number>()
  for (const [index, other] of rest.entries()) if (!numbers.has(Number(other.set_number))) numbers.set(Number(other.set_number), index + 1)
  const last = Math.max(Number(row.set_number), ...numbers.keys())
  await store.updateMany('set_logs', rest.flatMap((other, index) => (Number(other.set_number) === index + 1 ? [] : [{ id: other.id, set_number: index + 1 }])))
  await moveVideos(store, String(row.session_id), String(row.exercise_id), (before) => numbers.get(before) ?? (before > last ? before - last + rest.length : null))
}

/**
 * "Hiqe": një stërvitje e lirë pa asnjë set anulohet si çdo seancë (V251b, V264b); rreshti nuk fshihet, se telefoni tjetër
 * mund t'i ketë setet. Me sete nuk preket: ajo mbyllet, dhe fshihet nga Historiku.
 */
export async function discardFreeSession(store: LocalStore, sessionId: string) {
  const session = await store.get('workout_sessions', sessionId)
  if (!session || !isFree(session) || session.status !== 'in_progress') return
  if ((await store.where('set_logs', 'session_id', sessionId)).length > 0) return
  const ended = Math.max(store.now().getTime(), Date.parse(String(session.started_at)) || 0)
  await store.put('workout_sessions', { id: sessionId, ended_at: new Date(ended).toISOString() })
}

export interface OpenBefore {
  id: string
  free: boolean
  dayName: string
  template: string | null
  sets: number
}

/**
 * Seanca e hapur për të cilën pyet nisja e një tjetre (V231e): ajo me sete, ose e lira me ushtrime të zgjedhura. Një bosh
 * nuk pyet: tjetra ia zë vendin (`leftBehind`). `starting` 'programme': vetëm e lira, se e programit vazhdon vetë.
 */
export async function openBefore(store: LocalStore, starting: 'programme' | 'free'): Promise<OpenBefore | null> {
  const free = await openFreeSession(store)
  if (free) {
    const [sets, list] = await Promise.all([store.where('set_logs', 'session_id', free.id), currentList(store, free.id)])
    if (sets.length > 0 || list.length > 0) return { id: free.id, free: true, dayName: await freeDayName(store, free.id), template: null, sets: sets.length }
  }
  if (starting === 'programme') return null
  const programme = await trainingSnapshot(store)
  const sets = programme?.session?.sets.length ?? 0
  return programme?.session && sets > 0 ? { id: programme.session.id, free: false, dayName: programme.plan.dayName, template: programme.template, sets } : null
}

/** "Mbylle dhe nis": ajo me sete mbyllet si e bërë te seti i fundit (V97a), e lira pa sete hiqet. */
export async function closeBefore(store: LocalStore, sessionId: string) {
  await closeOpenSession(store, sessionId)
  await discardFreeSession(store, sessionId)
}

export interface FreeWorkout {
  id: string
  date: string
  dayName: string
  exercises: FreeExercise[]
  /** Emrat e ushtrimeve, me radhën e tyre. */
  names: string[]
}

/** Kaq stërvitje të ndryshme ofron fleta; të tjerat mbeten te Historiku. */
const REPEAT_MOST = 8

/** Stërvitjet e lira të bëra, për "Përsërite": më e reja e para, një herë për të njëjtat ushtrime. */
export async function freeWorkouts(store: LocalStore): Promise<FreeWorkout[]> {
  const [sessions, exerciseRows] = await Promise.all([store.all('workout_sessions'), store.all('exercises')])
  const primary = new Map(exerciseRows.map((row) => [row.id, (row.primary_muscles as string[] | undefined) ?? []]))
  const names = new Map(exerciseRows.map((row) => [row.id, String(row.name)]))
  const closed = sessions.filter((row) => isFree(row) && row.status === 'completed' && row.ended_at).sort((a, b) => String(b.ended_at).localeCompare(String(a.ended_at)))
  const found: FreeWorkout[] = []
  const seen = new Set<string>()
  for (const session of closed) {
    const sets = (await store.where('set_logs', 'session_id', session.id)).map(freeSetOf).filter((set) => !set.isWarmup && primary.has(set.exerciseId))
    const exercises = repeatList(sets)
    const key = exercises.map((entry) => entry.exerciseId).sort().join()
    if (exercises.length === 0 || seen.has(key)) continue
    seen.add(key)
    found.push({ id: session.id, date: String(session.date).slice(0, 10), dayName: givenName(session.notes) ?? freeNameOf(sets, primary), exercises, names: exercises.map((entry) => names.get(entry.exerciseId)!) })
    if (found.length === REPEAT_MOST) break
  }
  return found
}
