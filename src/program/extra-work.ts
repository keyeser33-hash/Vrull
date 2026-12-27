import { FREE_MAX_SETS, freeSlotId, type FreeExercise, isFreeSlot } from './free-workout'
import type { PlannedSlot } from './types'

// Puna shtesë e një stërvitjeje të programit (V241), pa UI dhe pa bazë: "Shto ushtrim" dhe "Edhe një set" vetëm për sot.
// Te baza setet shtesë kanë `slot_id` null, ndaj hyjnë te volumi, rekordet dhe historiku, por jo te setet e planit.
// Këtu plani i sotëm merr rreshtat e tyre: një set shtesë i një ushtrimi të planit del te i njëjti ushtrim
// (`PlannedSlot.planSets` mban sa sete ka plani), dhe një ushtrim i shtuar merr vendin e vet në fund, si te stërvitja e
// lirë (`freeSlotId`). Vlerat që telefoni mban deri te seti i parë: `data/session-extras.ts`.

export interface ExtraWork {
  /** Ushtrimet e shtuara sot, me numrin e seteve. */
  exercises: FreeExercise[]
  /** slotId → sa sete ka sot ushtrimi i planit, kur i është shtuar të paktën një. */
  sets: Record<string, number>
}

export const NO_EXTRA: ExtraWork = { exercises: [], sets: {} }

interface ExtraSet {
  id: string
  slotId: string | null
  exerciseId: string
  setNumber: number
  loggedAt: string
}

/** Sa sete ka plani te ky vend; teknika e setit të fundit mbetet tek ai. */
export const techniqueSet = (slot: Pick<PlannedSlot, 'sets' | 'planSets'>) => slot.planSets ?? slot.sets

/** `set_logs.slot_id` i një seti: null te stërvitja e lirë, te ushtrimi i shtuar dhe te setet pas atyre të planit. */
export const setSlotId = (slot: { slotId: string | null; planSets?: number }, setNumber: number): string | null =>
  isFreeSlot(slot.slotId) || (slot.planSets !== undefined && setNumber > slot.planSets) ? null : slot.slotId

/** Vendi te plani i sotëm i një seti që njoftimi ose ora e njeh me vendin e lirë (set shtesë i një ushtrimi të planit). */
export function placeOf<S extends { slotId: string; exerciseId: string; position: number }>(slots: readonly S[], at: { slotId: string; position?: number }): S | undefined {
  const own = slots.find((slot) => slot.slotId === at.slotId)
  if (own || !isFreeSlot(at.slotId)) return own
  const mine = slots.filter((slot) => freeSlotId(slot.exerciseId) === at.slotId)
  return mine.find((slot) => slot.position === at.position) ?? mine.at(-1)
}

/** Ushtrimet e shtuara sot te një stërvitje e programit; bosh te stërvitja e lirë, ku të gjitha janë të tilla. */
export function extraSlots<S extends { slotId: string }>(slots: readonly S[]): S[] {
  const mine = slots.filter((slot) => isFreeSlot(slot.slotId))
  return mine.length < slots.length ? mine : []
}

/** Setet e planit (të bëra dhe gjithsej) dhe ato shtesë; stërvitja e lirë s'ka plan, ndaj të gjitha numërohen. */
export function planSetCounts(entries: readonly { slot: Pick<PlannedSlot, 'slotId' | 'sets' | 'planSets'>; done: number }[]): { done: number; total: number; extra: number } {
  const added = new Set(extraSlots(entries.map((entry) => entry.slot)).map((slot) => slot.slotId))
  const counts = { done: 0, total: 0, extra: 0 }
  for (const { slot, done } of entries) {
    const planned = added.has(slot.slotId) ? 0 : techniqueSet(slot)
    counts.total += planned
    counts.done += Math.min(planned, done)
    counts.extra += Math.max(0, done - planned)
  }
  return counts
}

/**
 * Numri me të cilin videoja e formës e njeh setin `setNumber` të një vendi: te rreshti i shtuar ai vazhdon numrat që
 * ushtrimi ka te vendet e tjera të seancës, si `set_logs` (`data/added-sets.ts`).
 */
export function videoSetNumber(sets: readonly { slotId: string | null; exerciseId: string; setNumber: number }[], slot: { slotId: string; exerciseId: string }, setNumber: number): number {
  if (!isFreeSlot(slot.slotId)) return setNumber
  return setNumber + Math.max(0, ...sets.filter((set) => set.exerciseId === slot.exerciseId && set.slotId !== slot.slotId).map((set) => set.setNumber))
}

/** Numri i ri i seteve pas "Edhe një set" (1) ose "Hiqe" (−1): kurrë nën setet e bëra ose të planit. */
export function slotTotal(slot: Pick<PlannedSlot, 'sets' | 'planSets'>, done: number, change: 1 | -1): number {
  return Math.min(FREE_MAX_SETS, Math.max(techniqueSet(slot), done, slot.sets + change))
}

