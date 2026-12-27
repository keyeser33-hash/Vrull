import { HOLD_SECONDS } from './engine'
import type { HistorySet } from './loads'
import type { PlannedSlot, SessionPlan, Target, Tracking } from './types'

// Stërvitja e lirë (V231), pa UI dhe pa bazë: lista e ushtrimeve që zgjidhen gjatë saj dhe plani që i jep seancës,
// në të njëjtën formë si ai i programit, që ekrani, njoftimi dhe ora të mos kenë një rrugë të dytë. Baza: `data/free-session.ts`.

/** Setet e një ushtrimi të sapo shtuar. */
export const FREE_SETS = 3
/** Më shumë sete për ushtrim nuk ka asnjë stërvitje; ruan nga një prekje e mbajtur. */
export const FREE_MAX_SETS = 20

/**
 * Vendi i bllokut për setet jashtë programit: nuk është pranë asnjë blloku, që "e njëjta javë e fazës së kaluar"
 * (`reference`) dhe pesha e uljes (`dropWeight`) të mos i marrin për të njërit prej tyre.
 */
export const NO_BLOCK = -100

const PREFIX = 'free-'

/** Vendi i ushtrimit te seanca e lirë: një për ushtrim. Te baza `slot_id` mbetet null (`storedSlotId`). */
export const freeSlotId = (exerciseId: string) => `${PREFIX}${exerciseId}`

export const isFreeSlot = (slotId: string | null | undefined): boolean => slotId?.startsWith(PREFIX) ?? false

/** `set_logs.slot_id` për këtë vend: çelës i huaj te slotet e programit, ndaj null te stërvitja e lirë. */
export const storedSlotId = (slotId: string | null): string | null => (isFreeSlot(slotId) ? null : slotId)

export interface FreeExercise {
  exerciseId: string
  sets: number
}

/** Një set i ruajtur i seancës. */
export interface FreeSet {
  exerciseId: string
  position: number
  setNumber: number
  loggedAt: string
}

/** Ushtrimet e bëra me numrin e seteve, sipas vendit të ruajtur, pastaj sipas orës. */
function doneExercises(sets: readonly FreeSet[]): FreeExercise[] {
  const ordered = [...sets].sort((a, b) => a.position - b.position || a.loggedAt.localeCompare(b.loggedAt))
  const counts = new Map<string, number>()
  for (const set of ordered) counts.set(set.exerciseId, (counts.get(set.exerciseId) ?? 0) + 1)
  return [...counts].map(([exerciseId, count]) => ({ exerciseId, sets: count }))
}

/**
 * Lista e seancës: ajo që mban telefoni (`kept`: radha, setet, ushtrimet pa asnjë set) dhe çdo ushtrim me sete që s'është
 * te ajo. Setet sinkronizohen, ndaj një telefon i dytë e sheh stërvitjen edhe pa listën.
 */
export function freeList(kept: readonly FreeExercise[], sets: readonly FreeSet[]): FreeExercise[] {
  const done = doneExercises(sets)
  const count = new Map(done.map((entry) => [entry.exerciseId, entry.sets]))
  const known = new Set(kept.map((entry) => entry.exerciseId))
  return [
    ...kept.map((entry) => ({ ...entry, sets: Math.max(entry.sets, count.get(entry.exerciseId) ?? 0) })),
    ...done.filter((entry) => !known.has(entry.exerciseId)).map((entry) => ({ ...entry, sets: Math.max(FREE_SETS, entry.sets) })),
  ]
}

/** Ushtrimet dhe setet e një stërvitjeje të bërë, për "Përsërite". */
export const repeatList = (sets: readonly FreeSet[]): FreeExercise[] => doneExercises(sets).map((entry) => ({ ...entry, sets: Math.min(FREE_MAX_SETS, entry.sets) }))

