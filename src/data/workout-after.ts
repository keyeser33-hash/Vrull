import { localDate } from '@/lib/calendar'
import { fitSlot, slotTracking } from '@/program/engine'
import { setSlotId } from '@/program/extra-work'
import { FREE_SETS, freePlan, lastTimeSets } from '@/program/free-workout'
import { type LoggedSet, setDefaults } from '@/program/next-set'
import type { PlannedSlot, Technique, Tracking } from '@/program/types'
import { storedNumber } from './added-sets'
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
  /** Numri i setit kur rreshti mban vetëm një pjesë të seteve të vendit (V270b); pa të, vendi te rreshti. */
  setNumber?: number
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
    // Pas një ndërrimi në mes të ushtrimit (V270b): një rresht për çdo ushtrim të bërë te vendi, me numrat e vet.
    const logged = (session?.sets ?? []).filter((set) => set.slotId === slot.slotId).sort((a, b) => a.setNumber - b.setNumber)
    const before = logged.filter((set) => set.exerciseId !== slot.exerciseId)
    for (const exerciseId of new Set(before.map((set) => set.exerciseId))) {
      const earlier = snapshot.exercises[exerciseId]
      if (!earlier) continue
      const own = before.filter((set) => set.exerciseId === exerciseId)
      rows.push({
        // Synimi sipas ushtrimit që u bë: ai i ri mund të matet me sekonda.
        slot: fitSlot({ ...slot, exerciseId, sets: own.length }, earlier.tracking),
        exercise: earlier,
        sets: own.map((set) => ({ id: set.id, setNumber: set.setNumber, weightKg: set.weightKg, reps: set.reps, seconds: set.seconds })),
        source: 'saved',
      })
    }
    let source: AfterRow['source'] = 'plan'
    const sets: AfterSet[] = []
    // Si seanca (`setDefaults`): seti i parë merr peshën e javës dhe kufirin e poshtëm të synimit, të tjerët mbajnë
    // vlerat e setit të mëparshëm; numrat e herës së kaluar nuk hyjnë këtu (V144).
    let previous: LoggedSet | undefined
    const tracking = afterTracking({ slot, exercise })
    const taken = new Set(before.map((set) => set.setNumber))
    const numbered = before.length > 0
    for (let setNumber = 1; setNumber <= slot.sets; setNumber++) {
      if (taken.has(setNumber)) continue
      const saved = logged.find((set) => set.setNumber === setNumber)
      if (saved) {
        source = 'saved'
        previous = saved
        sets.push({ id: saved.id, ...(numbered && { setNumber }), weightKg: saved.weightKg, reps: saved.reps, seconds: saved.seconds })
        continue
      }
      const values = setDefaults(slot, previous, weekKg)
      const set: AfterSet = {
        ...(numbered && { setNumber }),
        weightKg: tracking === 'weight_reps' ? (values.weightKg > 0 ? values.weightKg : null) : null,
        reps: tracking === 'timed' ? null : values.reps,
        seconds: tracking === 'timed' ? values.seconds : null,
      }
      sets.push(set)
      previous = { ...EMPTY_SET, slotId: slot.slotId, setNumber, weightKg: set.weightKg, reps: set.reps, seconds: set.seconds, rir: values.rir }
    }
    if (sets.length > 0) rows.push({ slot, exercise, sets, source })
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
  rows.flatMap((row) => row.sets.map((set, index) => ({ row, set, setNumber: set.setNumber ?? index + 1 })).filter((item) => validAfterSet(item.set, afterTracking(row))))

/** Fundi i stërvitjes: tani për sot, mesdita (pas seteve) për një ditë të shkuar. */
const endFor = (now: Date, date: string, count: number) => (date === localDate(now) ? now.getTime() : noonOf(date) + count * 1000)

const noonOf = (date: string) => new Date(`${date}T12:00:00`).getTime()

/**
 * Shkruan setet e tabelës dhe kthen id-të sipas radhës së saj. Të rejat marrin orë njëra pas tjetrës deri te `end`, që kjo
 * radhë të mbetet. Setet e ruajtura te seanca (V251a): të pandryshuarat mbeten siç janë, të ndryshuarat mbajnë RIR-in,
 * teknikën, shënimin dhe ushtrimin me të cilin u bënë.
 */
