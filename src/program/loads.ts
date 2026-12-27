import { localDate, shiftDate } from '@/lib/calendar'
import { KG_PER_LB } from '@/lib/weight-unit'
import { compareText } from '@/lib/compare-text'
import { capDumbbell } from './gym'
import { setsOf } from './history-index'
import { BAR_KG, loadableBelow } from './plates'
import type { Equipment, ProgressionRule, Target, Tracking } from './types'

// 1RM dhe pesha e sugjeruar (SPEC §7). Funksione të pastra mbi historinë e seteve.

export interface HistorySet {
  id: string
  exerciseId: string
  /** Vendi i ditës ku u bë; null te ushtrimi shtesë. */
  slotId?: string | null
  /** Set pas atyre të planit (V241): hyn te forca dhe rekordet, por jo te pesha e punës që lexon rregulli i progresit. */
  extra?: true
  sessionId: string
  run: number
  /** Blloku i programit: dy programe kanë blloqe me të njëjtin pozicion (V168a). */
  blockId?: string
  blockPosition: number
  blockName: string
  /** `programs.template` i programit të seancës. */
  template?: string | null
  blockWeeks: number
  week: number
  setNumber: number
  weightKg: number | null
  reps: number | null
  /** Sekondat e mbajtura te setet me kohë. */
  seconds?: number | null
  rir: number | null
  isWarmup: boolean
  loggedAt: string
}

const DAY_MS = 86_400_000
const WINDOW_DAYS = 28

/** e1RM me formulën Epley; vetëm sete me peshë dhe 1–15 përsëritje (RIR = 0 kur mungon). */
export function e1rm(weightKg: number | null, reps: number | null, rir?: number | null): number | null {
  if (!weightKg || weightKg <= 0 || !reps || reps < 1 || reps > 15) return null
  return weightKg * (1 + (reps + (rir ?? 0)) / 30)
}

const setE1rm = (set: HistorySet) => (set.isWarmup ? null : e1rm(set.weightKg, set.reps, set.rir))

/**
 * 1RM aktuale: më e larta nga 28 ditët e fundit; pa asgjë në 28 ditë, e fundit e njohur. Vlera me
 * dorë vlen derisa një set pas saj të japë më shumë.
 */
export function currentOneRm(
  history: readonly HistorySet[],
  exerciseId: string,
  now: Date,
  override?: { oneRmKg: number; setAt: string } | null,
): number | null {
  const known = setsOf(history, exerciseId)
    .map((set) => ({ at: set.loggedAt, value: setE1rm(set) }))
    .filter((entry): entry is { at: string; value: number } => entry.value !== null)
    .sort((a, b) => compareText(b.at, a.at))
  if (override) {
    const after = known.filter((entry) => entry.at > override.setAt).map((entry) => entry.value)
    return Math.max(override.oneRmKg, ...after)
  }
  if (known.length === 0) return null
  const since = new Date(now.getTime() - WINDOW_DAYS * DAY_MS).toISOString()
  const recent = known.filter((entry) => entry.at >= since).map((entry) => entry.value)
  return recent.length > 0 ? Math.max(...recent) : known[0].value
}

/** Forca e tanishme e dëshmuar: vlera me dorë ose setet e 28 ditëve të fundit; null pa to (pushimi nuk e provon rënien). */
function recentOneRm(input: Pick<WeightInput, 'history' | 'exerciseId' | 'now' | 'override'>): number | null {
  const since = new Date(input.now.getTime() - WINDOW_DAYS * DAY_MS).toISOString()
  const recent = setsOf(input.history, input.exerciseId).filter((set) => set.loggedAt >= since)
  return currentOneRm(input.override ? input.history : recent, input.exerciseId, input.now, input.override)
}

/** Rrumbullakim poshtë sipas hapit, pa gabimet e numrave dhjetorë (7,5 / 2,5 mbetet 3). */
export function roundDown(weightKg: number, step: number): number {
  const steps = Math.floor(weightKg / step + 1e-9)
  return Math.round(steps * step * 100) / 100
}

/** 1RM / (1 + (përsëritjet + RIR) / 30): pesha e saktë për një numër përsëritjesh, para rrumbullakimit. */
const exactWeight = (oneRmKg: number, reps: number, rir = 0) => oneRmKg / (1 + (reps + rir) / 30)

/** Sa përsëritje pritet të dalin me këtë peshë, me aq RIR sa kërkohet: e kundërta e `exactWeight`. */
const expectedReps = (oneRmKg: number, weightKg: number, rir: number) => (oneRmKg / weightKg - 1) * 30 - rir

/** Kaq përsëritje mbi kufirin e sipërm e bëjnë peshën e rrumbullakosur shumë të lehtë (V196). */
const TOO_LIGHT_REPS = 2

/**
 * Pesha e saktë te hapi i pajisjes (V196): poshtë, si te §7; por kur ajo del aq e lehtë sa priten dy përsëritje
 * ose më shumë mbi intervalin, vlen hapi tjetër lart, nëse edhe me të pritet të paktën mesi i intervalit. Pa këtë,
 * një kabllo me hap 5 kg mban të njëjtën peshë te 9–11 dhe te 6–8.
 */
