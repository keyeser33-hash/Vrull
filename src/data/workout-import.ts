import type { ImportedKind, ImportedWorkout } from '@/files/workout-csv'
import { localDate } from '@/lib/calendar'
import { type CatalogItem, filterCatalog, normalName } from '@/program/exercise-catalog'
import type { LibraryExercise } from '@/program/library'
import type { Equipment, Tracking } from '@/program/types'
import { exerciseCatalog } from './exercises'
import { naturalId } from './natural-id'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { exerciseFromLibrary } from './training'
import type { TableName } from './tables'

// Importi nga Hevy dhe Strong te baza lokale (V236b). Seancat hyjnë si stërvitje të lira (V231) me `created_at` të
// kohës së importit, ndaj `isAddedAfter` i lë jashtë qëllimeve, vargut dhe arritjeve; rekordet dalin nga setet. Id-të
// vijnë nga përmbajtja: i njëjti skedar dy herë nuk shton asgjë. `user_settings.reminders.workout_import` mban çfarë
// krijoi importi, që "Hiqe importin" t'i heqë pikërisht ato.

const KEY = 'workout_import'
/** Sete për transaksion: ekrani mbetet i gjallë dhe tregon sa kanë mbetur. */
const CHUNK = 500

// ——— Përputhja e emrave ———

const EQUIPMENT: Record<string, { equipment: Equipment; word: string }> = {
  barbell: { equipment: 'barbell', word: 'barbell' },
  'ez bar': { equipment: 'ez_bar', word: 'ez bar' },
  dumbbell: { equipment: 'dumbbell', word: 'dumbbell' },
  dumbbells: { equipment: 'dumbbell', word: 'dumbbell' },
  cable: { equipment: 'cable', word: 'cable' },
  machine: { equipment: 'machine', word: 'machine' },
  'smith machine': { equipment: 'machine', word: 'smith machine' },
  kettlebell: { equipment: 'kettlebell', word: 'kettlebell' },
  band: { equipment: 'band', word: 'band' },
  'resistance band': { equipment: 'band', word: 'band' },
  bodyweight: { equipment: 'bodyweight', word: '' },
  assisted: { equipment: 'machine', word: 'assisted' },
  weighted: { equipment: 'bodyweight', word: 'weighted' },
  plate: { equipment: 'other', word: 'plate' },
}

/** Emrat e shpeshtë të Hevy dhe Strong që kërkimi i vetëm s'i gjen te emri i duhur i bibliotekës. */
const COMMON: Record<string, string> = {
  'bench press barbell': 'Barbell_Bench_Press_-_Medium_Grip',
  'incline bench press barbell': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'bench press dumbbell': 'Dumbbell_Bench_Press',
  'squat barbell': 'Barbell_Squat',
  'deadlift barbell': 'Barbell_Deadlift',
  'romanian deadlift barbell': 'Romanian_Deadlift',
  'overhead press barbell': 'Barbell_Shoulder_Press',
  'overhead press dumbbell': 'Dumbbell_Shoulder_Press',
  'shoulder press dumbbell': 'Dumbbell_Shoulder_Press',
  'bent over row barbell': 'Bent_Over_Barbell_Row',
  'lat pulldown cable': 'Wide-Grip_Lat_Pulldown',
  'seated row cable': 'Seated_Cable_Rows',
  'seated cable row': 'Seated_Cable_Rows',
  'lateral raise dumbbell': 'Side_Lateral_Raise',
  'bicep curl barbell': 'Barbell_Curl',
  'bicep curl dumbbell': 'Dumbbell_Bicep_Curl',
  'hammer curl dumbbell': 'Hammer_Curls',
  'triceps pushdown cable': 'Triceps_Pushdown',
  'leg extension machine': 'Leg_Extensions',
  'lying leg curl machine': 'Lying_Leg_Curls',
  'seated leg curl machine': 'Seated_Leg_Curl',
  'leg press machine': 'Leg_Press',
  'incline bench press dumbbell': 'Incline_Dumbbell_Press',
  'preacher curl barbell': 'Preacher_Curl',
  'lat pulldown machine': 'Wide-Grip_Lat_Pulldown',
  'bulgarian split squat': 'Split_Squat_with_Dumbbells',
  'triceps dip': 'Dips_-_Triceps_Version',
  'pull up': 'Pullups',
  'push up': 'Pushups',
}

