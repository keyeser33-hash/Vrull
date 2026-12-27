import { slotTotal } from '@/program/extra-work'
import { addExercise, freeSlotId, isFreeSlot, removeExercise, setCount } from '@/program/free-workout'
import type { LibraryExercise } from '@/program/library'
import type { PlannedSlot } from '@/program/types'
import { restoreSlot } from './session-adapt'
import { changeExtras, type ExtraKey } from './session-extras'
import type { LocalStore } from './store'
import { exerciseFromLibrary, trainingSnapshot } from './training'

// "Shto ushtrim" dhe "Edhe një set" te një stërvitje e programit (V241): shkrimet mbi `session-extras.ts`. Programi nuk
// ndryshon; te stërvitja e lirë të njëjtat veprime janë te `free-session.ts`.

const setsOf = async (store: LocalStore, sessionId: string, exerciseId: string) =>
  (await store.where('set_logs', 'session_id', sessionId)).filter((row) => row.exercise_id === exerciseId && (row.slot_id ?? null) === null)

/**
 * Shton një ushtrim nga biblioteka në fund të stërvitjes së sotme, me 3 sete; kthen vendin e tij te seanca. Një ushtrim
 * që dita e ka tashmë mbetet ku është, dhe ai i hequr me "Jo sot" kthehet.
 */
export async function addTodayExercise(store: LocalStore, key: ExtraKey, library: LibraryExercise): Promise<string> {
  const exerciseId = await exerciseFromLibrary(store, library)
  const snapshot = await trainingSnapshot(store)
  const slots = snapshot?.session?.id === key.sessionId ? snapshot.plan.slots : []
  // I hequri me "Jo sot" vjen i pari: me një set të bërë mbetet edhe te plani, i mbyllur (V270e).
  const dropped = snapshot?.session?.id === key.sessionId ? snapshot.dropped.find((slot) => slot.exerciseId === exerciseId) : undefined
  if (dropped) {
    await restoreSlot(store, { ...key, slotId: dropped.slotId })
    return dropped.slotId
  }
  const there = slots.find((slot) => slot.exerciseId === exerciseId)
  if (there) return there.slotId
  await changeExtras(store, key, (work) => ({ ...work, exercises: addExercise(work.exercises, exerciseId) }))
  return freeSlotId(exerciseId)
}

/** Heq një ushtrim të shtuar sot, me setet e tij: pa i fshirë ato, seanca do ta kthente. */
export async function removeTodayExercise(store: LocalStore, key: ExtraKey, exerciseId: string) {
  const sets = await setsOf(store, key.sessionId, exerciseId)
  if (sets.length > 0) await store.setDeleted(sets.map((row) => ({ table: 'set_logs' as const, id: row.id })), true)
  await changeExtras(store, key, (work) => ({ ...work, exercises: removeExercise(work.exercises, exerciseId) }))
}

/** "Edhe një set" (`change` 1) ose heqja e një rreshti bosh (−1), te një ushtrim i planit ose i shtuar. */
export async function changeSets(store: LocalStore, key: ExtraKey, slot: Pick<PlannedSlot, 'slotId' | 'exerciseId' | 'sets' | 'planSets'>, done: number, change: 1 | -1) {
  if (isFreeSlot(slot.slotId)) {
    await changeExtras(store, key, (work) => ({
      ...work,
      exercises: setCount(addExercise(work.exercises, slot.exerciseId), slot.exerciseId, slot.sets + change, done),
    }))
    return
  }
  const total = slotTotal(slot, done, change)
  await changeExtras(store, key, (work) => ({ ...work, sets: { ...work.sets, [slot.slotId]: total } }))
}
