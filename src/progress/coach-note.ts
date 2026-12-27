import { compareText } from '@/lib/compare-text'
import { advance } from '@/program/engine'
import { setsOf } from '@/program/history-index'
import { e1rm, type HistorySet } from '@/program/loads'
import type { Pointer, Program, ProgramWeek, Target } from '@/program/types'

// Shënimi i trajnerit pas mbylljes (V158, SPEC §0.3v), nga rregullat e programit, pa rrjet dhe pa AI.
// Rreshti i parë: përparimi më i madh i seancës kundrejt herës së kaluar të të njëjtit ushtrim. Rreshti i
// dytë: pesha e ushtrimit herën tjetër që vjen kjo ditë, nga motori i programit (`workoutWeights`, i
// thirrur nga `data/coach-note.ts`). Këtu jetojnë vetëm rregullat; leximi i bazës dhe tekstet janë jashtë.

/**
 * Çfarë thotë rreshti i parë: emri i ushtrimit dhe numrat; teksti vjen nga katalogu (`coach.*`, `phase.coach.*`).
 * `reference` është java e seancës me të njëjtin interval kur ajo s'është hera e fundit (V169a).
 */
export type CoachProgress = { reference?: ProgramWeek & { template?: string | null } } & (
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
)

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
  /** Ka seancë të mëparshme me të njëjtin interval; pa të vlen vetëm e1RM-ja (V169c). */
  sameRange: boolean
  reference?: ProgramWeek & { template?: string | null }
  weightGain: number
  /** Vetëm me të njëjtën peshë më të rëndë; 0 ndryshe. */
  repsGain: number
  e1rmGain: number | null
}

/** Intervali i slotit ku u bë seti (p.sh. "12-15"); vlerë e njëjtë kur s'dihet. */
export type RangeOf = (set: HistorySet) => string

/**
 * Krahasimi i çdo ushtrimi të seancës me seancën e fundit para tij (sipas orës së setit) me të njëjtin
 * interval (V169c); pa të, me herën e fundit, ku vlen vetëm e1RM-ja. Ushtrimet pa herë të kaluar me sete
 * pune me peshë nuk krahasohen. Radha: si u bënë sot.
 */
function comparisons(history: readonly HistorySet[], sessionId: string, rangeOf: RangeOf): Comparison[] {
  const mine = history.filter((set) => set.sessionId === sessionId && working(set)).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const exerciseIds = [...new Set(mine.map((set) => set.exerciseId))]
  return exerciseIds.flatMap((exerciseId): Comparison[] => {
    const today = mine.filter((set) => set.exerciseId === exerciseId)
    const firstAt = today[0].loggedAt
    const earlier = setsOf(history, exerciseId)
      .filter((set) => set.sessionId !== sessionId && working(set) && set.loggedAt < firstAt)
      .sort((a, b) => compareText(b.loggedAt, a.loggedAt))
    if (earlier.length === 0) return []
    const range = rangeOf(today[0])
    const same = earlier.find((set) => rangeOf(set) === range)
    const reference = same ?? earlier[0]
    const now = lift(today)
    const before = lift(earlier.filter((set) => set.sessionId === reference.sessionId && (!same || rangeOf(set) === range)))
    const weightGain = same ? now.topKg - before.topKg : 0
    const { blockName, blockWeeks, week, run } = reference
    return [
      {
        exerciseId,
        sameRange: Boolean(same),
        // Xhiroja thuhet vetëm kur referenca është e një xhiroje tjetër.
        ...(reference.sessionId === earlier[0].sessionId ? {} : { reference: { blockName, blockWeeks, week, run: run === today[0].run ? 1 : run, ...(reference.template ? { template: reference.template } : {}) } }),
        weightGain,
        repsGain: same && Math.abs(weightGain) < EPSILON ? now.repsAtTop - before.repsAtTop : 0,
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
 * ushtrim i seancës s'ka herë të kaluar me peshë, ose kur e1RM-ja s'u rrit dhe asnjë s'ka seancë me të
 * njëjtin interval (ndërrimi i javës nuk është "më lehtë", V169c).
 */
export function sessionProgress(history: readonly HistorySet[], sessionId: string, rangeOf: RangeOf = () => ''): CoachProgress | null {
  const list = comparisons(history, sessionId, rangeOf)
  const referred = (entry: Comparison) => (entry.reference ? { reference: entry.reference } : {})
  const reps = (entry: Comparison): CoachProgress => ({ kind: 'reps', exerciseId: entry.exerciseId, deltaReps: entry.repsGain, weightKg: topOf(history, sessionId, entry.exerciseId), ...referred(entry) })
  const weight = (entry: Comparison): CoachProgress => ({ kind: 'weight', exerciseId: entry.exerciseId, deltaKg: round(entry.weightGain), ...referred(entry) })
  const strongest = largest(list, (entry) => entry.e1rmGain ?? 0, EPSILON)
  if (strongest) {
    if (strongest.weightGain > EPSILON) return weight(strongest)
    if (strongest.repsGain > 0) return reps(strongest)
    return { kind: 'e1rm', exerciseId: strongest.exerciseId, deltaKg: round(strongest.e1rmGain!), ...referred(strongest) }
  }
  const comparable = list.filter((entry) => entry.sameRange)
  if (comparable.length === 0) return null
  const heavier = largest(comparable, (entry) => entry.weightGain, EPSILON)
  if (heavier) return weight(heavier)
  const more = largest(comparable, (entry) => entry.repsGain, 0)
  if (more) return reps(more)
  // Java e referencës thuhet kur asnjë ushtrim i krahasuar s'e ka atë të herës së fundit.
  const shared = comparable.every((entry) => entry.reference) ? referred(comparable[0]) : {}
  return { kind: comparable.some((entry) => entry.weightGain < -EPSILON) ? 'lighter' : 'held', ...shared }
}

/** Pesha më e rëndë e ushtrimit në seancë (setet e punës). */
const topOf = (history: readonly HistorySet[], sessionId: string, exerciseId: string) =>
  lift(setsOf(history, exerciseId).filter((set) => set.sessionId === sessionId && working(set))).topKg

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