/** Emri pa shenja: "Bench Press (Barbell)" = "bench press barbell". */
const plain = (name: string) => normalName(name.replace(/[^\p{L}\p{N}]+/gu, ' '))

/** "Bench Press (Barbell)" → baza dhe pajisja. */
function splitName(name: string) {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(name)
  const found = match ? EQUIPMENT[normalName(match[2])] : undefined
  return found ? { base: match![1], ...found } : { base: name, equipment: null, word: '' }
}

export interface NameMatch {
  /** Emri siç është te skedari. */
  name: string
  /** E sigurt (i njëjti emër): merret pa pyetur. */
  exact: CatalogItem | null
  /** Propozimi më i mirë i bibliotekës kur s'ka të sigurt. */
  proposal: CatalogItem | null
  equipment: Equipment
  sets: number
}

export function matchName(name: string, items: CatalogItem[]): Omit<NameMatch, 'sets'> {
  const { base, equipment, word } = splitName(name)
  const full = plain(word ? `${word} ${base}` : base)
  const wanted = new Set([plain(name), full])
  const exact = items.filter((item) => !item.removed && [item.name, item.alias].some((entry) => entry && wanted.has(plain(entry))))
  const result = { name, equipment: equipment ?? ('other' as Equipment) }
  // I yti ose ai në telefon para atij të bibliotekës, që historia të mbetet bashkë.
  if (exact.length > 0) return { ...result, exact: exact.find((item) => item.exerciseId) ?? exact[0], proposal: null }
  const common = items.find((item) => item.libraryId === COMMON[plain(name)])
  if (common) return { ...result, exact: null, proposal: common }
  const words = full.split(' ')
  for (const query of [full, plain(base)]) {
    const found = filterCatalog(items, { query }).slice(0, 12)
    if (found.length === 0) continue
    // Nga më të afërtit, ai me më pak fjalë të tepërta dhe me pajisjen e emrit.
    const extra = (item: CatalogItem) => plain(item.name).split(' ').filter((entry) => !words.includes(entry)).length + (equipment && item.equipment !== equipment ? 3 : 0) - (item.exerciseId ? 1 : 0)
    return { ...result, exact: null, proposal: found.reduce((best, item) => (extra(item) < extra(best) ? item : best)) }
  }
  return { ...result, exact: null, proposal: null }
}

/** Çdo emër ushtrimi i skedarit, me përputhjen e tij; më të shpeshtit të parët. */
export async function matchNames(store: LocalStore, workouts: ImportedWorkout[]): Promise<{ matches: NameMatch[]; items: CatalogItem[] }> {
  const { items } = await exerciseCatalog(store)
  const sets = new Map<string, number>()
  for (const workout of workouts) for (const exercise of workout.exercises) sets.set(exercise.name, (sets.get(exercise.name) ?? 0) + exercise.sets.length)
  const matches = [...sets].map(([name, count]) => ({ ...matchName(name, items), sets: count })).sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name))
  return { matches, items }
}

/** Zgjedhja për një emër: ushtrimi i listës, ose null = ushtrim i vet me emrin e skedarit. */
export type Choices = ReadonlyMap<string, CatalogItem | null>

export const defaultChoices = (matches: NameMatch[]): Map<string, CatalogItem | null> => new Map(matches.map((match) => [match.name, match.exact ?? match.proposal]))

// ——— Shkrimi ———

interface ImportRecord {
  sessions: string[]
  exercises: string[]
}

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [])

function parseRecord(reminders: unknown): ImportRecord {
  const value = reminders && typeof reminders === 'object' ? (reminders as Record<string, unknown>)[KEY] : null
  const { sessions, exercises } = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return { sessions: texts(sessions), exercises: texts(exercises) }
}

async function saveRecord(store: LocalStore, next: (current: ImportRecord) => ImportRecord | undefined) {
  const row = (await settingsRow(store)) ?? (await store.put('user_settings', {}))
  await store.patchKeys('user_settings', row.id, 'reminders', (reminders) => ({ [KEY]: next(parseRecord(reminders)) }))
}

const sessionId = (userId: string, workout: ImportedWorkout) => naturalId(['import', userId, workout.key])

