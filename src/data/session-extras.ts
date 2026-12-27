import { numberOrNull } from '@/lib/number'
import { type ExtraWork, NO_EXTRA, withExtraWork } from '@/program/extra-work'
import { type FreeExercise, type FreeExerciseInfo, freePlan, type FreeSet, lastTimeSets } from '@/program/free-workout'
import { lightTargetOf } from '@/program/light-week'
import type { PlannedSlot } from '@/program/types'
import { lighterSessions } from './lighter-day'
import { adaptedSessions } from './session-adapt'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { returnSessions } from './welcome-back'

// Ushtrimet dhe setet e shtuara vetëm për sot te një stërvitje e programit (V241), deri te seti i tyre i parë: rrinë në
// telefon me id-në e seancës dhe çelësin e stërvitjes, si "Më vonë" (session-order.ts). Setet e bëra janë te `set_logs`
// pa `slot_id` dhe sinkronizohen. `trainingSnapshot` i vendos te plani, që seanca, njoftimi, ora dhe widget-i të thonë të
// njëjtën gjë. Shkrimet: `extra-work.ts`.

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

/**
 * Setet e mëparshme të ushtrimeve të listës, pa këtë seancë dhe pa ato të seancave të fshira. Peshat dhe përsëritjet e një
 * seance të lehtë (java e lehtë, "Seanca më e lehtë") ose të përshtatur nuk janë "hera e fundit" (V261b); merren vetëm
 * kur ushtrimi s'ka të tjera. Seanca e parë pas pushimit (V43) kapërcehet vetëm kur pesha e saj është nën atë para saj.
 */
export async function earlierSets(store: LocalStore, exerciseIds: readonly string[], sessionId: string) {
  const sessions = new Set((await store.all('workout_sessions')).map((row) => row.id))
  const rows = await Promise.all(exerciseIds.map((id) => store.where('set_logs', 'exercise_id', id)))
  const [lighter, adapted, returns] = await Promise.all([lighterSessions(store), adaptedSessions(store), returnSessions(store)])
  return rows.flatMap((own, index) => {
    const sets = own.filter((row) => row.session_id !== sessionId && sessions.has(String(row.session_id))).map(freeSetOf)
    const full = sets.filter((set) => !lighter.has(set.sessionId) && !adapted.get(set.sessionId)?.has(set.exerciseId))
    return full.length > 0 ? withoutLighterReturn(full, exerciseIds[index], returns) : sets
  })
}

/** Pa seancën e kthimit, kur ajo është "hera e fundit" me peshë nën atë të herës para saj. */
function withoutLighterReturn(sets: ReturnType<typeof freeSetOf>[], exerciseId: string, returns: ReadonlySet<string>) {
  const last = lastTimeSets(sets, exerciseId)[0]
  if (!last || !returns.has(last.sessionId)) return sets
  const rest = sets.filter((set) => set.sessionId !== last.sessionId)
  return (lastTimeSets(rest, exerciseId)[0]?.weightKg ?? 0) > (last.weightKg ?? 0) ? rest : sets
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
    /** Java e lehtë (V234): ushtrimi i shtuar ka RIR 3 si të tjerët (V270c). */
    light?: boolean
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
    added: (list) => {
      const { slots } = freePlan(list, input.exercises, history)
      return input.light ? slots.map((slot) => ({ ...slot, target: lightTargetOf(slot.target), lightDay: true as const })) : slots
    },
  })
}
