import { basePlan, openWorkouts } from '@/program/engine'
import { setsOf } from '@/program/history-index'
import { comparable, compareSince, type HistorySet, inBlock, type LastRun, lastRunCounts, lastRunSets, lastSessionSets, lastWeight, weightFor, type WeightProposal } from '@/program/loads'
import { isLightDay, lighten } from '@/program/light-week'
import type { Equipment, PlannedSlot, Pointer, Program, SessionPlan, Target } from '@/program/types'
import { lighterWeight } from './weekly-goals'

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
  maxDumbbellKg?: number | null
  gymKnown?: boolean
  /** Disqet e palestrës dhe shufra e çdo ushtrimi (V227d). */
  plates?: readonly number[]
  bars?: Readonly<Record<string, number>>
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
  /** Dita është e një jave të lehtë (V234): `weightKg` është 90% e kësaj peshe, me setet dhe synimin e lehtë. */
  light?: { fullKg: number | null }
}

/** Rreshti i një dite të lehtë; pesha e javës nuk ndryshon dhe vlen përsëri kur java e lehtë hiqet. */
export const lightRow = (row: WeekWeightRow, stepKg: number): WeekWeightRow => ({
  ...lighten(row),
  weightKg: row.weightKg === null ? null : lighterWeight(row.weightKg, stepKg),
  light: { fullKg: row.weightKg },
})

/** Rreshtat që presin një vendim: një ditë e lehtë merr 90% vetë dhe nuk pyet. */
const decidable = (rows: readonly WeekWeightRow[]) => rows.filter((row) => !row.light)

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

/**
 * Java që shqyrton ekrani: e treguesit kur ai është te dita e parë dhe java s'ka asgjë të mbyllur (java e kaluar u
 * mbyll), ose java e parë pas saj me një stërvitje të hapur (`openWorkouts`): pas një kthimi, javët e bëra kapërcehen.
 */
export function weekToReview(program: Program, pointer: Pointer, isClosed: (at: Pointer) => boolean = () => false): WeekRef | null {
  if (pointer.completed) return null
  const days = [...program.days].sort(byPosition)
  if (pointer.dayId === days[0]?.id && !days.some((day) => isClosed({ ...pointer, dayId: day.id }))) return { blockId: pointer.blockId, week: pointer.week }
  const next = openWorkouts(program, pointer, isClosed).find((at) => at.blockId !== pointer.blockId || at.week !== pointer.week)
  return next ? { blockId: next.blockId, week: next.week } : null
}

const changed = (row: WeekWeightRow) => row.decision?.status === 'changed'

/** A solli një stërvitje pas "Prano peshat" një propozim tjetër (V196e). Pesha e pranuar vlen derisa të pranohet e reja. */
export const reproposed = (row: Pick<WeekWeightRow, 'proposal' | 'decision'>) =>
  row.decision?.status === 'accepted' && row.proposal.weightKg !== null && row.decision.weightKg !== row.proposal.weightKg

/** Pesha që tregon rreshti te "Peshat e javës": ajo që ruan "Prano peshat", ose vendimi i përdoruesit. */
export const shownKg = (row: Pick<WeekWeightRow, 'proposal' | 'decision' | 'weightKg' | 'light'>) => (!row.light && reproposed(row) ? row.proposal.weightKg : row.weightKg)

/**
 * Peshat e reja që presin vendimin (rreshti "N pesha të reja" te Sot): rreshtat me një propozim pa vendim, ose me një
 * propozim që ndryshoi pas pranimit; po ata që "Prano peshat" do t'i ndryshonte (`acceptAll`).
 */
export function pendingWeights(rows: WeekWeightRow[]): number {
  return decidable(rows).filter((row) => (!row.decision && row.proposal.weightKg !== null) || reproposed(row)).length
}

/**
 * A është java e pranuar (V196): çdo propozim ka vendim, i ndryshuar me dorë ose i pranuar me po atë peshë. Kur një
 * stërvitje pas pranimit e ndryshon propozimin, vendimi pyetet përsëri: pesha e pranuar më parë nuk e ngrin javën.
 */
export function weekAccepted(all: WeekWeightRow[]): boolean {
  const rows = decidable(all)
  return (
    rows.some((row) => row.decision) &&
    rows.every((row) => row.proposal.weightKg === null || changed(row) || (row.decision?.status === 'accepted' && !reproposed(row)))
  )
}

/**
 * Pesha nga e cila niset rreshti: ajo e pranuar kur propozimi ndryshoi pas pranimit (V196e), ajo e fazës së kaluar kur propozimi vjen prej saj (V168f), ajo që mbetet kur e thotë
 * rreshti ("Mbetet 60 kg", V196), ndryshe e setit të fundit.
 */
export function fromKg(row: Pick<WeekWeightRow, 'previousKg' | 'proposal' | 'decision' | 'light'>): number | null {
  if (row.light) return row.light.fullKg
  if (reproposed(row)) return row.decision!.weightKg
  const { basis } = row.proposal
  // Edhe rregulli i progresit (V267a): rreshti nuk thotë njëherësh "rritet" dhe "qëndron".
  return basis?.kind === 'phase' || basis?.kind === 'progression' ? basis.lastKg : basis?.kind === 'held' ? basis.weightKg : row.previousKg
}