export function roundToRange(oneRmKg: number, range: { min: number; top: number; rir: number }, stepKg: number): number {
  const below = roundDown(exactWeight(oneRmKg, range.top, range.rir), stepKg)
  if (below > 0 && expectedReps(oneRmKg, below, range.rir) < range.top + TOO_LIGHT_REPS - 1e-9) return below
  const above = Math.round((below + stepKg) * 100) / 100
  return Math.round(expectedReps(oneRmKg, above, range.rir)) >= (range.min + range.top) / 2 ? above : below
}

/** Pesha për një interval përsëritjesh: 1RM / (1 + kufiri i sipërm / 30), poshtë sipas hapit. */
export function suggestedWeight(oneRmKg: number, maxReps: number, step: number): number {
  return roundDown(exactWeight(oneRmKg, maxReps), step)
}

const DEFAULT_STEP = 2.5
/** Hapat e §7, si parazgjedhjet e `user_settings.weight_steps` te Supabase. */
const DEFAULT_STEPS: Partial<Record<Equipment, number>> = { barbell: 2.5, ez_bar: 2.5, dumbbell: 2, cable: 5, machine: 5, kettlebell: 4 }

/** Hapi i peshës sipas pajisjes: cilësimi i përdoruesit, ose parazgjedhja e §7. */
export function weightStep(equipment: Equipment, steps: Partial<Record<Equipment, number>>): number {
  return steps[equipment] ?? DEFAULT_STEPS[equipment] ?? DEFAULT_STEP
}

export interface Reference {
  /** "Java 0" ose "Faza 1 · Java 2" ("previous_block"); "Herën e fundit" ("last_time"). */
  kind: 'previous_block' | 'last_time'
  blockName: string
  /** `programs.template` i programit të setit: emrat e bllokut përkthehen vetëm me të. */
  template?: string | null
  blockWeeks: number
  week: number
  setNumber: number
  weightKg: number | null
  reps: number | null
  /** Vetëm te setet me kohë. */
  seconds?: number
}

const latestFirst = (a: HistorySet, b: HistorySet) => compareText(b.loggedAt, a.loggedAt)

/**
 * Seti i `setNumber`-t i seancës sipas radhës, si te Historiku (V222a: pas "Fshi setin" numrat e ruajtur kanë vrima),
 * ose i fundit i saj kur ka më pak sete. I njëjti ushtrim mund të jetë në dy vende të ditës: radha numërohet brenda
 * `slotId`; kur ai vend s'ka sete në këtë seancë (program tjetër, "Vetëm sot"), brenda vendit të parë të saj.
 */
function setOf(sets: HistorySet[], setNumber: number, slotId?: string) {
  const all = sets.filter((set) => !set.isWarmup)
  const first = [...all].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))[0]
  const own = all.filter((set) => set.slotId === slotId)
  const working = (own.length ? own : all.filter((set) => set.slotId === first?.slotId)).sort((a, b) => a.setNumber - b.setNumber || a.loggedAt.localeCompare(b.loggedAt))
  return working[setNumber - 1] ?? working.at(-1)
}

function asReference(kind: Reference['kind'], set: HistorySet): Reference {
  const { blockName, blockWeeks, week, setNumber, weightKg, reps, seconds } = set
  return { kind, blockName, blockWeeks, week, setNumber, weightKg, reps, ...(seconds ? { seconds } : {}), ...(set.template ? { template: set.template } : {}) }
}

type BlockRef = { id: string; position: number }

/** A janë setet të bllokut: sipas id-së, ose sipas pozicionit te setet pa të. */
export const inBlock = (set: HistorySet, block: BlockRef) => (set.blockId === undefined ? set.blockPosition === block.position : set.blockId === block.id)

/** Setet e javës së krahasimit vlejnë deri në kaq ditë (V168a), sipas kalendarit (V253a). */
const COMPARE_DAYS = 84
const dayOf = (at: string | Date) => localDate(new Date(at))
export const compareSince = (now: Date) => shiftDate(localDate(now), -COMPARE_DAYS)
/** A është seti brenda kufirit: data e tij nga `compareSince` e tutje. */
export const comparable = (set: Pick<HistorySet, 'loggedAt'>, since: string) => dayOf(set.loggedAt) >= since

/**
 * A vlen ende xhiroja e kaluar (V253a): 84 ditët maten nga fundi i saj deri te nisja e xhiros `run` (deri sot kur ajo
 * s'ka ende sete), jo nga sot te çdo set. Faza e parë e një programi 12-javor bie ndryshe gjithmonë jashtë.
 */
export function lastRunCounts(history: readonly HistorySet[], program: readonly BlockRef[], run: number, now: Date): boolean {
  let end = ''
  let start = localDate(now)
  for (const set of history) {
    if ((set.run !== run - 1 && set.run !== run) || !program.some((block) => inBlock(set, block))) continue
    const date = dayOf(set.loggedAt)
    if (set.run === run) start = date < start ? date : start
    else end = date > end ? date : end
  }
  return end !== '' && shiftDate(end, COMPARE_DAYS) >= start
}

/** Ku kërkohet java e krahasimit te xhiroja e kaluar e programit (V196). */
export interface LastRun {
  /** Blloqet që planifikojnë ushtrimin me të njëjtin interval në këtë javë, i fundit i pari. */
  blocks: readonly BlockRef[]
  /** Të gjitha blloqet e programit. */
  program: readonly BlockRef[]
}

/** Një set me përsëritje ose me sekonda. */
const measured = (set: HistorySet) => !set.extra && (set.reps !== null || (set.seconds ?? null) !== null)