/** Sa nga stërvitjet e skedarit janë tashmë këtu. */
export async function alreadyImported(store: LocalStore, workouts: ImportedWorkout[]): Promise<number> {
  const userId = store.userId() ?? ''
  const [sessions, sets] = await Promise.all([store.all('workout_sessions'), store.all('set_logs')])
  const withSets = new Set(sets.map((row) => String(row.session_id)))
  const here = new Set(sessions.filter((row) => withSets.has(row.id)).map((row) => row.id))
  const ids = await Promise.all(workouts.map((workout) => sessionId(userId, workout)))
  return ids.filter((id) => here.has(id)).length
}

/** Mënyra e regjistrimit të një ushtrimi të ri, nga setet e tij te skedari. */
function trackingOf(workouts: ImportedWorkout[], name: string): Tracking {
  const sets = workouts.flatMap((workout) => workout.exercises.filter((exercise) => exercise.name === name).flatMap((exercise) => exercise.sets))
  if (sets.every((set) => set.reps === null)) return 'timed'
  return sets.some((set) => (set.weightKg ?? 0) > 0) ? 'weight_reps' : 'bodyweight_reps'
}

const TECHNIQUE: Record<ImportedKind, string> = { normal: 'none', warmup: 'none', drop: 'drop_set', failure: 'to_failure' }

const asLibrary = (item: CatalogItem): LibraryExercise => ({
  id: item.libraryId!,
  name: item.name,
  equipment: item.equipment,
  primary: [],
  secondary: [],
})

export interface ImportResult {
  workouts: number
  sets: number
  exercises: number
}

