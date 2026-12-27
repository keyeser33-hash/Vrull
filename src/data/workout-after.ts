import { localDate } from '@/lib/calendar'
import { slotTracking } from '@/program/engine'
import { FREE_SETS, freePlan, lastTimeSets } from '@/program/free-workout'
import { type LoggedSet, setDefaults } from '@/program/next-set'
import type { PlannedSlot, Tracking } from '@/program/types'
import { cancelPostponement } from './day-choice'
import { sessionWeights } from './free-session'
import { validChange } from './history'
import { OWN_RUN } from './session-days'
import { earlierSets } from './session-extras'
import type { LocalStore } from './store'
import { type ExerciseRecord, finishWorkout, saveSet, sessionForNext, toExercise, trainingSnapshot } from './training'
import { trainingSaved } from './training-saved'

// "E bëra, po e shënoj" (V74, V75): e gjithë stërvitja e radhës shënohet pas palestrës në një tabelë. Çdo set vjen i
// mbushur: ai i ruajtur në seancën e hapur, përndryshe synimi i sotëm si te seanca (`setDefaults`: pesha e javës dhe kufiri i poshtëm i intervalit). Ruajtja përdor të njëjtat rrugë si seanca (`saveSet`,
// `finishWorkout`), ndaj rekordet, peshat e javës dhe historiku i shohin setet njësoj.

const EMPTY_SET: LoggedSet = { id: '', slotId: null, setNumber: 0, weightKg: null, reps: null, seconds: null, rir: null, technique: 'none', segments: [] }

export interface AfterSet {
  /** Seti i ruajtur i seancës së hapur: ruajtja ndryshon po atë rresht. */
  id?: string
  weightKg: number | null
  reps: number | null
  seconds: number | null
}

export interface AfterRow {
  slot: PlannedSlot
  exercise: ExerciseRecord
  sets: AfterSet[]
  /** Nga vijnë vlerat: seanca e hapur ose synimi i sotëm. */
  source: 'saved' | 'plan'
}

/** Si matet rreshti: një recetë "Kohë" te një ushtrim me përsëritje matet me sekonda (V228e). */
export const afterTracking = (row: Pick<AfterRow, 'slot' | 'exercise'>): Tracking => slotTracking(row.exercise.tracking, row.slot.target)

export interface WorkoutAfter {
  /** "Java 0" ose "Faza 1 · Java 2". */
  label: string
  dayNumber: number
  dayName: string
  template: string | null
  rows: AfterRow[]
}

/** Stërvitja e radhës si tabelë e mbushur; null pa program aktiv ose kur programi ka mbaruar. */
export async function workoutAfter(store: LocalStore): Promise<WorkoutAfter | null> {
  const snapshot = await trainingSnapshot(store)
  if (!snapshot || snapshot.completed) return null
  const weights = await sessionWeights(store, snapshot)
  const { plan, session } = snapshot
  const rows: AfterRow[] = []
  for (const slot of plan.slots) {
    const exercise = snapshot.exercises[slot.exerciseId]
    if (!exercise) continue
    const weekKg = weights.get(slot.slotId)?.weightKg ?? null
    let source: AfterRow['source'] = 'plan'
    const sets: AfterSet[] = []
    // Si seanca (`setDefaults`): seti i parë merr peshën e javës dhe kufirin e poshtëm të synimit, të tjerët mbajnë
    // vlerat e setit të mëparshëm; numrat e herës së kaluar nuk hyjnë këtu (V144).
    let previous: LoggedSet | undefined
    const tracking = afterTracking({ slot, exercise })
    for (let setNumber = 1; setNumber <= slot.sets; setNumber++) {
      const saved = session?.sets.find((set) => set.slotId === slot.slotId && set.setNumber === setNumber)
      if (saved) {
        source = 'saved'
        previous = saved
        sets.push({ id: saved.id, weightKg: saved.weightKg, reps: saved.reps, seconds: saved.seconds })
        continue
      }
      const values = setDefaults(slot, previous, weekKg)
      const set: AfterSet = {
        weightKg: tracking === 'weight_reps' ? (values.weightKg > 0 ? values.weightKg : null) : null,
        reps: tracking === 'timed' ? null : values.reps,
        seconds: tracking === 'timed' ? values.seconds : null,
      }
      sets.push(set)
      previous = { ...EMPTY_SET, slotId: slot.slotId, setNumber, weightKg: set.weightKg, reps: set.reps, seconds: set.seconds, rir: values.rir }
    }
    rows.push({ slot, exercise, sets, source })
  }
  return { label: snapshot.label, dayNumber: plan.dayNumber, dayName: plan.dayName, template: snapshot.template, rows }
}

/** A mund të ruhet seti: vlera që i pranon edhe serveri (`validChange`), dhe peshë kur ushtrimi matet me peshë. */
export function validAfterSet({ weightKg, reps, seconds }: AfterSet, tracking: Tracking): boolean {
  if (tracking === 'timed') return validChange({ weightKg: null, reps: null, seconds, rir: null })
  if (tracking === 'weight_reps' && !weightKg) return false
  return validChange({ weightKg: tracking === 'weight_reps' ? weightKg : null, reps, seconds: null, rir: null })
}

type Written = Pick<AfterRow, 'slot' | 'exercise' | 'sets'>

