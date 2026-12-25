import { planSession } from '@/program/engine'
import { type HistorySet, lastSessionSets, lastWeight, weightFor, type WeightProposal } from '@/program/loads'
import type { Equipment, PlannedSlot, Pointer, Program, SessionPlan, Target } from '@/program/types'

// Peshat e javës (V23, SPEC §7): për një javë të programit, pesha e propozuar e çdo sloti me
// llogarinë që e jep. Përdoruesi i pranon të gjitha, ndryshon njërën ose i lë për më vonë (pesha e
// javës së kaluar mbetet); pa vendimin e tij vlen propozimi.

export interface WeekRef {
  blockId: string
  week: number
}

export interface WeekWeightDecision {
  slotId: string
  exerciseId: string
  weightKg: number
  status: 'accepted' | 'changed' | 'postponed'
}

export interface WeekWeightsInput {
  program: Program
  week: WeekRef
  /** Xhiroja e treguesit: java e krahasimit (V168) vjen prej saj, ose nga xhiroja e kaluar kur kjo s'ka (V196). */
  run: number
  history: HistorySet[]
  now: Date
  overrides: Record<string, { oneRmKg: number; setAt: string }>
  steps: Partial<Record<Equipment, number>>
  decisions: WeekWeightDecision[]
  /**
   * Kur nisi seanca e parë e javës që shqyrtohet (null: ende asnjë). Rregulli i progresit krahason
   * javën e kaluar, ndaj lexon vetëm setet para saj: seanca e kësaj jave nuk i shton shtesën vetes.
   */
  weekStartedAt?: string | null
}