export function addExercise(list: readonly FreeExercise[], exerciseId: string): FreeExercise[] {
  return list.some((entry) => entry.exerciseId === exerciseId) ? [...list] : [...list, { exerciseId, sets: FREE_SETS }]
}

export const removeExercise = (list: readonly FreeExercise[], exerciseId: string): FreeExercise[] => list.filter((entry) => entry.exerciseId !== exerciseId)

export function moveExercise(list: readonly FreeExercise[], exerciseId: string, direction: -1 | 1): FreeExercise[] {
  const from = list.findIndex((entry) => entry.exerciseId === exerciseId)
  const to = from + direction
  if (from < 0 || to < 0 || to >= list.length) return [...list]
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/** Numri i seteve të një ushtrimi: jo më pak se ato të bëra, dhe të paktën një. */
export function setCount(list: readonly FreeExercise[], exerciseId: string, sets: number, done: number): FreeExercise[] {
  const count = Math.min(FREE_MAX_SETS, Math.max(1, done, sets))
  return list.map((entry) => (entry.exerciseId === exerciseId ? { ...entry, sets: count } : entry))
}

export interface FreeExerciseInfo {
  tracking: Tracking
  primary: readonly string[]
}

/** Barku dhe pulpat pushojnë më pak, si te një ushtrim i ri i programit (`addSlotFromLibrary`, §4). */
const SHORT_REST = new Set(['rectus_abdominis', 'external_oblique', 'gastrocnemius', 'soleus'])
const restOf = (primary: readonly string[]) => (primary.some((key) => SHORT_REST.has(key)) ? 60 : 90)

/** Një set i një seance të mëparshme, me fushat që i duhen "herës së fundit". */
export type EarlierSet = Pick<HistorySet, 'exerciseId' | 'sessionId' | 'setNumber' | 'reps' | 'seconds' | 'isWarmup' | 'loggedAt'>

/** Setet e punës të herës së fundit të ushtrimit, i pari i pari. */
export function lastTimeSets<S extends EarlierSet>(history: readonly S[], exerciseId: string): S[] {
  let last: S | null = null
  for (const set of history) if (set.exerciseId === exerciseId && !set.isWarmup && (!last || set.loggedAt > last.loggedAt)) last = set
  if (!last) return []
  const { sessionId } = last
  return history
    .filter((set) => set.sessionId === sessionId && set.exerciseId === exerciseId && !set.isWarmup)
    .sort((a, b) => a.setNumber - b.setNumber || a.loggedAt.localeCompare(b.loggedAt))
}

/** Synimi: seti i parë i herës së fundit; pa histori 8–12 përsëritje, ose 30 sekonda te ushtrimet me kohë. */
function targetOf(tracking: Tracking, first: EarlierSet | undefined): Target {
  if (tracking === 'timed') return { kind: 'timed', seconds: first?.seconds || HOLD_SECONDS }
  const reps = first?.reps
  return reps ? { kind: 'reps', min: reps, max: reps, beyond: false } : { kind: 'reps', min: 8, max: 12, beyond: false }
}

/** Lista si plan seance. `history`: setet para kësaj seance. */
export function freePlan(list: readonly FreeExercise[], exercises: Readonly<Record<string, FreeExerciseInfo | undefined>>, history: readonly EarlierSet[]): SessionPlan {
  const slots = list
    .filter((entry) => exercises[entry.exerciseId])
    .map((entry, position): PlannedSlot => {
      const { tracking, primary } = exercises[entry.exerciseId]!
      return {
        slotId: freeSlotId(entry.exerciseId),
        position,
        exerciseId: entry.exerciseId,
        sets: entry.sets,
        restSeconds: restOf(primary),
        target: targetOf(tracking, lastTimeSets(history, entry.exerciseId)[0]),
        technique: { type: 'none' },
      }
    })
  return { run: 1, blockId: '', blockName: '', blockPosition: NO_BLOCK, week: 1, blockWeeks: 1, dayId: '', dayName: '', dayNumber: 0, slots }
}