/**
 * Setet e punës së një ushtrimi te e njëjta javë e xhiros së kaluar (V196): seanca e fundit e bllokut të parë te
 * `blocks` që ka të tilla. Bosh kur ushtrimi është bërë më pas te një program tjetër: atëherë forca lexohet prej tij.
 */
export function lastRunSets(history: HistorySet[], at: { exerciseId: string; run: number; week: number }, lastRun: LastRun): HistorySet[] {
  const mine = setsOf(history, at.exerciseId).filter((set) => !set.isWarmup).sort(latestFirst)
  const elsewhere = mine.find((set) => !lastRun.program.some((block) => inBlock(set, block)))
  for (const block of lastRun.blocks) {
    const last = mine.find((set) => set.run === at.run - 1 && set.week === at.week && inBlock(set, block) && measured(set))
    if (last) return elsewhere && elsewhere.loggedAt > last.loggedAt ? [] : mine.filter((set) => set.sessionId === last.sessionId && measured(set))
  }
  return []
}

/**
 * Referenca e §7: e njëjta javë te blloku i mëparshëm (seanca më e fundit), i njëjti set. Me `run`, blloku i
 * mëparshëm është i së njëjtës xhiro dhe i këtij programi; faza e parë e një xhiroje të re merr javën e krahasimit të
 * xhiros së kaluar (`lastRunSets`, V196). Pa to: seti i njëjtë herën e fundit që u bë ushtrimi, jashtë seancës së tanishme.
 */
export function reference(
  history: HistorySet[],
  at: { exerciseId: string; blockPosition: number; week: number; setNumber: number; sessionId?: string; run?: number; lastRun?: LastRun; slotId?: string },
): Reference | null {
  const mine = setsOf(history, at.exerciseId).filter((set) => set.sessionId !== at.sessionId).sort(latestFirst)
  const { run, lastRun } = at
  const before = lastRun?.program.find((block) => block.position === at.blockPosition - 1)
  const previous =
    mine.find((set) => set.blockPosition === at.blockPosition - 1 && set.week === at.week && (run === undefined || set.run === run) && (!before || inBlock(set, before))) ??
    (run === undefined || !lastRun ? undefined : lastRunSets(mine, { exerciseId: at.exerciseId, run, week: at.week }, lastRun)[0])
  if (previous) {
    const match = setOf(mine.filter((set) => set.sessionId === previous.sessionId), at.setNumber, at.slotId)
    if (match) return asReference('previous_block', match)
  }
  const [last] = mine
  if (!last) return null
  const match = setOf(mine.filter((set) => set.sessionId === last.sessionId), at.setNumber, at.slotId)
  return match ? asReference('last_time', match) : null
}

/**
 * Pesha e drop set-it (§4): ajo e javës 1 të bllokut për këtë ushtrim, në të njëjtën xhiro; ose
 * një përqindje e peshës së setit kur receta e jep. Kur ajo e javës 1 mungon ose s'është nën peshën e setit (një drop
 * set nuk është kurrë më i rëndë se seti, V212): rreth 20% më pak, poshtë sipas hapit (V251d). Null vetëm kur as kjo
 * s'jep një peshë. Te një ditë më e lehtë (`lighter`) pesha e javës 1 ulet me të njëjtën pjesë 90%, dhe drop set-i është të
 * paktën 10% nën setin (V270d).
 */
export function dropWeight(
  history: HistorySet[],
  at: { exerciseId: string; run: number; blockPosition: number },
  setWeightKg: number,
  technique: { percent?: number },
  step: number,
  lighter = false,
): number | null {
  if (technique.percent) return roundDown((setWeightKg * technique.percent) / 100, step)
  const weekOne = setsOf(history, at.exerciseId)
    .filter(
      (set) =>
        set.run === at.run &&
        set.blockPosition === at.blockPosition &&
        set.week === 1 &&
        !set.isWarmup &&
        set.weightKg !== null,
    )
    .sort((a, b) => a.setNumber - b.setNumber)
  const full = weekOne[0]?.weightKg ?? null
  const weightKg = full !== null && lighter ? roundDown(full * 0.9, step) || full : full
  if (weightKg !== null && (lighter ? weightKg <= setWeightKg * 0.9 + 1e-9 : weightKg < setWeightKg)) return weightKg
  const fallback = roundDown(setWeightKg * 0.8, step)
  return fallback > 0 && fallback < setWeightKg ? fallback : null
}

/**
 * Rregulli i vetëm i rekordit (§0.3a, V249c): hera e parë e një ushtrimi nuk është rekord. `best` është e1RM-ja më e lartë
 * e seteve të mëparshme të ushtrimit (edhe të kësaj seance), `earlier` thotë që ndonjë prej tyre është e një seance
 * tjetër: brenda seancës së parë, dhe për e1RM-në e parë pas 30 përsëritjeve (që s'kanë e1RM), nuk ka rekord.
 */
export function e1rmGain(value: number | null, best: number, earlier: boolean): { e1rmKg: number; previousBestKg: number; gainKg: number } | null {
  return value !== null && earlier && best > 0 && value > best ? { e1rmKg: value, previousBestKg: best, gainKg: value - best } : null
}