/** Shton stërvitjet që mungojnë. `progress`: sete të shkruara nga gjithsej. */
export async function importWorkouts(
  store: LocalStore,
  workouts: ImportedWorkout[],
  matches: NameMatch[],
  choices: Choices,
  library: LibraryExercise[],
  progress: (done: number, total: number) => void = () => {},
): Promise<ImportResult> {
  const userId = store.userId() ?? ''
  const byLibrary = new Map(library.map((entry) => [entry.id, entry]))
  const [sessionRows, setRows, exerciseRows] = await Promise.all([store.all('workout_sessions'), store.all('set_logs'), store.all('exercises')])
  // Një seancë me sete është e plotë: mbetet siç e ka përdoruesi. Pa sete mbetet vetëm pas një importi të ndërprerë.
  const withSets = new Set(setRows.map((row) => String(row.session_id)))
  const complete = new Set(sessionRows.filter((row) => withSets.has(row.id)).map((row) => row.id))
  const haveExercise = new Set(exerciseRows.map((row) => row.id))

  const exerciseIds = new Map<string, string>()
  const made: string[] = []
  for (const match of matches) {
    const item = choices.get(match.name) ?? null
    let id: string
    if (item?.exerciseId) id = item.exerciseId
    else if (item?.libraryId) id = await exerciseFromLibrary(store, byLibrary.get(item.libraryId) ?? asLibrary(item))
    else {
      id = await naturalId(['import-exercise', userId, normalName(match.name)])
      if (!haveExercise.has(id)) {
        await store.insertMany(
          'exercises',
          [{ id, library_id: null, name: match.name.slice(0, 120), equipment: match.equipment, tracking: trackingOf(workouts, match.name), primary_muscles: [], secondary_muscles: [] }],
          { revive: true },
        )
      }
    }
    if (!haveExercise.has(id)) made.push(id)
    exerciseIds.set(match.name, id)
  }

  const now = store.now().getTime()
  interface Row extends Record<string, unknown> {
    id: string
  }
  const pending: { session: Row; sets: Row[] }[] = []
  for (const workout of workouts) {
    const id = await sessionId(userId, workout)
    if (complete.has(id)) continue
    // Mbyllja rri para kohës së importit, që `isAddedAfter` ta njohë edhe kur ora e app-it tjetër ishte përpara.
    const startedAt = Math.min(workout.startedAt.getTime(), now - 1000)
    const endedAt = Math.min(Math.max(workout.endedAt.getTime(), startedAt), now - 1000)
    const numbers = new Map<string, number>()
    const ofName = new Map<string, number>()
    const sets: Row[] = []
    for (const [position, exercise] of workout.exercises.entries()) {
      const exerciseId = exerciseIds.get(exercise.name)!
      for (const set of exercise.sets) {
        const ordinal = (ofName.get(exercise.name) ?? 0) + 1
        ofName.set(exercise.name, ordinal)
        const number = (numbers.get(exerciseId) ?? 0) + 1
        numbers.set(exerciseId, number)
        sets.push({
          id: await naturalId(['import-set', id, exercise.name, ordinal]),
          session_id: id,
          slot_id: null,
          exercise_id: exerciseId,
          position,
          set_number: number,
          weight_kg: set.weightKg,
          reps: set.reps,
          seconds: set.seconds,
          rpe: set.rpe,
          rir: set.rpe === null ? null : Math.max(0, Math.min(10, Math.round(10 - set.rpe))),
          technique: TECHNIQUE[set.kind],
          segments: null,
          is_warmup: set.kind === 'warmup',
          notes: set.note,
          logged_at: new Date(Math.min(startedAt + sets.length * 1000, endedAt)).toISOString(),
        })
      }
    }
    pending.push({
      session: {
        id,
        program_id: null,
        run: null,
        block_id: null,
        week: null,
        day_id: null,
        status: 'completed',
        date: localDate(new Date(startedAt)),
        started_at: new Date(startedAt).toISOString(),
        ended_at: new Date(endedAt).toISOString(),
        notes: workout.notes,
      },
      sets,
    })
  }

  // Shënimi i importit para rreshtave: një import i ndërprerë hiqet ose plotësohet.
  if (pending.length > 0 || made.length > 0) {
    await saveRecord(store, (current) => ({
      sessions: [...new Set([...current.sessions, ...pending.map((entry) => entry.session.id)])],
      exercises: [...new Set([...current.exercises, ...made])],
    }))
  }
  const total = pending.reduce((sum, entry) => sum + entry.sets.length, 0)
  let done = 0
  progress(done, total)
  for (let start = 0; start < pending.length; ) {
    // Seanca të plota në çdo pjesë: një seancë ose i ka të gjitha setet, ose asnjë.
    let end = start
    const sets: Row[] = []
    while (end < pending.length && sets.length < CHUNK) sets.push(...pending[end++].sets)
    await store.insertMany('workout_sessions', pending.slice(start, end).map((entry) => entry.session), { revive: true })
    await store.insertMany('set_logs', sets, { revive: true })
    start = end
    done += sets.length
    progress(done, total)
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { workouts: pending.length, sets: total, exercises: made.length }
}

// ——— "Hiqe importin" ———

/** Sa stërvitje dhe sete të importuara janë ende këtu; null kur s'ka asnjë. */
export async function importedSummary(store: LocalStore): Promise<{ workouts: number; sets: number } | null> {
  const record = parseRecord((await settingsRow(store))?.reminders)
  if (record.sessions.length === 0) return null
  const mine = new Set(record.sessions)
  const workouts = (await store.all('workout_sessions')).filter((row) => mine.has(row.id)).length
  if (workouts === 0) return null
  return { workouts, sets: (await store.all('set_logs')).filter((row) => mine.has(String(row.session_id))).length }
}

/** Tabelat që tregojnë një ushtrim: një ushtrim i importit që përdoret diku mbetet. */
const USES: readonly TableName[] = ['set_logs', 'program_slots', 'slot_prescriptions', 'one_rm_overrides', 'week_weights', 'form_videos']

export async function removeImport(store: LocalStore) {
  const settings = await settingsRow(store)
  const record = parseRecord(settings?.reminders)
  const sessions = new Set(record.sessions)
  const [sessionRows, exerciseRows, ...uses] = await Promise.all([store.all('workout_sessions'), store.all('exercises'), ...USES.map((table) => store.all(table))])
  const gone = [
    ...sessionRows.filter((row) => sessions.has(row.id)).map((row) => ({ table: 'workout_sessions' as TableName, id: row.id })),
    ...uses[0].filter((row) => sessions.has(String(row.session_id))).map((row) => ({ table: 'set_logs' as TableName, id: row.id })),
  ]
  const goneIds = new Set(gone.map((row) => row.id))
  const used = new Set(uses.flat().filter((row) => !goneIds.has(row.id)).map((row) => String(row.exercise_id)))
  // Qëllimet e forcës rrinë te cilësimet me id-në e ushtrimit.
  const kept = JSON.stringify({ ...((settings?.reminders ?? {}) as object), [KEY]: undefined })
  const made = new Set(record.exercises)
  const unused = exerciseRows.filter((row) => made.has(row.id) && !used.has(row.id) && !kept.includes(row.id) && !row.notes && !row.video_url)
  await store.setDeleted([...gone, ...unused.map((row) => ({ table: 'exercises' as TableName, id: row.id }))], true)
  await saveRecord(store, () => undefined)
}

