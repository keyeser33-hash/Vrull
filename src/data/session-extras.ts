import { numberOrNull } from '@/lib/number'
import { type ExtraWork, NO_EXTRA, withExtraWork } from '@/program/extra-work'
import { type FreeExercise, type FreeExerciseInfo, freePlan, type FreeSet } from '@/program/free-workout'
import type { PlannedSlot } from '@/program/types'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Ushtrimet dhe setet e shtuara vetëm për sot te një stërvitje e programit (V241), deri te seti i tyre i parë: rrinë në
// telefon me id-në e seancës dhe çelësin e stërvitjes, si "Më vonë" (session-order.ts). Setet e bëra janë te `set_logs`
// pa `slot_id` dhe sinkronizohen. `trainingSnapshot` i vendos te plani, që seanca, njoftimi, ora dhe widget-i të thonë të
// njëjtën gjë. Skedar pa varësi nga training.ts; shkrimet: `extra-work.ts`.

export const EXTRA_WORK_KEY = 'extra-work'

export interface ExtraKey {
  sessionId: string
  workout: string
}

const listOf = (raw: unknown): FreeExercise[] =>
  (Array.isArray(raw) ? raw : []).flatMap((entry): FreeExercise[] => {
    const { exerciseId, sets } = (entry ?? {}) as Record<string, unknown>
    return typeof exerciseId === 'string' && typeof sets === 'number' && sets >= 1 ? [{ exerciseId, sets }] : []
  })

/** Puna shtesë e ruajtur për këtë seancë, ose bosh. */
export async function sessionExtras(store: LocalStore, key: ExtraKey): Promise<ExtraWork> {
  const raw = (await store.readDevice(EXTRA_WORK_KEY)) as Record<string, unknown> | null | undefined
  if (!raw || typeof raw !== 'object' || raw.sessionId !== key.sessionId || raw.workout !== key.workout) return NO_EXTRA
  const sets = Object.entries((raw.sets ?? {}) as Record<string, unknown>).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
  return { exercises: listOf(raw.exercises), sets: Object.fromEntries(sets) }
}

export async function changeExtras(store: LocalStore, key: ExtraKey, next: (work: ExtraWork) => ExtraWork) {
  await store.writeDevice(EXTRA_WORK_KEY, { ...key, ...next(await sessionExtras(store, key)) })
}

/** Seanca pa sete që rinis: puna shtesë ishte vetëm për atë ditë. */
export async function forgetExtras(store: LocalStore, key: ExtraKey) {
  if ((await sessionExtras(store, key)) !== NO_EXTRA) await store.writeDevice(EXTRA_WORK_KEY, null)
}

/** Një rresht i `set_logs` për logjikën e ushtrimeve të lira. */
export const freeSetOf = (row: LocalRow) => ({
  exerciseId: String(row.exercise_id),
  sessionId: String(row.session_id),
  position: Number(row.position),
  setNumber: Number(row.set_number),
  weightKg: numberOrNull(row.weight_kg),
  reps: numberOrNull(row.reps),
  seconds: numberOrNull(row.seconds),
  isWarmup: Boolean(row.is_warmup),
  loggedAt: String(row.logged_at),
}) satisfies FreeSet & Record<string, unknown>

/** Setet e mëparshme të disa ushtrimeve, pa këtë seancë dhe pa ato të seancave të fshira. */
export async function earlierSets(store: LocalStore, exerciseIds: readonly string[], sessionId: string) {
  const sessions = new Set((await store.all('workout_sessions')).map((row) => row.id))
  const rows = await Promise.all(exerciseIds.map((id) => store.where('set_logs', 'exercise_id', id)))
  return rows
    .flat()
    .filter((row) => row.session_id !== sessionId && sessions.has(String(row.session_id)))
    .map(freeSetOf)
}

/** Plani dhe setet e seancës me punën shtesë (`withExtraWork`). */
export async function applyExtras<S extends { id: string; slotId: string | null; exerciseId: string; setNumber: number; loggedAt: string }>(
  store: LocalStore,
  key: ExtraKey,
  input: {
    slots: PlannedSlot[]
    planned: PlannedSlot[]
    swaps: Record<string, string>
    dropped: readonly { slotId: string }[]
    rows: readonly LocalRow[]
    sets: S[]
    exercises: Readonly<Record<string, FreeExerciseInfo | undefined>>
  },
): Promise<{ slots: PlannedSlot[]; sets: S[] }> {
  const kept = await sessionExtras(store, key)
  const loose = input.rows.filter((row) => (row.slot_id ?? null) === null)
  const ids = [...new Set([...kept.exercises.map((entry) => entry.exerciseId), ...loose.map((row) => String(row.exercise_id))])]
  if (ids.length === 0 && Object.keys(kept.sets).length === 0) return withExtraWork({ ...input, dropped: input.dropped.map((slot) => slot.slotId), places: new Map(), kept, added: () => [] })
  const history = await earlierSets(store, ids, key.sessionId)
  return withExtraWork({
    ...input,
    dropped: input.dropped.map((slot) => slot.slotId),
    places: new Map(loose.map((row) => [row.id, Number(row.position)])),
    kept,
    added: (list) => freePlan(list, input.exercises, history).slots,
  })
}
