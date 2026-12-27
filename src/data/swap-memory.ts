import { libraryGroupsOf } from '@/program/exercise-catalog'
import type { LibraryExercise } from '@/program/library'
import type { Equipment } from '@/program/types'
import { adaptedSessions, sessionAdapt } from './session-adapt'
import { settingsRow } from './settings-row'
import type { LocalRow } from './tables'
import type { LocalStore } from './store'
import { programView } from './training'

// Ndërrimi që mbahet mend (V243). Ndërrimet e së shkuarës lexohen nga setet e ruajtura (`set_logs`, ushtrimi i
// të cilëve nuk është ai i slotit), ndaj vlejnë edhe për ato para këtij versioni. "Mbaje për gjithë fazën?"
// pyetet një herë për slot, te ndërrimi i dytë i njëjtë; përgjigjja rri te `user_settings.reminders.swap_keep`
// (slotId → seanca ku u pyet, ose 'no' / 'yes').

export interface PastSwap {
  exerciseId: string
  sessionId: string
  /** Pesha më e madhe e atij ushtrimi në atë seancë; null pa peshë. */
  weightKg: number | null
  /** Seti i fundit (ISO). */
  at: string
}

/** Ndërrimet e slotit në seancat e tjera, nga më i riu. */
export async function pastSwaps(store: LocalStore, slotId: string, exceptSession: string | null = null): Promise<PastSwap[]> {
  const slot = await store.get('program_slots', slotId, { deleted: true })
  if (!slot) return []
  const sets = (await store.all('set_logs')).filter((set) => set.slot_id === slotId && set.session_id !== exceptSession)
  if (!sets.length) return []
  const [rules, adapted, view, sessions] = await Promise.all([
    store.where('slot_prescriptions', 'slot_id', slotId),
    // Setet e një seance të përshtatur ("Përshtate për sot") nuk janë zgjedhje e "Vetëm sot".
    adaptedSessions(store),
    programView(store, String(slot.program_id)),
    store.all('workout_sessions'),
  ])
  const byId = new Map(sessions.map((session) => [session.id, session]))
  const planned = new Map<string, string | null>()
  const plannedAt = (session: LocalRow) => {
    const place = `${session.block_id}:${session.week}:${session.day_id}`
    let exerciseId = planned.get(place)
    if (exerciseId === undefined) {
      try {
        exerciseId = view?.plan(String(session.block_id), Number(session.week), String(session.day_id)).slots.find((entry) => entry.slotId === slotId)?.exerciseId ?? null
      } catch {
        // Një javë ose ditë që programi s'e ka më.
        exerciseId = null
      }
      planned.set(place, exerciseId)
    }
    return exerciseId
  }
  const found = new Map<string, PastSwap>()
  for (const set of sets) {
    const session = byId.get(String(set.session_id))
    if (!session || adapted.has(session.id)) continue
    const exerciseId = String(set.exercise_id)
    const at = String(set.logged_at)
    const own = plannedAt(session) ?? String(slot.exercise_id)
    // "Për gjithë fazën" e bërë pas këtij seti: seti me ushtrimin e vjetër të programit nuk ishte ndërrim.
    const replaced = exerciseId === slot.exercise_id && rules.some((rule) => rule.exercise_id && rule.block_id === session.block_id && String(rule.updated_at) > at)
    if (exerciseId === own || replaced) continue
    const key = `${session.id}:${exerciseId}`
    const previous = found.get(key)
    const weight = set.weight_kg === null || set.weight_kg === undefined ? null : Number(set.weight_kg)
    found.set(key, {
      exerciseId,
      sessionId: session.id,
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

const KEY = 'swap_keep'

async function answers(store: LocalStore): Promise<Record<string, string>> {
  const raw = ((await settingsRow(store))?.reminders as Record<string, unknown> | null | undefined)?.[KEY]
  return raw && typeof raw === 'object' ? (raw as Record<string, string>) : {}
}

export interface KeepKey {
  sessionId: string
  workout: string
  slotId: string
  /** Ushtrimi i sotëm i slotit. */
  exerciseId: string
}

/** A pyetet "Mbaje për gjithë fazën?": ndërrimi i sotëm është bërë edhe një herë, dhe sloti s'u pyet ende. */
export async function keepQuestion(store: LocalStore, { sessionId, workout, slotId, exerciseId }: KeepKey): Promise<boolean> {
  const asked = (await answers(store))[slotId]
  if (asked !== undefined && asked !== sessionId) return false
  if ((await sessionAdapt(store, { sessionId, workout }))?.slots[slotId]?.exerciseId === exerciseId) return false
  return (await pastSwaps(store, slotId, sessionId)).some((swap) => swap.exerciseId === exerciseId)
}

/** Ruan që sloti u pyet (seanca ku u pa) ose përgjigjen. */
export async function rememberKeep(store: LocalStore, slotId: string, value: string) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ [KEY]: { ...(current[KEY] as object | undefined), [slotId]: value } }))
}