/**
 * Rekordet në moment (§6): pesha më e madhe për këtë numër përsëritjesh (asnjë set i mëparshëm me
 * aq ose më shumë përsëritje nuk e arriti) dhe e1RM më e lartë. Asnjë herën e parë të ushtrimit (V249c).
 */
export function personalRecords(set: HistorySet, history: HistorySet[]): { weightForReps: boolean; e1rm: boolean } {
  const none = { weightForReps: false, e1rm: false }
  const previous = setsOf(history, set.exerciseId).filter((other) => other.id !== set.id && !other.isWarmup)
  if (set.isWarmup || !previous.some((other) => other.sessionId !== set.sessionId) || !set.weightKg || !set.reps) return none
  const weight = set.weightKg
  const reps = set.reps
  const weightForReps = previous.every((other) => (other.reps ?? 0) < reps || (other.weightKg ?? 0) < weight)
  return { weightForReps, e1rm: e1rmRecord(set, history) !== null }
}

/**
 * Rekordi i e1RM-së për setin, me sa e kalon më të mirin e mëparshëm ("rekord +1,5"); null kur
 * seti nuk e kalon, ose herën e parë të ushtrimit (`e1rmGain`).
 */
export function e1rmRecord(set: HistorySet, history: HistorySet[]): { e1rmKg: number; previousBestKg: number; gainKg: number } | null {
  let best = 0
  let earlier = false
  for (const other of setsOf(history, set.exerciseId)) {
    if (other.id === set.id || other.isWarmup) continue
    const value = setE1rm(other)
    if (value === null) continue
    best = Math.max(best, value)
    earlier ||= other.sessionId !== set.sessionId
  }
  return e1rmGain(setE1rm(set), best, earlier)
}

/**
 * Pragu i rekordit (§0.3a): përsëritjet më të pakta që me këtë peshë japin një e1RM më të lartë se
 * çdo set i mëparshëm i ushtrimit.
 */
export function recordThreshold(
  history: HistorySet[],
  at: { exerciseId: string; weightKg: number; min: number; max: number | null; /** Seanca e hapur: setet e saj vetëm s'mjaftojnë (V249c). */ sessionId?: string },
): { reps: number; e1rmKg: number } | null {
  const mine = setsOf(history, at.exerciseId)
  if (!mine.some((set) => set.sessionId !== at.sessionId && setE1rm(set) !== null)) return null
  const best = Math.max(0, ...mine.map((set) => setE1rm(set) ?? 0))
  if (best === 0) return null
  const top = at.max ?? at.min
  for (let reps = 1; reps <= 15; reps++) {
    const value = e1rm(at.weightKg, reps) ?? 0
    if (value > best) return reps >= at.min && reps <= top + 2 ? { reps, e1rmKg: value } : null
  }
  return null
}

/** Progresion çdo seancë (§4): fillon nga pesha fillestare, rritet pas një seance të mbyllur, ulet pas N dështimesh. */
export function linearWeight(
  target: { startKg: number; incrementKg: number; failuresBeforeDeload: number; deloadPercent: number },
  previous: { weightKg: number; allRepsDone: boolean }[],
  step: number,
): number {
  const [last] = previous
  if (!last) return target.startKg
  if (last.allRepsDone) return plusKg(last.weightKg, target.incrementKg, step)
  const failures = previous.slice(0, target.failuresBeforeDeload)
  if (failures.length === target.failuresBeforeDeload && failures.every((session) => !session.allRepsDone)) {
    return roundDown(last.weightKg * (1 - target.deloadPercent / 100), step)
  }
  return last.weightKg
}

/** Pesha për `percent_1rm`, nga 1RM aktuale. */
export function percentWeight(oneRmKg: number, percent: number, step: number): number {
  return roundDown((oneRmKg * percent) / 100, step)
}

/** Nga vjen pesha e propozuar: llogaria që i tregohet përdoruesit pranë peshës. */
export type WeightBasis =
  | { kind: 'one_rm'; oneRmKg: number; reps: number; /** RIR i synuar (0 kur targeti s'ka). */ rir: number; exactKg: number; stepKg: number }
  /** Pesha e seancës së fundit mbajti intervalin (V196): 1RM-ja do ta ulte, ndaj pesha mbetet. */
  | { kind: 'held'; weightKg: number; min: number }
  /** Ushtrim me histori, por pa e1RM (setet mbi 15 përsëritje): pesha e fundit e përdorur. */
  | { kind: 'last_weight'; weightKg: number }
  /** Ushtrim pa histori: "Zgjidh peshën ku mbyll X–Y përsëritje". */
  | { kind: 'choose'; min: number; max: number | null }
  | { kind: 'percent_1rm'; oneRmKg: number; percent: number; exactKg: number; stepKg: number }
  /** %1RM pa 1RM: përdoruesi e vendos me dorë. */
  | { kind: 'needs_one_rm' }
  /** Propozimi e kalonte dumbbell-in më të rëndë të palestrës (V227d): pesha mbetet te ai. */
  | { kind: 'gym_max'; maxKg: number }
  /** Pesha e mbajtur ose e fundit nuk bëhet me pajisjet e palestrës (V227d): vlen ajo që bëhet, poshtë saj. */
  | { kind: 'gym_step'; fromKg: number; weightKg: number }
  /** Progresion çdo seancë (§4): nga seancat e mëparshme të ushtrimit. */
  | { kind: 'linear' }
  /**
   * Rregulli i progresit (V9): pesha e seancës së kaluar, plus shtesa kur u fitua. `repsTarget` (V105):
   * shtesa është mbi 10% të peshës, ndaj shtesa fitohet vetëm me kaq përsëritje (kufiri i sipërm + 2).
   * `repsFirst`: kufiri u arrit, por jo `repsTarget`, ndaj pesha mbetet dhe shtohen përsëritjet.
   */
  | { kind: 'progression'; lastKg: number; incrementKg: number; minRir: number; topReps: number; earned: boolean; repsTarget?: number; repsFirst?: true }
  /**
   * Nga faza në fazë (V168): pesha e punës e së njëjtës javë të bllokut të mëparshëm. `held`: pesha mbetet;
   * `repsFirst`: shtesa më e vogël është mbi 10% të peshës, ndaj fitohet vetëm me `repsTarget` në çdo set.
   * `light`: çdo set arriti kufirin e sipërm dhe e1RM-ja jep më shumë se shtesa më e madhe.
   * `incrementKg` është shtesa e propozuar, ose ajo që pret kur pesha mbetet.
   */
  | {
      kind: 'phase'
      blockName: string
      template?: string | null
      blockWeeks: number
      week: number
      lastKg: number
      incrementKg: number
      min: number
      held: boolean
      repsTarget?: number
      repsFirst?: true
      light?: true
    }