/** "Prano të gjitha": propozimi i çdo rreshti me peshë bëhet pesha e javës; ndryshimet e përdoruesit mbeten. */
export function acceptAll(rows: WeekWeightRow[]): WeekWeightDecision[] {
  return decidable(rows).flatMap((row) =>
    row.proposal.weightKg === null || changed(row)
      ? []
      : [{ slotId: row.slotId, exerciseId: row.exerciseId, weightKg: row.proposal.weightKg, status: 'accepted' as const }],
  )
}

/**
 * "Më vonë": mbetet pesha e javës së kaluar kur intervali është i njëjtë; kur ndryshon (V168g), ose kur s'ka
 * peshë të kaluar, mbetet propozimi (12–15 nuk merr peshën e 3–5), që rreshti "N pesha të reja" te Sot të ikë pas "Më vonë".
 * Një vendim i marrë tashmë mbetet; kur propozimi ndryshoi pas pranimit, "Më vonë" lë mënjanë vetëm të renë dhe pesha e
 * pranuar vlen (V196e).
 */
export function postpone(rows: WeekWeightRow[]): WeekWeightDecision[] {
  return decidable(rows).flatMap((row) => {
    if (row.decision && !reproposed(row)) return []
    const { basis } = row.proposal
    // Pas një seti të dështuar ose një uljeje, java e kaluar është pesha nga e cila niset rregulli (V267a).
    const lastKg = basis?.kind === 'progression' ? basis.lastKg : row.previousKg
    const weightKg = row.decision ? row.decision.weightKg : row.sameRange ? (lastKg ?? row.proposal.weightKg) : (row.proposal.weightKg ?? lastKg)
    return weightKg === null ? [] : [{ slotId: row.slotId, exerciseId: row.exerciseId, weightKg, status: 'postponed' as const }]
  })
}

const planOf = (program: Program, week: WeekRef, dayId: string) =>
  basePlan(program, { run: 1, blockId: week.blockId, week: week.week, dayId, completed: false })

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

/**
 * A u bënë setet e fundit me të njëjtin interval si `slot` (V196): sipas planit të javës së tyre; kur ai nuk
 * njihet (një program tjetër, një ushtrim i ndërruar) ose e ka ushtrimin me dy intervale (dita e rëndë 3–5, dita e
 * lehtë 10–12), sipas përsëritjeve të bëra. Java para në program nuk e thotë: pas një rinisjeje "java para" është
 * Java 0, kurse pesha e fundit vjen nga 3–5.
 */
function liftedInRange(input: WeekWeightsInput, plans: (week: WeekRef, dayId: string) => SessionPlan, slot: PlannedSlot): boolean {
  const last = lastSessionSets(input.history, slot.exerciseId)
  if (last.length === 0) return true
  const block = input.program.blocks.find((candidate) => inBlock(last[0], candidate))
  const planned = new Set(
    block && last[0].week <= block.weeks
      ? input.program.days
          .flatMap((day) => plans({ blockId: block.id, week: last[0].week }, day.id).slots)
          .filter((other) => other.exerciseId === slot.exerciseId)
          .map((other) => rangeKey(other.target))
      : [],
  )
  if (planned.size === 1) return planned.has(rangeKey(slot.target))
  const { target } = slot
  if (target.kind === 'timed') return false
  const [min, max] = target.kind === 'reps' ? [target.min, target.max ?? Infinity] : [target.reps, target.reps]
  const reps = Math.round(last.reduce((total, set) => total + (set.reps ?? 0), 0) / last.length)
  return reps >= min && reps <= max
}

type Plans = (week: WeekRef, dayId: string) => SessionPlan

/** RIR-i i synuar i një targeti; null pa të. */
const rirOf = (target: Target) => (target.kind === 'reps' ? (target.rir?.min ?? null) : null)

/** Blloqet ku plani i së njëjtës javë ka ushtrimin e slotit me të njëjtin interval, i fundit i pari. */
function sameWeekBlocks(program: Program, plans: Plans, week: number, slot: PlannedSlot, accepts: (other: PlannedSlot) => boolean) {
  return [...program.blocks]
    .sort(byPosition)
    .reverse()
    .filter(
      (block) =>
        week <= block.weeks &&
        program.days.some((day) =>
          plans({ blockId: block.id, week }, day.id).slots.some(
            (other) => other.exerciseId === slot.exerciseId && rangeKey(other.target) === rangeKey(slot.target) && accepts(other),
          ),
        ),
    )
}

/**
 * Ku e gjen seanca "Herën e kaluar" te xhiroja e kaluar (V196), sipas ushtrimit: po ato javë që krahason edhe
 * propozimi i peshës. Null te xhiroja e parë.
 */
