import { advance } from '@/program/engine'
import { e1rm, type HistorySet } from '@/program/loads'
import type { Pointer, Program, Target } from '@/program/types'

// Shënimi i trajnerit pas mbylljes (V158, SPEC §0.3v), nga rregullat e programit, pa rrjet dhe pa AI.
// Rreshti i parë: përparimi më i madh i seancës kundrejt herës së kaluar të të njëjtit ushtrim. Rreshti i
// dytë: pesha e ushtrimit herën tjetër që vjen kjo ditë, nga motori i programit (`workoutWeights`, i
// thirrur nga `data/coach-note.ts`). Këtu jetojnë vetëm rregullat; leximi i bazës dhe tekstet janë jashtë.

/** Çfarë thotë rreshti i parë: emri i ushtrimit dhe numrat; teksti vjen nga katalogu (`coach.*`). */
export type CoachProgress =
  /** "Squat: +2,5 kg nga herën e kaluar": pesha më e rëndë e ushtrimit u rrit. */
  | { kind: 'weight'; exerciseId: string; deltaKg: number }
  /** "Squat: +2 përsëritje me 60 kg": e njëjta peshë më e rëndë, më shumë përsëritje. */
  | { kind: 'reps'; exerciseId: string; deltaReps: number; weightKg: number }
  /** "Squat: e1RM +3,3 kg nga herën e kaluar": pesha jo, por e1RM-ja u rrit (më shumë përsëritje me më pak). */
  | { kind: 'e1rm'; exerciseId: string; deltaKg: number }
  /** "Mbajte peshat e herës së kaluar". */
  | { kind: 'held' }
  /** "Sot më lehtë se herën e kaluar": asnjë rritje dhe të paktën një ushtrim më i lehtë. */
  | { kind: 'lighter' }

/** Ndryshime më të vogla se kaq (kg) janë zhurmë e numrave dhjetorë. */
const EPSILON = 0.05

interface Lift {
  topKg: number
  /** Përsëritjet më të shumta me peshën më të rëndë. */
  repsAtTop: number
  /** E1RM më e lartë e seteve (1–15 përsëritje, me RIR-in); null kur asnjë set s'ka e1RM. */
  e1rmKg: number | null
}

/** Setet e punës me peshë dhe përsëritje: pa ngrohjet, pa setet pa peshë. */
const working = (set: HistorySet) => !set.isWarmup && (set.weightKg ?? 0) > 0 && (set.reps ?? 0) > 0

function lift(sets: readonly HistorySet[]): Lift {
  const topKg = Math.max(...sets.map((set) => set.weightKg!))
  const repsAtTop = Math.max(...sets.filter((set) => Math.abs(set.weightKg! - topKg) < EPSILON).map((set) => set.reps!))
  const values = sets.map((set) => e1rm(set.weightKg, set.reps, set.rir)).filter((value): value is number => value !== null)
  return { topKg, repsAtTop, e1rmKg: values.length ? Math.max(...values) : null }
}

interface Comparison {
  exerciseId: string
  weightGain: number
  /** Vetëm me të njëjtën peshë më të rëndë; 0 ndryshe. */
  repsGain: number
  e1rmGain: number | null
}

/**
 * Krahasimi i çdo ushtrimi të seancës me herën e kaluar: seanca e fundit para tij (sipas orës së setit)
 * që e kishte me sete pune me peshë. Ushtrimet pa herë të kaluar nuk krahasohen. Radha: si u bënë sot.
 */
function comparisons(history: readonly HistorySet[], sessionId: string): Comparison[] {
  const mine = history.filter((set) => set.sessionId === sessionId && working(set)).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const exerciseIds = [...new Set(mine.map((set) => set.exerciseId))]
  return exerciseIds.flatMap((exerciseId) => {
    const today = mine.filter((set) => set.exerciseId === exerciseId)
    const firstAt = today[0].loggedAt
    const earlier = history
      .filter((set) => set.exerciseId === exerciseId && set.sessionId !== sessionId && working(set) && set.loggedAt < firstAt)
      .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    if (earlier.length === 0) return []
    const previousId = earlier[0].sessionId
    const now = lift(today)
    const before = lift(earlier.filter((set) => set.sessionId === previousId))
    const weightGain = now.topKg - before.topKg
    return [
      {
        exerciseId,
        weightGain,
        repsGain: Math.abs(weightGain) < EPSILON ? now.repsAtTop - before.repsAtTop : 0,
        e1rmGain: now.e1rmKg !== null && before.e1rmKg !== null ? now.e1rmKg - before.e1rmKg : null,
      },
    ]
  })
}

