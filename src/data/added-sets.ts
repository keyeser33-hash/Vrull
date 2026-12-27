import { isFreeSlot } from '@/program/free-workout'
import type { LocalRow } from './tables'

// Setet e një ushtrimi të shtuar sot te një stërvitje e programit (V241, V270a). Ushtrimi mund të jetë bërë edhe te një
// vend i planit (u ndërrua, pastaj u shtua përsëri): setet e atij vendi, edhe ato shtesë pa slot që mbajnë `position`-in e
// tij, nuk janë të rreshtit të shtuar. Te stërvitja e lirë asnjë set s'ka slot, ndaj të gjitha janë të rreshtit.

const planPlaces = (logged: readonly LocalRow[]) => new Set(logged.filter((row) => row.slot_id).map((row) => Number(row.position)))

export function addedSets(logged: readonly LocalRow[], exerciseId: string): { own: LocalRow[]; before: number } {
  const places = planPlaces(logged)
  const own: LocalRow[] = []
  let before = 0
  for (const row of logged) {
    if (row.exercise_id !== exerciseId) continue
    if (!row.slot_id && !places.has(Number(row.position))) own.push(row)
    else before = Math.max(before, Number(row.set_number))
  }
  return { own, before }
}

/**
 * `set_logs.set_number` i setit `setNumber` të rreshtit: ai i shtuar i vazhdon numrat e ushtrimit te seanca, sepse videoja
 * e formës dhe historiku e njohin setin nga ushtrimi dhe numri. Njoftimi e njeh me vendin e lirë edhe setin shtesë të një
 * vendi të planit (`placeOf`): atë e dallon `position`-i.
 */
export function storedNumber(logged: readonly LocalRow[], slot: { slotId: string | null; exerciseId: string; position: number }, setNumber: number): number {
  if (!isFreeSlot(slot.slotId) || planPlaces(logged).has(slot.position)) return setNumber
  return addedSets(logged, slot.exerciseId).before + setNumber
}