export interface WeekWeightRow {
  slotId: string
  dayId: string
  /** "Stërvitja N". */
  dayNumber: number
  exerciseId: string
  sets: number
  target: Target
  /** Pesha e fundit e përdorur për ushtrimin ("Herën e kaluar"). */
  previousKg: number | null
  /** A u bë `previousKg` me të njëjtin interval si ai i javës ("Më vonë", V168g, V196); edhe kur s'ka peshë të kaluar. */
  sameRange: boolean
  proposal: WeightProposal
  decision: WeekWeightDecision | null
  /** Pesha që vlen për javën: vendimi i përdoruesit, ose propozimi kur s'ka vendim. */
  weightKg: number | null
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

/**
 * Java që shqyrton ekrani: e treguesit kur ai është te dita e parë (java e kaluar u mbyll), ose
 * java pas saj kur java e treguesit ka nisur.
 */
export function weekToReview(program: Program, pointer: Pointer): WeekRef | null {
  if (pointer.completed) return null
  const [firstDay] = [...program.days].sort(byPosition)
  if (pointer.dayId === firstDay?.id) return { blockId: pointer.blockId, week: pointer.week }
  const blocks = [...program.blocks].sort(byPosition)
  const index = blocks.findIndex((block) => block.id === pointer.blockId)
  if (pointer.week < blocks[index].weeks) return { blockId: pointer.blockId, week: pointer.week + 1 }
  const next = blocks[index + 1]
  return next ? { blockId: next.id, week: 1 } : null
}

/**
 * Peshat e reja që presin vendimin (rreshti "N pesha të reja presin vendimin" te Sot): rreshtat pa vendim
 * që kanë një propozim; po ata që "Prano peshat" do t'i pranonte (`acceptAll`), pa ato që ndryshoi përdoruesi.
 */
export function pendingWeights(rows: WeekWeightRow[]): number {
  return rows.filter((row) => !row.decision && row.proposal.weightKg !== null).length
}

const changed = (row: WeekWeightRow) => row.decision?.status === 'changed'

/** Pesha nga e cila niset rreshti: ajo e fazës së kaluar kur propozimi vjen prej saj (V168f), ndryshe e fundit. */
export function fromKg(row: Pick<WeekWeightRow, 'previousKg' | 'proposal'>): number | null {
  return row.proposal.basis?.kind === 'phase' ? row.proposal.basis.lastKg : row.previousKg
}

/** "Prano të gjitha": propozimi i çdo rreshti me peshë bëhet pesha e javës; ndryshimet e përdoruesit mbeten. */
export function acceptAll(rows: WeekWeightRow[]): WeekWeightDecision[] {
  return rows.flatMap((row) =>
    row.proposal.weightKg === null || changed(row)
      ? []
      : [{ slotId: row.slotId, exerciseId: row.exerciseId, weightKg: row.proposal.weightKg, status: 'accepted' as const }],
  )
}

/**
 * "Më vonë": mbetet pesha e javës së kaluar kur intervali është i njëjtë; kur ndryshon (V168g), ose kur s'ka
 * peshë të kaluar, mbetet propozimi (12–15 nuk merr peshën e 3–5), që rreshti "N pesha të reja presin vendimin" te Sot të ikë pas "Më vonë".
 */
export function postpone(rows: WeekWeightRow[]): WeekWeightDecision[] {
  return rows.flatMap((row) => {
    const weightKg = row.sameRange ? (row.previousKg ?? row.proposal.weightKg) : (row.proposal.weightKg ?? row.previousKg)
    return weightKg === null || changed(row) ? [] : [{ slotId: row.slotId, exerciseId: row.exerciseId, weightKg, status: 'postponed' as const }]
  })
}

const planOf = (program: Program, week: WeekRef, dayId: string) =>
  planSession(program, { run: 1, blockId: week.blockId, week: week.week, dayId, completed: false })

/** Java para kësaj në program (edhe në bllokun e mëparshëm), ose null te java e parë. */
function previousWeek(program: Program, week: WeekRef): WeekRef | null {
  if (week.week > 1) return { blockId: week.blockId, week: week.week - 1 }
  const blocks = [...program.blocks].sort(byPosition)
  const previous = blocks[blocks.findIndex((block) => block.id === week.blockId) - 1]
  return previous ? { blockId: previous.id, week: previous.weeks } : null
}

/** Kufiri i sipërm i intervalit; null kur targeti s'ka interval përsëritjesh. */
const topReps = (target: Target | undefined) => (target?.kind === 'reps' ? (target.max ?? target.min) : null)

/** Përsëritjet e synuara si tekst ("12–15", "5"), që dy javë të krahasohen; null për kohën. */
function rangeKey(target: Target): string | null {
  if (target.kind === 'reps') return `${target.min}-${target.max}`
  return target.kind === 'timed' ? null : String(target.reps)
}

/** A janë setet të bllokut: sipas id-së, ose sipas pozicionit te setet pa të. */
const inBlock = (set: HistorySet, block: { id: string; position: number }) => (set.blockId === undefined ? set.blockPosition === block.position : set.blockId === block.id)

/**
 * A u bënë setet e fundit me të njëjtin interval si `slot` (V196): sipas planit të javës së tyre; kur ai nuk
 * njihet (një program tjetër, një ushtrim i ndërruar), sipas përsëritjeve të bëra. Java para në program nuk e
 * thotë: pas një rinisjeje "java para" është Java 0, kurse pesha e fundit vjen nga 3–5.
 */
function liftedInRange(input: WeekWeightsInput, plans: (week: WeekRef, dayId: string) => SessionPlan, slot: PlannedSlot): boolean {
  const last = lastSessionSets(input.history, slot.exerciseId)
  if (last.length === 0) return true
  const block = input.program.blocks.find((candidate) => inBlock(last[0], candidate))
  const planned =
    block && last[0].week <= block.weeks
      ? input.program.days.flatMap((day) => plans({ blockId: block.id, week: last[0].week }, day.id).slots).filter((other) => other.exerciseId === slot.exerciseId)
      : []
  if (planned.length > 0) return planned.some((other) => rangeKey(other.target) === rangeKey(slot.target))
  const { target } = slot
  if (target.kind === 'timed') return false
  const [min, max] = target.kind === 'reps' ? [target.min, target.max ?? Infinity] : [target.reps, target.reps]
  const reps = Math.round(last.reduce((total, set) => total + (set.reps ?? 0), 0) / last.length)
  return reps >= min && reps <= max
}

/** Setet e javës së krahasimit vlejnë deri në kaq ditë (V168a). */
const PHASE_DAYS = 84

/**
 * Javën e krahasimit (V168a): nga blloqet para këtij, më i afërti ku plani i së njëjtës javë ka ushtrimin
 * me të njëjtin interval dhe me shkallë (Java 0 ka RIR, pa shtesë) dhe ku kjo xhiro ka sete të tij. Kur kjo
 * xhiro s'ka një të tillë (faza e parë e një rinisjeje), blloqet e xhiros së kaluar, nga i fundit (V196).
 * Kthen setet e seancës së fundit të asaj jave; null kur s'ka.
 */
function comparisonSets(
  input: WeekWeightsInput,
  plans: (week: WeekRef, dayId: string) => SessionPlan,
  slot: PlannedSlot,
): HistorySet[] | null {
  const blocks = [...input.program.blocks].sort(byPosition)
  const current = blocks.findIndex((block) => block.id === input.week.blockId)
  const since = new Date(input.now.getTime() - PHASE_DAYS * 86_400_000).toISOString()
  const candidates = [
    ...blocks.slice(0, current).reverse().map((block) => ({ block, ofRun: (run: number) => run === input.run })),
    ...[...blocks].reverse().map((block) => ({ block, ofRun: (run: number) => run === input.run - 1 })),
  ]
  for (const { block, ofRun } of candidates) {
    if (input.week.week > block.weeks) continue
    const planned = input.program.days.some((day) =>
      plans({ blockId: block.id, week: input.week.week }, day.id).slots.some(
        (other) => other.exerciseId === slot.exerciseId && other.blockIncreaseKg && rangeKey(other.target) === rangeKey(slot.target) && !(other.target.kind === 'reps' && other.target.rir),
      ),
    )
    if (!planned) continue
    const sets = input.history.filter(
      (set) =>
        ofRun(set.run) &&
        set.exerciseId === slot.exerciseId &&
        inBlock(set, block) &&
        set.week === input.week.week &&
        !set.isWarmup &&
        (set.weightKg ?? 0) > 0 &&
        set.reps !== null &&
        set.loggedAt >= since,
    )
    if (sets.length === 0) continue
    const last = sets.reduce((latest, set) => (set.loggedAt > latest.loggedAt ? set : latest))
    return sets.filter((set) => set.sessionId === last.sessionId)
  }
  return null
}

export function weekWeights(input: WeekWeightsInput): WeekWeightRow[] {
  const { program, week, history, now } = input
  const before = previousWeek(program, week)
  const startedAt = input.weekStartedAt
  const earlier = startedAt ? history.filter((set) => set.loggedAt < startedAt) : history
  // Plani i një jave lexohet shumë herë (java para, javët e krahasimit): një herë për (bllok, javë, ditë).
  const cache = new Map<string, SessionPlan>()
  const plans = (at: WeekRef, dayId: string) => {
    const key = `${at.blockId}|${at.week}|${dayId}`
    const plan = cache.get(key) ?? planOf(program, at, dayId)
    cache.set(key, plan)
    return plan
  }
  return [...program.days].sort(byPosition).flatMap((day) => {
    const plan = plans(week, day.id)
    const weighted = plan.slots.filter((slot) => program.exercises[slot.exerciseId]?.tracking === 'weight_reps')
    return weighted.map((slot) => {
      const exercise = program.exercises[slot.exerciseId]
      const last = before ? plans(before, day.id).slots.find((other) => other.slotId === slot.slotId) : undefined
      const sets = slot.blockIncreaseKg ? comparisonSets(input, plans, slot) : null
      const proposal = weightFor({
        exerciseId: slot.exerciseId,
        target: slot.target,
        exercise,
        history,
        now,
        override: input.overrides[slot.exerciseId] ?? null,
        steps: input.steps,
        progression: slot.progression ? { rule: slot.progression, topReps: topReps(last?.target), history: earlier } : null,
        phase: sets && slot.blockIncreaseKg ? { sets, increaseKg: slot.blockIncreaseKg } : null,
      })
      // Një vendim vlen vetëm për ushtrimin për të cilin u mor (editori mund ta ketë ndërruar).
      const decision = input.decisions.find((candidate) => candidate.slotId === slot.slotId && candidate.exerciseId === slot.exerciseId) ?? null
      return {
        slotId: slot.slotId,
        dayId: day.id,
        dayNumber: plan.dayNumber,
        exerciseId: slot.exerciseId,
        sets: slot.sets,
        target: slot.target,
        previousKg: lastWeight(history, slot.exerciseId),
        sameRange: liftedInRange(input, plans, slot),
        proposal,
        decision,
        weightKg: decision ? decision.weightKg : proposal.weightKg,
      }
    })
  })
}