/** I pari me vlerën më të madhe mbi pragun; radha e seancës vendos te barazimi. */
function largest(list: readonly Comparison[], value: (entry: Comparison) => number, threshold: number): Comparison | null {
  return list.reduce<Comparison | null>((top, entry) => (value(entry) > threshold && (!top || value(entry) > value(top) + 1e-9) ? entry : top), null)
}

const round = (kg: number) => Math.round(kg * 100) / 100

/**
 * Përparimi më i madh, me radhën e V158: e1RM më e lartë (ushtrimi me rritjen më të madhe, i thënë me atë
 * që ndryshoi: pesha, përsëritjet ose vetë e1RM-ja), pastaj pesha më e madhe, pastaj më shumë përsëritje me
 * të njëjtën peshë. Pa përparim: "held", ose "lighter" kur një ushtrim u bë më lehtë. Null kur asnjë
 * ushtrim i seancës s'ka herë të kaluar me peshë.
 */
export function sessionProgress(history: readonly HistorySet[], sessionId: string): CoachProgress | null {
  const list = comparisons(history, sessionId)
  if (list.length === 0) return null
  const strongest = largest(list, (entry) => entry.e1rmGain ?? 0, EPSILON)
  if (strongest) {
    const { exerciseId, weightGain, repsGain, e1rmGain } = strongest
    if (weightGain > EPSILON) return { kind: 'weight', exerciseId, deltaKg: round(weightGain) }
    if (repsGain > 0) return { kind: 'reps', exerciseId, deltaReps: repsGain, weightKg: topOf(history, sessionId, exerciseId) }
    return { kind: 'e1rm', exerciseId, deltaKg: round(e1rmGain!) }
  }
  const heavier = largest(list, (entry) => entry.weightGain, EPSILON)
  if (heavier) return { kind: 'weight', exerciseId: heavier.exerciseId, deltaKg: round(heavier.weightGain) }
  const more = largest(list, (entry) => entry.repsGain, 0)
  if (more) return { kind: 'reps', exerciseId: more.exerciseId, deltaReps: more.repsGain, weightKg: topOf(history, sessionId, more.exerciseId) }
  return list.some((entry) => entry.weightGain < -EPSILON) ? { kind: 'lighter' } : { kind: 'held' }
}

/** Pesha më e rëndë e ushtrimit në seancë (setet e punës). */
const topOf = (history: readonly HistorySet[], sessionId: string, exerciseId: string) =>
  lift(history.filter((set) => set.sessionId === sessionId && set.exerciseId === exerciseId && working(set))).topKg

/**
 * Herën tjetër që vjen kjo ditë e programit, në këtë xhiro: treguesi pas kësaj stërvitjeje që bie sërish
 * te dita (zakonisht java pas saj, ose java e parë e bllokut të radhës). Null pas javës së fundit të
 * programit, ose kur programi s'ka bllokun ose ditën.
 */
export function nextOccurrence(program: Program, at: Pointer): Pointer | null {
  if (!program.blocks.some((block) => block.id === at.blockId) || !program.days.some((day) => day.id === at.dayId)) return null
  const steps = program.days.length * program.blocks.reduce((total, block) => total + block.weeks, 0)
  let pointer = advance(program, { ...at, completed: false })
  for (let step = 0; step < steps && !pointer.completed; step++) {
    if (pointer.dayId === at.dayId) return pointer
    pointer = advance(program, pointer)
  }
  return null
}

export interface CoachSlot {
  exerciseId: string
  /** Pesha e javës për slotin (`workoutWeights`); null pa propozim. */
  weightKg: number | null
  target: Target
}

export interface NextLift {
  exerciseId: string
  weightKg: number
  target: Target
}

/**
 * Ushtrimi i "Herën tjetër": ai i rreshtit të parë kur dita e ka me peshë (përparimi dhe hapi i radhës
 * flasin për të njëjtin ushtrim), përndryshe ushtrimi i parë i ditës me peshë. Null kur asnjë s'ka peshë.
 */
export function nextLift(slots: readonly CoachSlot[], prefer: string | null): NextLift | null {
  const weighted = slots.filter((slot): slot is CoachSlot & { weightKg: number } => slot.weightKg !== null && slot.weightKg > 0)
  const chosen = weighted.find((slot) => slot.exerciseId === prefer) ?? weighted[0]
  return chosen ? { exerciseId: chosen.exerciseId, weightKg: chosen.weightKg, target: chosen.target } : null
}