export interface WeightProposal {
  weightKg: number | null
  basis: WeightBasis | null
}

export interface WeightInput {
  exerciseId: string
  target: Target
  exercise: { equipment: Equipment; tracking: Tracking }
  history: HistorySet[]
  now: Date
  override?: { oneRmKg: number; setAt: string } | null
  steps?: Partial<Record<Equipment, number>>
  /** Dumbbell-i më i rëndë i palestrës (V227d); null ose mungon: pa kufi. */
  maxDumbbellKg?: number | null
  /** Pajisjet janë thënë: pesha e propozuar bie te ajo që bëhet. Pa këtë, 17,5 kg e bërë mbetet 17,5 kg. */
  gymKnown?: boolean
  /** Disqet e palestrës dhe shufra e ushtrimit (V227d); pa disqe (lb), vlen vetëm hapi. */
  plates?: readonly number[]
  barKg?: number
  /**
   * Rregulli i progresit të slotit, kufiri i sipërm i intervalit të javës së kaluar (V9) dhe setet që
   * lexon rregulli: ato para javës që shqyrtohet (V2-E1-18); pa to, gjithë `history`.
   */
  progression?: { rule: ProgressionRule; topReps: number | null; history?: HistorySet[] } | null
  /** Setet e javës së krahasimit (V168) dhe `blockIncreaseKg` e slotit; vetëm për slotet me shtesë nga blloku në bllok. */
  phase?: { sets: HistorySet[]; increaseKg: { min: number; max: number }; /** Setet vijnë nga xhiroja e kaluar (V196). */ lastRun?: boolean } | null
}

/** Setet e punës me peshë të seancës më të fundit të ushtrimit, i fundit i pari. */
export function lastSessionSets(history: HistorySet[], exerciseId: string): HistorySet[] {
  const working = setsOf(history, exerciseId).filter((set) => !set.isWarmup && !set.extra && (set.weightKg ?? 0) > 0).sort(latestFirst)
  return working.filter((set) => set.sessionId === working[0]?.sessionId)
}

/** Pesha e setit të punës më të fundit të ushtrimit; null kur s'ka asnjë set me peshë. */
export function lastWeight(history: HistorySet[], exerciseId: string): number | null {
  return lastSessionSets(history, exerciseId)[0]?.weightKg ?? null
}

/**
 * Pesha e punës e disa seteve: ajo e setit në mes (⌈n/2⌉) kur renditen nga më i rëndi (V168b), që një set i
 * vetëm më i rëndë ose një ulje në fund të mos vendosë; me setet që e mbajtën atë peshë ose më shumë.
 */
function workingWeight(sets: HistorySet[]): { weightKg: number; atWeight: HistorySet[] } | null {
  const working = sets.filter((set) => !set.isWarmup && (set.weightKg ?? 0) > 0 && set.reps !== null).sort((a, b) => b.weightKg! - a.weightKg!)
  if (working.length === 0) return null
  const weightKg = working[Math.ceil(working.length / 2) - 1].weightKg!
  return { weightKg, atWeight: working.filter((set) => set.weightKg! >= weightKg) }
}

const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length

/**
 * Seti i parë që dështoi te hera e parë e një ushtrimi, kur seti pas tij në po atë vend u bë më lehtë (V212): app-i e
 * uli vetë, ndaj ai nuk ishte pesha e punës (V267a). Uljet me qëllim (piramida, back-off) mbeten.
 */
function correctedSet(history: readonly HistorySet[], sets: readonly HistorySet[], min: number): HistorySet | undefined {
  const [first, ...rest] = [...sets].sort((a, b) => compareText(a.loggedAt, b.loggedAt))
  if (!first || (first.reps ?? min) >= min) return undefined
  const next = rest.find((set) => set.slotId === first.slotId)
  if (!next || (next.weightKg ?? 0) >= (first.weightKg ?? 0)) return undefined
  const earlier = setsOf(history, first.exerciseId).some((set) => !set.isWarmup && set.sessionId !== first.sessionId && set.loggedAt < first.loggedAt)
  return earlier ? undefined : first
}