/** Setet me vlera të plota, me numrin e rreshtit të tyre. */
const wantedSets = (rows: readonly Written[]) =>
  rows.flatMap((row) => row.sets.map((set, index) => ({ row, set, setNumber: index + 1 })).filter((item) => validAfterSet(item.set, afterTracking(row))))

/** Fundi i stërvitjes: tani për sot, mesdita (pas seteve) për një ditë të shkuar. */
const endFor = (now: Date, date: string, count: number) => (date === localDate(now) ? now.getTime() : new Date(`${date}T12:00:00`).getTime() + count * 1000)

/** Setet marrin orë njëra pas tjetrës deri te `end`, që radha e tyre të mbetet ajo e tabelës. */
async function writeSets(store: LocalStore, sessionId: string, wanted: ReturnType<typeof wantedSets>, end: number) {
  // Numri dhe vendi i një seti shtesë te baza mund të jenë ndryshe nga ata të rreshtit (V241): njihet nga id-ja.
  const saved = new Set((await store.where('set_logs', 'session_id', sessionId)).map((row) => row.id))
  for (const [index, { row, set, setNumber }] of wanted.entries()) {
    await saveSet(store, {
      id: set.id && saved.has(set.id) ? set.id : undefined,
      sessionId,
      slot: row.slot,
      setNumber,
      weightKg: afterTracking(row) === 'weight_reps' ? set.weightKg : null,
      reps: afterTracking(row) === 'timed' ? null : set.reps,
      seconds: afterTracking(row) === 'timed' ? set.seconds : null,
      technique: 'none',
      loggedAt: new Date(end - (wanted.length - index) * 1000).toISOString(),
    })
  }
}

/**
 * Ruan ushtrimet e shënuara "Bërë" dhe mbyll stërvitjen në `date` (sot ose dje, V75). Setet pa vlerë të plotë
 * kapërcehen. Seti i fundit ruhet pa teknikë (rest-pause, drop set): segmentet nuk shënohen këtu. Kthen id-në e
 * seancës, ose null kur s'ka asnjë set për të ruajtur ose s'ka stërvitje të radhës.
 */
export async function saveWorkoutAfter(store: LocalStore, date: string, rows: readonly Written[]): Promise<string | null> {
  const wanted = wantedSets(rows)
  if (wanted.length === 0) return null
  const now = store.now()
  const today = date === localDate(now)
  // Stërvitja u bë sot: një shtyrje "për nesër" nuk vlen më.
  if (today) await cancelPostponement(store)
  const sessionId = await sessionForNext(store, date)
  if (!sessionId) return null
  const end = endFor(now, date, wanted.length)
  await writeSets(store, sessionId, wanted, end)
  await finishWorkout(store, sessionId)
  // Një stërvitje e mbyllur nga tabela nuk ka kohëzgjatje të matur, edhe kur seanca ishte hapur më parë: fillimi
  // dhe mbyllja marrin të njëjtën orë, dhe përmbledhja e fsheh kohëzgjatjen.
  const at = new Date(end).toISOString()
  await store.put('workout_sessions', { id: sessionId, started_at: at, ended_at: at })
  return sessionId
}

// Stërvitja e lirë për një ditë të shkuar (V241e): e njëjta tabelë, me ushtrimet që zgjidhen aty.

/** Rreshti i një ushtrimi me setet e herës së fundit; pa të, 3 sete me kufirin e poshtëm dhe peshën bosh. Null kur s'ekziston. */
export async function freeAfterRow(store: LocalStore, exerciseId: string): Promise<AfterRow | null> {
  const stored = await store.get('exercises', exerciseId)
  if (!stored) return null
  const exercise = toExercise(stored)
  const last = lastTimeSets(await earlierSets(store, [exerciseId], ''), exerciseId)
  const [slot] = freePlan([{ exerciseId, sets: last.length || FREE_SETS }], { [exerciseId]: exercise }, last).slots
  const tracking = afterTracking({ slot, exercise })
  const empty = setDefaults(slot, undefined, null)
  const sets = Array.from({ length: slot.sets }, (_, index): AfterSet => {
    const from = last[index]
    return {
      weightKg: tracking === 'weight_reps' ? (from?.weightKg || null) : null,
      reps: tracking === 'timed' ? null : (from?.reps ?? empty.reps),
      seconds: tracking === 'timed' ? (from?.seconds ?? empty.seconds) : null,
    }
  })
  return { slot, exercise, sets, source: 'plan' }
}

/** Ruan stërvitjen e lirë të mbyllur në `date`; treguesi i programit nuk preket. Null pa asnjë set të plotë. */
export async function saveFreeAfter(store: LocalStore, date: string, rows: readonly Written[]): Promise<string | null> {
  const wanted = wantedSets(rows.map((row, position) => ({ ...row, slot: { ...row.slot, position } })))
  if (wanted.length === 0) return null
  const end = endFor(store.now(), date, wanted.length)
  const at = new Date(end).toISOString()
  const session = await store.put('workout_sessions', {
    program_id: null,
    run: OWN_RUN,
    block_id: null,
    week: null,
    day_id: null,
    date,
    status: 'completed',
    started_at: at,
    ended_at: at,
  })
  await writeSets(store, session.id, wanted, end)
  trainingSaved({ kind: 'session', sessionId: session.id, dayId: null, startedAt: at, endedAt: at })
  return session.id
}