/** A mund të marrë ky vend edhe një set: setet e tij janë bërë, dhe nuk është hequr me "Jo sot". */
export const takesAnother = ({ slot, done }: { slot: Pick<PlannedSlot, 'slotId' | 'sets'>; done: number }, dropped: readonly { slotId: string }[]): boolean =>
  done >= slot.sets && slot.sets < FREE_MAX_SETS && !dropped.some((other) => other.slotId === slot.slotId)

/** Numrat e parë të lirë, me radhë, për setet pa numër të vetin te ky vend. */
function* freeNumbers(taken: ReadonlySet<number>) {
  for (let number = 1; ; number++) if (!taken.has(number)) yield number
}

/**
 * Plani dhe setet e sotme me punën shtesë. Një set pa slot shkon te vendi i ushtrimit të vet: ai me të njëjtin
 * `position` (`places`) kur dita e ka dy herë, përndryshe i fundit; pa vend te plani, ushtrimi është i shtuar. Del nga
 * setet, ndaj telefoni i dytë e sheh njësoj edhe pa listën e këtij telefoni.
 */
export function withExtraWork<S extends ExtraSet>(input: {
  /** Plani i sotëm, me "Vetëm sot", "Përshtate" dhe "Jo sot". */
  slots: readonly PlannedSlot[]
  /** Plani i programit, me ato që "Jo sot" i hoqi: ushtrimet e shtuara vijnë pas tyre. */
  planned: readonly Pick<PlannedSlot, 'position'>[]
  /** slotId → ushtrimi i programit, kur sot është një tjetër. */
  swaps: Readonly<Record<string, string>>
  dropped: readonly string[]
  sets: readonly S[]
  /** Vendi i ruajtur i seteve pa slot, sipas id-së së setit. */
  places: ReadonlyMap<string, number>
  kept: ExtraWork
  added: (list: readonly FreeExercise[]) => PlannedSlot[]
}): { slots: PlannedSlot[]; sets: S[] } {
  const { slots, kept, sets } = input
  // Vendi i ndërruar e merr setin e ushtrimit të programit vetëm kur seti u bë aty (i njëjti `position`): ai i shtuar
  // përsëri me "Shto ushtrim" ka rreshtin e vet (V270a), edhe pa listën e këtij telefoni.
  const homeOf = (set: S): PlannedSlot | undefined => {
    const at = input.places.get(set.id)
    const own = slots.filter((slot) => slot.exerciseId === set.exerciseId)
    if (own.length > 0) return own.find((slot) => slot.position === at) ?? own.at(-1)
    return slots.find((slot) => input.swaps[slot.slotId] === set.exerciseId && slot.position === at)
  }
  const target = new Map(sets.flatMap((set) => (set.slotId === null ? [[set.id, homeOf(set)?.slotId ?? freeSlotId(set.exerciseId)] as const] : [])))
  const numbers = new Map<string, Generator<number>>()
  const bySlot = (slotId: string) => sets.filter((set) => set.slotId === slotId)
  const placed = target.size === 0 ? [...sets] : sets.map((set) => ({ ...set }))
  for (const set of placed) {
    const slotId = target.get(set.id)
    if (!slotId) continue
    const next = numbers.get(slotId) ?? freeNumbers(new Set(bySlot(slotId).map((other) => other.setNumber)))
    numbers.set(slotId, next)
    set.slotId = slotId
    set.setNumber = next.next().value as number
  }
  const count = new Map<string, number>()
  for (const set of placed) if (set.slotId !== null) count.set(set.slotId, (count.get(set.slotId) ?? 0) + 1)

  const closed = new Set(input.dropped)
  const raised = slots.map((slot) => {
    const total = Math.max(slot.sets, count.get(slot.slotId) ?? 0, closed.has(slot.slotId) ? 0 : (kept.sets[slot.slotId] ?? 0))
    return total > slot.sets ? { ...slot, sets: total, planSets: slot.sets } : slot
  })
  const known = new Set(slots.map((slot) => slot.exerciseId))
  const list = kept.exercises.filter((entry) => !known.has(entry.exerciseId))
  const own = new Set(list.map((entry) => entry.exerciseId))
  const loose = placed.filter((set) => target.get(set.id) === freeSlotId(set.exerciseId) && !own.has(set.exerciseId)).sort((a, b) => (input.places.get(a.id) ?? 0) - (input.places.get(b.id) ?? 0) || a.loggedAt.localeCompare(b.loggedAt))
  for (const set of loose) {
    if (own.has(set.exerciseId)) continue
    own.add(set.exerciseId)
    list.push({ exerciseId: set.exerciseId, sets: 0 })
  }
  if (list.length === 0) return { slots: raised.some((slot, index) => slot !== slots[index]) ? raised : (slots as PlannedSlot[]), sets: placed }
  const after = Math.max(-1, ...input.planned.map((slot) => slot.position)) + 1
  const rows = input.added(list.map((entry) => ({ ...entry, sets: Math.max(entry.sets, count.get(freeSlotId(entry.exerciseId)) ?? 0) })))
  return { slots: [...raised, ...rows.map((slot, index) => ({ ...slot, position: after + index }))], sets: placed }
}