function withoutCorrected(history: HistorySet[], sets: HistorySet[], min: number): HistorySet[] {
  const corrected = correctedSet(history, sets, min)
  return corrected ? sets.filter((set) => set !== corrected) : sets
}

/** Shuma e dy peshave në kg. Në lb mblidhen numrat që shihen, që dy shifrat e kg të mos grumbullohen te 140,1 (V267b). */
function plusKg(weightKg: number, addKg: number, stepKg: number): number {
  const lbStep = stepKg / KG_PER_LB
  if (Math.abs(lbStep - Math.round(lbStep)) > 1e-6) return Math.round((weightKg + addKg) * 100) / 100
  const tenths = (kg: number) => Math.round((kg / KG_PER_LB) * 10)
  return Math.round(((tenths(weightKg) + tenths(addKg)) / 10) * KG_PER_LB * 100) / 100
}

/**
 * Pesha që seanca e fundit e provoi për këtë interval (V196): mesatarisht të paktën kufiri i poshtëm, me RIR-in e
 * synuar kur targeti e ka (i paregjistruar vlen 0). Null kur s'ka të tillë, ose kur 1RM-ja me dorë erdhi pas saj.
 */
function provenWeight(input: WeightInput, min: number, rir: number): number | null {
  const last = workingWeight(withoutCorrected(input.history, lastSessionSets(input.history, input.exerciseId), min))
  if (!last || (input.override && last.atWeight.every((set) => set.loggedAt <= input.override!.setAt))) return null
  const held = mean(last.atWeight.map((set) => set.reps!)) >= min && mean(last.atWeight.map((set) => set.rir ?? 0)) >= rir
  return held ? last.weightKg : null
}

/**
 * Shtesa e rregullit të progresit sipas hapit të pajisjes (bordi "Ndërto", V2-E1-10): shumëfishi i
 * hapit më afër shtesës (në mes, më i vogli), të paktën një hap. Me dumbbell (2 kg) +2,5 bëhet +2;
 * me kabllo (5 kg) +5.
 */
export function progressionIncrement(incrementKg: number, stepKg: number): number {
  const steps = Math.max(1, Math.round(incrementKg / stepKg - 1e-9))
  return Math.round(steps * stepKg * 100) / 100
}

/** Shtesa më e madhe e lejuar si pjesë e peshës së fundit (V105). */
const MAX_INCREASE = 0.1
/** Përsëritjet mbi kufirin e sipërm që fitojnë një shtesë të madhe (progresioni i dyfishtë, V105). */
const EXTRA_REPS = 2

/**
 * Rregulli i progresit (V9): pesha më e rëndë e seancës së kaluar, plus shtesa kur çdo set arriti
 * kufirin e sipërm me RIR të mjaftueshëm. Null pa rregull, pa javë të kaluar ose pa seancë.
 */
function progressionWeight(input: WeightInput): WeightProposal | null {
  const rule = input.progression?.rule
  const topReps = input.progression?.topReps ?? null
  // Intervali i javës që shqyrtohet ndryshon nga ai i javës së kaluar (V105): rregulli nuk vlen.
  if (input.target.kind !== 'reps' || topReps !== (input.target.max ?? input.target.min)) return null
  const history = input.progression?.history ?? input.history
  const last = withoutCorrected(history, lastSessionSets(history, input.exerciseId), input.target.min)
  if (!rule || topReps === null || last.length === 0) return null
  const lastKg = Math.max(...last.map((set) => set.weightKg ?? 0))
  const stepKg = weightStep(input.exercise.equipment, input.steps ?? {})
  const incrementKg = progressionIncrement(rule.incrementKg, stepKg)
  // RIR-i i paregjistruar vlen 0, si te e1RM-ja (§7).
  const reached = (reps: number) => last.every((set) => (set.reps ?? 0) >= reps && (set.rir ?? 0) >= rule.minRir)
  // Shtesa mbi 10% të peshës (kabllo 20 kg + 5, V105, ACSM 2–10%): progresion i dyfishtë. Pesha mbetet
  // dhe shtohen përsëritjet derisa çdo set të arrijë kufirin + 2; atëherë fitohet shtesa e plotë.
  const big = incrementKg > lastKg * MAX_INCREASE + 1e-9
  const repsTarget = big ? topReps + EXTRA_REPS : topReps
  const earned = reached(repsTarget)
  const repsFirst = big && !earned && reached(topReps)
  return {
    weightKg: earned ? plusKg(lastKg, incrementKg, stepKg) : lastKg,
    basis: {
      kind: 'progression',
      lastKg,
      incrementKg,
      minRir: rule.minRir,
      topReps,
      earned,
      ...(big ? { repsTarget } : {}),
      ...(repsFirst ? { repsFirst: true as const } : {}),
    },
  }
}

export interface PhaseInput {
  /** Setet e ushtrimit në seancën e fundit të javës së krahasimit. */
  sets: HistorySet[]
  /** Intervali i javës, i njëjtë në të dy blloqet. */
  min: number
  max: number | null
  increaseKg: { min: number; max: number }
  stepKg: number
  oneRmKg: number | null
  /** 1RM-ja nga 28 ditët e fundit (ose me dorë); null pa sete në to: rënia e forcës nuk gjykohet. */
  recentOneRmKg: number | null
  /** RIR i synuar i targetit (0 kur s'ka). */
  rir?: number
}