async function writeSets(store: LocalStore, sessionId: string, wanted: ReturnType<typeof wantedSets>, end: number): Promise<string[]> {
  const logged = await store.where('set_logs', 'session_id', sessionId)
  // Numri dhe vendi i një seti shtesë te baza mund të jenë ndryshe nga ata të rreshtit (V241): njihet nga id-ja.
  const savedOf = ({ row, set, setNumber }: (typeof wanted)[number]) => {
    const slotId = setSlotId(row.slot, setNumber)
    return (
      logged.find((entry) => entry.id === set.id) ??
      logged.find(
        (entry) => (entry.slot_id ?? null) === slotId && Number(entry.set_number) === storedNumber(logged, row.slot, setNumber) && (slotId !== null || (entry.exercise_id === row.slot.exerciseId && Number(entry.position) === row.slot.position)),
      )
    )
  }
  const ids: string[] = []
  for (const [index, item] of wanted.entries()) {
    const { row, set, setNumber } = item
    const existing = savedOf(item)
    const values = {
      weightKg: afterTracking(row) === 'weight_reps' ? set.weightKg : null,
      reps: afterTracking(row) === 'timed' ? null : set.reps,
      seconds: afterTracking(row) === 'timed' ? set.seconds : null,
    }
    // Null te `values`: kjo fushë nuk matet te ky ushtrim.
    const same = (kept: unknown, value: number | null) => value === null || kept === value
    if (existing && same(existing.weight_kg, values.weightKg) && same(existing.reps, values.reps) && same(existing.seconds, values.seconds)) {
      ids.push(existing.id)
      continue
    }
    const written = await saveSet(store, {
      id: existing?.id,
      sessionId,
      slot: existing ? { ...row.slot, exerciseId: String(existing.exercise_id), position: Number(existing.position) } : row.slot,
      setNumber,
      ...values,
      rir: (existing?.rir as number | null | undefined) ?? null,
      rpe: (existing?.rpe as number | null | undefined) ?? null,
      technique: (existing?.technique as Technique['type'] | undefined) ?? 'none',
      notes: (existing?.notes as string | null | undefined) ?? null,
      loggedAt: new Date(end - (wanted.length - index) * 1000).toISOString(),
    })
    ids.push(written.id)
  }
  return ids
}

/** "Dje" (V251a): gjithë seanca shkon te ajo ditë. Setet jashtë tabelës të parat, pastaj ato të tabelës me radhën e saj. */
async function moveToDay(store: LocalStore, sessionId: string, table: readonly string[], noon: number) {
  const all = await store.where('set_logs', 'session_id', sessionId)
  const others = all
    .filter((set) => !table.includes(set.id))
    .sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
    .map((set) => set.id)
  for (const [index, id] of [...others, ...table].entries()) {
    await store.put('set_logs', { id, logged_at: new Date(noon + index * 1000).toISOString() })
  }
}

/**
 * Ruan ushtrimet e shënuara "Bërë" dhe mbyll stërvitjen në `date` (sot ose dje, V75). Setet pa vlerë të plotë
 * kapërcehen. Një set i ri i fundit ruhet pa teknikë (rest-pause, drop set): segmentet nuk shënohen këtu. Kthen id-në e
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
  const logged = (await store.where('set_logs', 'session_id', sessionId)).length
  const end = endFor(now, date, logged + wanted.length)
  const table = await writeSets(store, sessionId, wanted, end)
  if (!today) await moveToDay(store, sessionId, table, noonOf(date))
  // Një stërvitje e mbyllur nga tabela nuk ka kohëzgjatje të matur, edhe kur seanca ishte hapur më parë: fillimi
  // dhe mbyllja marrin të njëjtën orë, dhe përmbledhja e fsheh kohëzgjatjen.
  // Dita dhe ora hyjnë para mbylljes, që edhe Health Connect t'i marrë ato të rreshtit (V251a).
  await store.put('workout_sessions', { id: sessionId, started_at: new Date(end).toISOString(), ...(today ? {} : { date }) })
  await finishWorkout(store, sessionId, new Date(end))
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
  const id = crypto.randomUUID()
  // Një transaksion i vetëm (V264f): app-i i mbyllur në mes nuk lë gjysmë stërvitjeje.
  await store.insertTables([
    { table: 'workout_sessions', rows: [{ id, program_id: null, run: OWN_RUN, block_id: null, week: null, day_id: null, date, status: 'completed', started_at: at, ended_at: at }] },
    {
      table: 'set_logs',
      // Te stërvitja e lirë s'ka slot, ndaj rreshti i setit është si te `saveSet` me `slot_id` bosh.
      rows: wanted.map(({ row, set, setNumber }, index) => ({
        session_id: id,
        slot_id: null,
        exercise_id: row.slot.exerciseId,
        position: row.slot.position,
        set_number: setNumber,
        weight_kg: afterTracking(row) === 'weight_reps' ? set.weightKg : null,
        reps: afterTracking(row) === 'timed' ? null : set.reps,
        seconds: afterTracking(row) === 'timed' ? set.seconds : null,
        rir: null,
        rpe: null,
        technique: 'none',
        segments: null,
        notes: null,
        logged_at: new Date(end - (wanted.length - index) * 1000).toISOString(),
      })),
    },
  ])
  trainingSaved({ kind: 'session', sessionId: id, dayId: null, startedAt: at, endedAt: at })
  return id
}