export function lastRunOf(program: Program, at: { run: number; week: number }, slots: readonly PlannedSlot[], now: Date, history: readonly HistorySet[]): Record<string, LastRun> | null {
  if (at.run < 2 || !lastRunCounts(history, program.blocks, at.run, now)) return null
  const plans = plansOf(program)
  // 12–15 me RIR 2 (Java 0) nuk krahasohet me 12–15 deri në fund.
  const blocks = (slot: PlannedSlot) => sameWeekBlocks(program, plans, at.week, slot, (other) => rirOf(other.target) === rirOf(slot.target))
  return Object.fromEntries(slots.map((slot) => [slot.exerciseId, { blocks: blocks(slot), program: program.blocks }]))
}

/**
 * Javën e krahasimit (V168a): nga blloqet para këtij, më i afërti ku plani i së njëjtës javë ka ushtrimin
 * me të njëjtin interval dhe me shkallë (Java 0 ka RIR, pa shtesë) dhe ku kjo xhiro ka sete të tij. Kur kjo
 * xhiro s'ka një të tillë (faza e parë e një rinisjeje), blloqet e xhiros së kaluar, nga i fundit (V196).
 * Kthen setet e seancës së fundit të asaj jave; null kur s'ka.
 */
function comparisonSets(input: WeekWeightsInput, plans: Plans, slot: PlannedSlot, lastRunHolds: () => boolean): { sets: HistorySet[]; lastRun: boolean } | null {
  const { program, week, run } = input
  const since = compareSince(input.now)
  const position = program.blocks.find((block) => block.id === week.blockId)?.position ?? 0
  const blocks = sameWeekBlocks(program, plans, week.week, slot, (other) => Boolean(other.blockIncreaseKg) && rirOf(other.target) === null)
  for (const block of blocks.filter((candidate) => candidate.position < position)) {
    const sets = setsOf(input.history, slot.exerciseId).filter(
      (set) =>
        set.run === run &&
        inBlock(set, block) &&
        set.week === input.week.week &&
        !set.isWarmup &&
        !set.extra &&
        (set.weightKg ?? 0) > 0 &&
        set.reps !== null &&
        comparable(set, since),
    )
    if (sets.length === 0) continue
    const last = sets.reduce((latest, set) => (set.loggedAt > latest.loggedAt ? set : latest))
    return { sets: sets.filter((set) => set.sessionId === last.sessionId), lastRun: false }
  }
  if (!lastRunHolds()) return null
  const sets = lastRunSets(
    setsOf(input.history, slot.exerciseId).filter((set) => (set.weightKg ?? 0) > 0),
    { exerciseId: slot.exerciseId, run, week: week.week },
    { blocks, program: program.blocks },
  )
  return sets.length > 0 ? { sets, lastRun: true } : null
}

/** Plani i një jave lexohet shumë herë (java para, javët e krahasimit): një herë për (bllok, javë, ditë). */
function plansOf(program: Program): Plans {
  const cache = new Map<string, SessionPlan>()
  return (at, dayId) => {
    const key = `${at.blockId}|${at.week}|${dayId}`
    const plan = cache.get(key) ?? planOf(program, at, dayId)
    cache.set(key, plan)
    return plan
  }
}

export function weekWeights(input: WeekWeightsInput): WeekWeightRow[] {
  const { program, week, history, now } = input
  const startedAt = input.weekStartedAt
  const earlier = startedAt ? history.filter((set) => set.loggedAt < startedAt) : history
  const plans = plansOf(program)
  // Një herë për gjithë javën: kalon çdo set të historisë (V263d).
  let holds: boolean | undefined
  const lastRunHolds = () => (holds ??= input.run > 1 && lastRunCounts(history, program.blocks, input.run, now))
  return [...program.days].sort(byPosition).flatMap((day) => {
    const plan = plans(week, day.id)
    // Java me të cilën krahason rregulli i progresit: ajo para, pa javët e lehta (V234), që s'kanë sete në histori.
    let before = previousWeek(program, week)
    while (before && program.light && isLightDay(program.light, { ...before, run: input.run, dayId: day.id })) before = previousWeek(program, before)
    const compareWeek = before
    const weighted = plan.slots.filter((slot) => program.exercises[slot.exerciseId]?.tracking === 'weight_reps')
    return weighted.map((slot) => {
      const exercise = program.exercises[slot.exerciseId]
      const last = compareWeek ? plans(compareWeek, day.id).slots.find((other) => other.slotId === slot.slotId) : undefined
      const compared = slot.blockIncreaseKg ? comparisonSets(input, plans, slot, lastRunHolds) : null
      const proposal = weightFor({
        exerciseId: slot.exerciseId,
        target: slot.target,
        exercise,
        history,
        now,
        override: input.overrides[slot.exerciseId] ?? null,
        steps: input.steps,
        maxDumbbellKg: input.maxDumbbellKg,
        gymKnown: input.gymKnown,
        plates: input.plates,
        barKg: input.bars?.[slot.exerciseId],
        progression: slot.progression ? { rule: slot.progression, topReps: topReps(last?.target), history: earlier } : null,
        phase: compared && slot.blockIncreaseKg ? { ...compared, increaseKg: slot.blockIncreaseKg } : null,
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