/** Nën kaq të e1RM-së së javës së krahasimit, forca ka rënë dhe ajo javë nuk vlen më (V168h). */
const STRENGTH_KEPT = 0.9

/**
 * Pesha nga faza në fazë (V168b–e, h): niset nga pesha e punës e javës së krahasimit (seti në mes kur renditen
 * nga më i rëndi), rritet brenda `blockIncreaseKg` kur intervali u mbajt, ndryshe mbetet. Null pa sete
 * me peshë dhe përsëritje, ose kur setet e 28 ditëve të fundit e japin 1RM-në mbi 10% më të ulët (dëmtim): atëherë vlen §7.
 */
export function phaseWeight(input: PhaseInput): WeightProposal | null {
  const working = input.sets.filter((set) => !set.isWarmup && (set.weightKg ?? 0) > 0 && set.reps !== null)
  const work = workingWeight(working)
  if (!work) return null
  const { min, max, stepKg, increaseKg, oneRmKg, recentOneRmKg } = input
  const { blockName, blockWeeks, week } = working[0]
  const thenKg = Math.max(0, ...working.map((set) => setE1rm(set) ?? 0))
  if (recentOneRmKg && recentOneRmKg < thenKg * STRENGTH_KEPT) return null
  const { weightKg: lastKg, atWeight } = work
  const least = progressionIncrement(increaseKg.min, stepKg)
  const basis = { kind: 'phase' as const, blockName, blockWeeks, week, lastKg, incrementKg: least, min, held: false, ...(working[0].template ? { template: working[0].template } : {}) }
  const plus = (kg: number) => plusKg(lastKg, kg, stepKg)
  if (mean(atWeight.map((set) => set.reps!)) < min) return { weightKg: lastKg, basis: { ...basis, held: true } }
  const top = max ?? min
  const topped = working.every((set) => set.reps! >= top)
  const estimate = oneRmKg ? roundDown(exactWeight(oneRmKg, top, input.rir ?? 0), stepKg) : 0
  // Shtesa më e vogël mbi 10% të peshës (dumbbell 8 + 2): si te V105, çdo set duhet të arrijë kufirin + 2;
  // kufiri mjafton vetëm kur edhe 1RM-ja e mban peshën e re.
  if (least > lastKg * MAX_INCREASE + 1e-9) {
    const repsTarget = top + EXTRA_REPS
    return working.every((set) => set.reps! >= repsTarget) || (topped && estimate >= plus(least))
      ? { weightKg: plus(least), basis }
      : { weightKg: lastKg, basis: { ...basis, held: true, repsTarget, repsFirst: true } }
  }
  const most = Math.max(least, roundDown(Math.min(increaseKg.max, lastKg * MAX_INCREASE), stepKg))
  // Çdo set në kufirin e sipërm: pesha ishte e lehtë, ndaj shtesa nuk ndalet te kufiri i fazës (V168d).
  const light = topped && estimate > plus(most)
  const weightKg = light ? estimate : Math.min(Math.max(estimate, plus(least)), plus(most))
  return { weightKg, basis: { ...basis, incrementKg: Math.round((weightKg - lastKg) * 100) / 100, ...(light ? { light: true as const } : {}) } }
}

/**
 * Pesha që pajisja mund të ngarkojë, jo mbi `weightKg` (V227d): shufra me disqet e palestrës; dumbbell dhe EZ (dhe
 * shufra pa disqe të njohura, ose nën peshën e shufrës) te rrjeta e hapit. Kabllot, makinat dhe të tjerat mbeten.
 */
function loadableWeight(weightKg: number, input: GymInput): number {
  const { equipment } = input.exercise
  if (equipment !== 'barbell' && equipment !== 'ez_bar' && equipment !== 'dumbbell') return weightKg
  const onPlates = equipment === 'barbell' && input.plates ? loadableBelow(weightKg, input.barKg ?? BAR_KG, input.plates) : null
  const step = weightStep(equipment, input.steps ?? {})
  // Një cent tolerancë: hapat e lb nuk janë numra të plotë kg.
  const loaded = onPlates ?? (Math.round(Math.max(1, Math.floor((weightKg + 0.01) / step)) * step * 100) / 100)
  return Math.abs(loaded - weightKg) < 0.015 || weightKg <= 0 ? weightKg : loaded
}

/** Llogaria që shoqëron peshën e ulur te ajo që bëhet: teksti nuk thotë një peshë tjetër nga numri. */
function loadedBasis(basis: WeightBasis | null, weightKg: number): WeightBasis | null {
  const from = (fromKg: number): WeightBasis => ({ kind: 'gym_step', fromKg, weightKg })
  const gain = (lastKg: number) => Math.round((weightKg - lastKg) * 100) / 100
  switch (basis?.kind) {
    case 'held':
    case 'last_weight':
      return from(basis.weightKg)
    case 'progression':
      return basis.earned ? { ...basis, incrementKg: gain(basis.lastKg) } : from(basis.lastKg)
    case 'phase':
      return basis.held ? from(basis.lastKg) : { ...basis, incrementKg: gain(basis.lastKg) }
    default:
      return basis
  }
}

/** Pesha e propozuar për slotin, me llogarinë që e jep (§7), brenda asaj që ka palestra (V227d). */
export function weightFor(input: WeightInput): WeightProposal {
  return withinGym(proposedWeight(input), input)
}

