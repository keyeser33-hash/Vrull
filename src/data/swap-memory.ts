import { libraryGroupsOf } from '@/program/exercise-catalog'
import type { LibraryExercise } from '@/program/library'
import type { Equipment } from '@/program/types'
import { sessionAdapt } from './session-adapt'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Ndërrimi që mbahet mend (V243). Një "Vetëm sot" shënohet kur zgjidhet, te `user_settings.reminders.swap_log`
// (slotId → [seanca, ushtrimi]), që sinkronizohet: programi i sotëm nuk thotë dot se çfarë ishte ndërrim kur u
// ruajt seti, dhe përshtatja e një telefoni tjetër nuk dallohet nga setet. Peshat dhe datat vijnë nga `set_logs`.
// "Mbaje për gjithë fazën?" pyetet një herë për slot dhe zëvendësues, te ndërrimi i dytë; përgjigjja rri te
// `reminders.swap_keep` (slotId:exerciseId → seanca ku u pyet, ose 'no' / 'yes').

const LOG_KEY = 'swap_log'
const KEY = 'swap_keep'
/** Ndërrimet e fundit që mbahen për një slot. */
const LOG_LIMIT = 20

type Entry = [sessionId: string, exerciseId: string]

async function reminder<T>(store: LocalStore, key: string): Promise<Record<string, T>> {
  const raw = ((await settingsRow(store))?.reminders as Record<string, unknown> | null | undefined)?.[key]
  return raw && typeof raw === 'object' ? (raw as Record<string, T>) : {}
}

/** Shënon një "Vetëm sot"; thirret nga `swapExerciseToday`, jo nga "Për gjithë fazën" as nga përshtatja. */
export async function rememberSwap(store: LocalStore, { slotId, sessionId, exerciseId }: { slotId: string; sessionId: string; exerciseId: string }) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => {
    const log = (current[LOG_KEY] ?? {}) as Record<string, Entry[]>
    const others = (log[slotId] ?? []).filter(([session, exercise]) => session !== sessionId || exercise !== exerciseId)
    return { [LOG_KEY]: { ...log, [slotId]: [...others, [sessionId, exerciseId]].slice(-LOG_LIMIT) } }
  })
}

export interface PastSwap {
  exerciseId: string
  sessionId: string
  /** Pesha më e madhe e atij ushtrimi në atë seancë; null pa peshë. */
  weightKg: number | null
  /** Seti i fundit (ISO). */
  at: string
}

/** Ndërrimet "Vetëm sot" të slotit që kanë sete, në seancat e tjera, nga më i riu. */
export async function pastSwaps(store: LocalStore, slotId: string, exceptSession: string | null = null): Promise<PastSwap[]> {
  const swapped = new Set(((await reminder<Entry[]>(store, LOG_KEY))[slotId] ?? []).map(([session, exercise]) => `${session}:${exercise}`))
  if (!swapped.size) return []
  const sessions = new Set((await store.all('workout_sessions')).map((session) => session.id))
  const found = new Map<string, PastSwap>()
  for (const set of await store.all('set_logs')) {
    const sessionId = String(set.session_id)
    const exerciseId = String(set.exercise_id)
    const key = `${sessionId}:${exerciseId}`
    if (set.slot_id !== slotId || sessionId === exceptSession || !sessions.has(sessionId) || !swapped.has(key)) continue
    const at = String(set.logged_at)
    const previous = found.get(key)
    const weight = set.weight_kg === null || set.weight_kg === undefined ? null : Number(set.weight_kg)
    found.set(key, {
      exerciseId,
      sessionId,
      weightKg: weight === null ? (previous?.weightKg ?? null) : Math.max(weight, previous?.weightKg ?? 0),
      at: previous && previous.at > at ? previous.at : at,
    })
  }
  return [...found.values()].sort((a, b) => b.at.localeCompare(a.at))
}

export interface LastSwap {
  exercise: LibraryExercise & { exerciseId: string }
  libraryId: string | null
  weightKg: number | null
  at: string
}

/** Zëvendësuesi i herës së fundit që mund të zgjidhet tani: jo një nga `skip`, jo një "Mos e propozo". */
export async function lastSwap(
  store: LocalStore,
  input: { slotId: string; exceptSession?: string | null; skip: readonly string[]; hidden: ReadonlySet<string> },
): Promise<LastSwap | null> {
  for (const swap of await pastSwaps(store, input.slotId, input.exceptSession ?? null)) {
    if (input.skip.includes(swap.exerciseId)) continue
    const row = await store.get('exercises', swap.exerciseId)
    if (!row) continue
    const libraryId = (row.library_id as string | null | undefined) ?? null
    if (libraryId && input.hidden.has(libraryId)) continue
    return {
      exercise: {
        id: libraryId ?? row.id,
        exerciseId: row.id,
        name: String(row.name),
        equipment: row.equipment as Equipment,
        primary: libraryGroupsOf((row.primary_muscles as string[] | undefined) ?? []),
        secondary: libraryGroupsOf((row.secondary_muscles as string[] | undefined) ?? []),
      },
      libraryId,
      weightKg: swap.weightKg,
      at: swap.at,
    }
  }
  return null
}

export interface KeepKey {
  sessionId: string
  workout: string
  slotId: string
  /** Ushtrimi i sotëm i slotit. */
  exerciseId: string
}

/** Faza s'ka javë tjetër me këtë slot (V261f): "Po, mbaje" nuk do të ndryshonte asgjë përpara. */
async function lastWeekOfPhase(store: LocalStore, workout: string): Promise<boolean> {
  const [blockId, week] = workout.split('|')
  const block = blockId ? await store.get('program_blocks', blockId) : undefined
  return !!block && Number(week) >= Number(block.weeks)
}

/** A pyetet "Mbaje për gjithë fazën?": ndërrimi i sotëm është bërë edhe një herë, dhe për këtë zëvendësues s'u pyet ende. */
export async function keepQuestion(store: LocalStore, { sessionId, workout, slotId, exerciseId }: KeepKey): Promise<boolean> {
  const asked = (await reminder<string>(store, KEY))[`${slotId}:${exerciseId}`]
  if (asked !== undefined && asked !== sessionId) return false
  if (await lastWeekOfPhase(store, workout)) return false
  if ((await sessionAdapt(store, { sessionId, workout }))?.slots[slotId]?.exerciseId === exerciseId) return false
  return (await pastSwaps(store, slotId, sessionId)).some((swap) => swap.exerciseId === exerciseId)
}

/** Ruan që u pyet për këtë zëvendësues (seanca ku u pa) ose përgjigjen. */
export async function rememberKeep(store: LocalStore, slotId: string, exerciseId: string, value: string) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ [KEY]: { ...(current[KEY] as object | undefined), [`${slotId}:${exerciseId}`]: value } }))
}