export type GymInput = Pick<WeightInput, 'steps' | 'maxDumbbellKg' | 'gymKnown' | 'plates' | 'barKg'> & { exercise: Pick<WeightInput['exercise'], 'equipment'> }

/** Propozimi i kthyer te një peshë që palestra ka (V227d); e përdor edhe stërvitja e lirë (V261b). */
export function withinGym(proposal: WeightProposal, input: GymInput): WeightProposal {
  if (proposal.weightKg === null) return proposal
  const capped = capDumbbell(proposal.weightKg, input.exercise.equipment, input.maxDumbbellKg)
  if (capped !== proposal.weightKg) return { weightKg: capped, basis: { kind: 'gym_max', maxKg: capped } }
  const weightKg = input.gymKnown ? loadableWeight(capped, input) : capped
  return weightKg === capped ? proposal : { weightKg, basis: loadedBasis(proposal.basis, weightKg) }
}

function proposedWeight(input: WeightInput): WeightProposal {
  const { target } = input
  if (target.kind === 'timed') return { weightKg: null, basis: null }
  const progressed = progressionWeight(input)
  if (progressed) return progressed
  const stepKg = weightStep(input.exercise.equipment, input.steps ?? {})
  if (target.kind === 'linear') {
    const sessions = new Map<string, HistorySet[]>()
    for (const set of setsOf(input.history, input.exerciseId).filter((entry) => !entry.isWarmup).sort(latestFirst)) {
      sessions.set(set.sessionId, [...(sessions.get(set.sessionId) ?? []), set])
    }
    const previous = [...sessions.values()].map((sets) => ({
      weightKg: sets[0].weightKg ?? 0,
      allRepsDone: sets.every((set) => (set.reps ?? 0) >= target.reps),
    }))
    const weightKg = linearWeight(target, previous, stepKg)
    // Nisja 0 do të thotë "pa peshë nisjeje" (programi nga skedari, V236c): pesha pyetet, nuk propozohet 0 kg.
    if (previous.length === 0 && weightKg <= 0) return { weightKg: null, basis: { kind: 'choose', min: target.reps, max: target.reps } }
    return { weightKg, basis: { kind: 'linear' } }
  }
  // As 1RM-ja nuk e merr setin e dështuar që app-i e uli (V267a), që pesha të mos ngrihet prej tij.
  const corrected = target.kind === 'reps' ? correctedSet(input.history, setsOf(input.history, input.exerciseId).filter((set) => !set.isWarmup), target.min) : undefined
  const strength = corrected ? { ...input, history: input.history.filter((set) => set !== corrected) } : input
  const oneRmKg = currentOneRm(strength.history, input.exerciseId, input.now, input.override)
  // Rregulli i progresit (V9) ka përparësi; pastaj faza e kaluar (V168); pa javë krahasimi, §7.
  if (input.phase && target.kind === 'reps') {
    const sets = withoutCorrected(input.history, input.phase.sets, target.min)
    const phased = phaseWeight({ ...input.phase, sets, min: target.min, max: target.max, stepKg, oneRmKg, recentOneRmKg: recentOneRm(strength), rir: target.rir?.min })
    // Xhiroja e kaluar është javë më parë: një peshë më e rëndë që u mbajt pas saj (Java 0 e kësaj xhiroje) fiton (V196).
    const provenKg = input.phase.lastRun ? provenWeight(input, target.min, target.rir?.min ?? 0) : null
    if (phased && provenKg !== null && provenKg > phased.weightKg!) return { weightKg: provenKg, basis: { kind: 'held', weightKg: provenKg, min: target.min } }
    if (phased) return phased
  }
  if (target.kind === 'percent_1rm') {
    if (!oneRmKg) return { weightKg: null, basis: { kind: 'needs_one_rm' } }
    const exactKg = (oneRmKg * target.percent) / 100
    return { weightKg: roundDown(exactKg, stepKg), basis: { kind: 'percent_1rm', oneRmKg, percent: target.percent, exactKg, stepKg } }
  }
  if (!oneRmKg) {
    const lastKg = lastWeight(input.history, input.exerciseId)
    return lastKg === null
      ? { weightKg: null, basis: { kind: 'choose', min: target.min, max: target.max } }
      : { weightKg: lastKg, basis: { kind: 'last_weight', weightKg: lastKg } }
  }
  const reps = target.max ?? target.min
  const rir = target.rir?.min ?? 0
  const exactKg = exactWeight(oneRmKg, reps, rir)
  // Kurrë 0 kg (kabllo 5 kg te 9–11): hapi i pajisjes, ose pesha e fundit kur ishte edhe më e vogël.
  const weightKg = roundToRange(oneRmKg, { min: target.min, top: reps, rir }, stepKg) || Math.min(stepKg, lastWeight(input.history, input.exerciseId) ?? stepKg)
  // Pas Javës 0 (12 me RIR 2 te 12–15) llogaria për 15 përsëritje e ulte peshën që sapo u bë brenda intervalit (V196).
  const provenKg = provenWeight(input, target.min, rir)
  if (provenKg !== null && provenKg > weightKg) return { weightKg: provenKg, basis: { kind: 'held', weightKg: provenKg, min: target.min } }
  return { weightKg, basis: { kind: 'one_rm', oneRmKg, reps, rir, exactKg, stepKg } }
}
