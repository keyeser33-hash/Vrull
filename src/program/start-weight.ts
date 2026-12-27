import { GROUP_KEYS } from './library'
import { capDumbbell } from './gym'
import { setsOf } from './history-index'
import { e1rm, type HistorySet, roundDown, roundToRange } from './loads'
import type { LoggedSet } from './next-set'
import type { Level } from './templates'
import type { Equipment, Target, Tracking } from './types'

// Pesha e nisjes së një ushtrimi pa histori (V212), pa UI dhe pa bazë. Dy burime: forca te një ushtrim
// tjetër për të njëjtin muskul kryesor, ose pesha e trupit me gjininë dhe nivelin. Të gjitha numrat
// poshtë janë vlerësimet tona, me qëllim të ulëta: nuk vijnë nga ndonjë tabelë e huaj dhe nuk
// pretendojnë saktësi. Seti i parë i tregon sa janë larg, dhe seti i dytë ndreqet prej tij.

export interface StartExercise {
  name: string
  equipment: Equipment
  tracking: Tracking
  primary: readonly string[]
  secondary: readonly string[]
}

export interface StartBody {
  weightKg: number
  /** Pa gjini merret ajo me peshat më të ulëta. */
  sex: 'male' | 'female' | null
  /** Pa nivel: fillestar. */
  level: Level | null
}

export interface StartSource {
  exerciseId: string
  exercise: StartExercise
  /** e1RM-ja më e lartë e 84 ditëve të fundit, dhe koha e setit të fundit të tyre. */
  e1rmKg: number
  at: string
}

export type StartFrom = { kind: 'exercise'; name: string } | { kind: 'body' }

export interface StartWeight {
  weightKg: number
  from: StartFrom
}

/**
 * Ushtrime ku pesha nuk krahasohet me të tjerat (makina me levë, pulpa, shrug, hip thrust, ndihmë, llastik, peshë
 * trupi me peshë shtesë) ose ku një peshë e hamendësuar nuk ka vend (ngritjet olimpike, qafa, rrotullimet).
 */
const NOT_COMPARABLE =
  /leg press|calf|shrug|hip thrust|glute bridge|hip raise|assist|\bbands?\b|\bchains?\b|\bneck\b|clean|snatch|jerk|thruster|overhead.*squat|weighted|pull[- ]?ups?\b|chin[- ]?ups?\b|\bdips?\b|push[- ]?ups?\b|muscle[- ]?up|sled|trap bar|hyperextension|rotation|twist|side bend|turkish|windmill|woodchop|carry|\bboard\b|\bpins?\b|rack pull|rack delivery|jump|swing|halo|figure 8|\bpass\b|landmine|jammer|sissy|pistol|one leg barbell|glute ham|push press|renegade|bent press|spell caster|judo|\blift\b|\bchop\b|pallof|balance|box squat|guillotine|bodyweight/i

/** Një muskul, një bashkim: lëvizje me një nyje, edhe kur biblioteka i shënon muskuj dytësorë. */
const ISOLATION = /\b(curls?|fly|flye|flyes|flys|butterfly|raises?|extensions?|kickback|pushdown|cross-?over|pullover|crunch|laterals?|tate|skull\w*|face pull|rear[- ]delt|scaption)\b|jm press|iron cross|triceps.*press|straight[- ]arm|around the world|car drivers|cuban/i
const COMPOUND = /press|row|squat|deadlift|lunge|pulldown|step[- ]?up|good morning/i

/** Lëvizje me një nyje sipas emrit. */
export const isIsolation = (name: string) => ISOLATION.test(name)

export function isCompound(exercise: Pick<StartExercise, 'name' | 'secondary'>): boolean {
  // "Close-Grip Bench To Skull Crusher" është skull crusher, jo bench.
  if (/close-grip.*(bench|dumbbell press)/i.test(exercise.name) && !/skull/i.test(exercise.name)) return true
  if (/upright.*row/i.test(exercise.name)) return true
  if (ISOLATION.test(exercise.name)) return false
  return COMPOUND.test(exercise.name) || exercise.secondary.length > 0
}

type Factors = Partial<Record<Equipment, number>>

// 1RM-ja e ushtrimit si pjesë e 1RM-së së ushtrimit "bazë" të muskulit (p.sh. gjoksi: Bench Press me shufër).
// Dumbbell dhe kettlebell: pesha e NJË dorës.
const COMPOUND_FACTORS: Factors = { barbell: 1, ez_bar: 0.9, dumbbell: 0.38, cable: 0.7, machine: 0.8, kettlebell: 0.3 }
const ISOLATION_FACTORS: Factors = { barbell: 0.45, ez_bar: 0.4, dumbbell: 0.18, cable: 0.3, machine: 0.5, kettlebell: 0.15 }

interface Muscle {
  /** 1RM-ja e ushtrimit bazë si pjesë e peshës së trupit, te një burrë fillestar. */
  body: number
  lower?: true
  compound?: Factors
  isolation?: Factors
}

const BACK_COMPOUND: Factors = { ...COMPOUND_FACTORS, cable: 0.85 }
const BACK_ISOLATION: Factors = { ...ISOLATION_FACTORS, dumbbell: 0.25, cable: 0.45, machine: 0.6 }

const MUSCLES: Record<string, Muscle> = {
  chest: { body: 0.7, isolation: { ...ISOLATION_FACTORS, cable: 0.22, machine: 0.6 } },
  shoulders: { body: 0.45, isolation: { ...ISOLATION_FACTORS, dumbbell: 0.13, cable: 0.15, kettlebell: 0.13 } },
  // Bazë e tricepsit: bench me kapje të ngushtë.
  triceps: { body: 0.55, isolation: { barbell: 0.45, ez_bar: 0.45, dumbbell: 0.16, cable: 0.45, machine: 0.55, kettlebell: 0.2 } },
  // Bazë e bicepsit: curl me shufër.
  biceps: { body: 0.3, isolation: { barbell: 1, ez_bar: 0.95, dumbbell: 0.4, cable: 0.8, machine: 0.7, kettlebell: 0.35 } },
  forearms: { body: 0.2, isolation: { barbell: 1, ez_bar: 0.9, dumbbell: 0.4, cable: 0.8 } },
  lats: { body: 0.6, compound: BACK_COMPOUND, isolation: BACK_ISOLATION },
  'middle back': { body: 0.6, compound: BACK_COMPOUND, isolation: BACK_ISOLATION },
  'lower back': { body: 0.9, lower: true, isolation: { barbell: 0.45, dumbbell: 0.18, cable: 0.3, machine: 0.5 } },
  quadriceps: { body: 0.85, lower: true, isolation: { machine: 0.45, cable: 0.2 } },
  hamstrings: { body: 0.75, lower: true, isolation: { machine: 0.35, cable: 0.2, dumbbell: 0.12, barbell: 0.4 } },
  glutes: { body: 0.8, lower: true, isolation: { cable: 0.2, machine: 0.4, dumbbell: 0.15 } },
  traps: { body: 0.4 },
  abductors: { body: 0.4, lower: true, compound: { machine: 1, cable: 0.4 }, isolation: { machine: 1, cable: 0.4 } },
  adductors: { body: 0.4, lower: true, compound: { machine: 1, cable: 0.4 }, isolation: { machine: 1, cable: 0.4 } },
  // Barku: vetëm kablloja dhe makina; sit-up me disk dhe rrota nuk kanë një peshë që krahasohet.
  abdominals: { body: 0.3, compound: { cable: 1, machine: 1 }, isolation: { cable: 1, machine: 1 } },
}

/** Ndryshimet sipas emrit, mbi faktorin e pajisjes. */
const VARIANTS: readonly [RegExp, number][] = [
  [/incline.*press/i, 0.85],
  [/front.*squat|zercher|frankenstein/i, 0.75],
  [/good morning/i, 0.5],
  [/upright.*row/i, 0.75],
  [/lunge|split squat|step[- ]?up/i, 0.7],
  [/behind (the )?(neck|back|head)/i, 0.7],
  [/wrist curl|finger curl/i, 0.8],
  [/reverse.*curl/i, 0.7],
  [/concentration|preacher|spider/i, 0.85],
  [/deficit|speed/i, 0.8],
  [/kneeling squat/i, 0.5],
  [/rear delt|reverse fly|reverse machine fly|external|internal/i, 0.8],
  // Tërheqjet për pjesën e pasme të supit mbajnë shumë më tepër se një ngritje anësore.
  [/face pull|rear[- ]delt rows?/i, 2.5],
  // JM press është mes bench-it me kapje të ngushtë dhe skull crusher-it.
  [/jm press/i, 1.25],
]

/**
 * Një peshë e vetme e mbajtur me dy duar (goblet, pullover, triceps mbi kokë): pesha e saj është sa dy "një
 * dorë". "Bent-Over Two-Arm" mban dy dumbbell, dhe "Around the World" po ashtu.
 */
const TWO_HANDS = /goblet|pullover|sumo|pli[eé]|single dumbbell|^(?!.*bent[- ]over).*two[- ]arm dumbbell tricep|seated triceps press|standing dumbbell triceps extension|dumbbell overhead triceps extension|kettlebell overhead triceps/i
const HANDHELD: readonly Equipment[] = ['dumbbell', 'kettlebell']

/** Me kabllo, makinë ose shufër, një krah a një këmbë mban gjysmën. Dumbbell-i është gjithnjë për një dorë. */
const ONE_SIDE = /one[- ]arm|single[- ]arm|one[- ]legged|single[- ]leg/i

/**
 * Grupi i muskulit kryesor. Te app-i ushtrimet mbajnë çelësat e modelit (`pectoralis_major_sternocostal`), te
 * biblioteka emrat e grupeve; fiton grupi me më shumë çelësa të përbashkët (Shtojca D).
 */
export function muscleGroup(primary: readonly string[]): string | null {
  const [first] = primary
  if (!first) return null
  if (first in GROUP_KEYS) return first
  const shared = (group: string) => GROUP_KEYS[group].filter((key) => primary.includes(key)).length
  const [best] = Object.keys(GROUP_KEYS)
    .filter((group) => GROUP_KEYS[group].includes(first))
    .sort((a, b) => shared(b) - shared(a))
  return best ?? null
}

/** Faktori i ushtrimit kundrejt bazës së muskulit, ose null kur pesha e tij nuk krahasohet. */
export function loadFactor(exercise: StartExercise): number | null {
  if (exercise.tracking !== 'weight_reps' || NOT_COMPARABLE.test(exercise.name)) return null
  const muscle = MUSCLES[muscleGroup(exercise.primary) ?? '']
  if (!muscle) return null
  const table = isCompound(exercise) ? (muscle.compound ?? COMPOUND_FACTORS) : (muscle.isolation ?? ISOLATION_FACTORS)
  let factor = table[exercise.equipment]
  if (!factor) return null
  for (const [pattern, value] of VARIANTS) if (pattern.test(exercise.name)) factor *= value
  if (HANDHELD.includes(exercise.equipment)) return TWO_HANDS.test(exercise.name) ? factor * 2 : factor
  return ONE_SIDE.test(exercise.name) ? factor * 0.5 : factor
}

const LEVEL_FACTORS: Record<Level, number> = { beginner: 1, intermediate: 1.35, advanced: 1.65 }

/** Sa nën vlerësimin nis: nga një ushtrim tjetër 15%, nga pesha e trupit 25%. */
const FROM_EXERCISE = 0.85
const FROM_BODY = 0.75

/** Shufra bosh: nën të nuk propozohet asgjë. */
const BAR_KG: Partial<Record<Equipment, number>> = { barbell: 20, ez_bar: 10 }

/** Kufiri i sipërm i një pesheje nisjeje, [e përbërë, e izoluar]. */
const CEILING_KG: Partial<Record<Equipment, [number, number]>> = {
  barbell: [100, 40],
  ez_bar: [40, 40],
  dumbbell: [30, 14],
  cable: [50, 40],
  machine: [80, 60],
  kettlebell: [24, 16],
}

/** Shufra bosh sipas hapit, e rrumbullakosur lart: në funte 45 lb (20,41 kg), jo 20 kg. 0 pa shufër. */
function barWeight(equipment: Equipment, stepKg: number): number {
  return Math.round(Math.ceil((BAR_KG[equipment] ?? 0) / stepKg - 1e-9) * stepKg * 100) / 100
}

const FREE: readonly Equipment[] = ['barbell', 'ez_bar', 'dumbbell', 'kettlebell']

/** Sa herë vlerësimi nga trupi (pa uljen e sigurisë) mund të japë një ushtrim tjetër. */
const BODY_CAP = 1.3
/** Pjesëtuesi më i vogël i një burimi që e mban peshën vetë, kur objektivi është me peshë të lirë. */
const SUPPORTED_MIN = 1.15

/**
 * Faktori me të cilin pjesëtohet forca e burimit. Makina, Smith-i dhe kablloja e përbërë e mbajnë drejtimin vetë:
 * prej tyre vlerësimi për një peshë të lirë nuk rritet kurrë.
 */
function sourceFactor(source: StartExercise, target: StartExercise): number {
  const factor = loadFactor(source)!
  const supported = source.equipment === 'machine' || (source.equipment === 'cable' && isCompound(source)) || /smith|leverage/i.test(source.name)
  return supported && FREE.includes(target.equipment) && !/smith|leverage/i.test(target.name) ? Math.max(factor, SUPPORTED_MIN) : factor
}

const MOVEMENTS = [/squat/i, /good morning/i, /deadlift/i, /lunge|step[- ]?up/i, /pulldown/i, /face pull|rear[- ]delt rows?/i, /row/i, /skull|jm press/i, /press/i, /curl/i, /raise|lateral|scaption/i, /fly|flye|crossover|butterfly/i, /extension|pushdown|kickback/i, /pullover/i, /crunch/i]

const movementOf = (name: string) => MOVEMENTS.findIndex((pattern) => pattern.test(name))

/** Kur kërkohet forca, "lats" dhe "middle back" janë një muskul (V251c); te biblioteka dhe te trupi mbeten dy. */
const strengthGroup = (primary: StartExercise['primary']) => {
  const group = muscleGroup(primary)
  return group === 'middle back' ? 'lats' : group
}

/** E njëjta lëvizje me të njëjtën pajisje, e njëanshme ose jo: vetëm atëherë forca kalon pa tavanin e trupit. */
function sameMovement(a: StartExercise, b: StartExercise): boolean {
  const found = movementOf(a.name)
  return a.equipment === b.equipment && found >= 0 && found === movementOf(b.name) && ONE_SIDE.test(a.name) === ONE_SIDE.test(b.name)
}
const closeness = (a: Equipment, b: Equipment) => (a === b ? 0 : FREE.includes(a) && FREE.includes(b) ? 1 : 2)

/**
 * Forca që i duhet ushtrimit: ushtrimi tjetër me të njëjtin muskul kryesor, i së njëjtës lëvizje (rresht te rresht,
 * tërheqje te tërheqje), pastaj më i afërti sipas pajisjes, pastaj më i riu. Një lëvizje me një nyje nuk vlerëson një të përbërë: nga flye te bench numri del shumë i lartë.
 */
function sourceFor(exercise: StartExercise, sources: readonly StartSource[]): StartSource | null {
  const usable = sources.filter(
    (source) =>
      source.exercise.name !== exercise.name &&
      strengthGroup(source.exercise.primary) === strengthGroup(exercise.primary) &&
      loadFactor(source.exercise) !== null &&
      (isCompound(source.exercise) || !isCompound(exercise)),
  )
  const movement = movementOf(exercise.name)
  const other = (source: StartSource) => Number(movement < 0 || movementOf(source.exercise.name) !== movement)
  return (
    [...usable].sort((a, b) => other(a) - other(b) || closeness(a.exercise.equipment, exercise.equipment) - closeness(b.exercise.equipment, exercise.equipment) || b.at.localeCompare(a.at))[0] ?? null
  )
}

export function startWeight(input: {
  exercise: StartExercise
  /** Intervali i slotit: kufiri i sipërm (null pa të) dhe RIR-i i synuar. */
  target: { min: number; max: number | null; rir: number }
  stepKg: number
  sources: readonly StartSource[]
  body: StartBody | null
}): StartWeight | null {
  const { exercise, target, stepKg, body } = input
  const factor = loadFactor(exercise)
  if (factor === null) return null
  const muscle = MUSCLES[muscleGroup(exercise.primary)!]
  const source = sourceFor(exercise, input.sources)
  // 1RM-ja që pritet nga trupi, pa uljen e sigurisë; null pa peshë trupi.
  const fromBody = (sex: StartBody['sex'], level: Level) =>
    body && body.weightKg > 0 ? body.weightKg * muscle.body * (sex === 'male' ? 1 : muscle.lower ? 0.7 : 0.5) * LEVEL_FACTORS[level] * factor : null
  // Pa gjini a nivel, propozimi nga trupi merr vlerat më të ulëta.
  const expected = fromBody(body?.sex ?? null, body?.level ?? 'beginner')
  // Tavani mbi forcën e matur merr ato më të lartat: një fushë bosh nuk e ul atë që dihet.
  const known = fromBody(body?.sex ?? 'male', body?.level ?? 'advanced')
  let oneRmKg: number
  let from: StartFrom
  if (source) {
    oneRmKg = (source.e1rmKg / sourceFactor(source.exercise, exercise)) * factor * FROM_EXERCISE
    // Tavani i trupit mban edhe çiftet që faktorët nuk i parashikojnë.
    if (known !== null && !sameMovement(source.exercise, exercise)) oneRmKg = Math.min(oneRmKg, known * BODY_CAP)
    from = { kind: 'exercise', name: source.exercise.name }
  } else {
    if (expected === null) return null
    oneRmKg = expected * FROM_BODY
    from = { kind: 'body' }
  }
  const reps = (target.max ?? target.min) + target.rir
  const ceiling = CEILING_KG[exercise.equipment]?.[isCompound(exercise) ? 0 : 1] ?? Infinity
  const weightKg = roundDown(Math.min(oneRmKg / (1 + reps / 30), ceiling), stepKg)
  return weightKg > 0 && weightKg >= barWeight(exercise.equipment, stepKg) ? { weightKg, from } : null
}

const COMPARE_DAYS = 84

/** Ushtrimet e përdoruesit me një e1RM në 84 ditët e fundit, secili me më të lartën. */
export function strengthSources(history: readonly HistorySet[], exercises: Readonly<Record<string, StartExercise>>, now: Date): StartSource[] {
  const since = new Date(now.getTime() - COMPARE_DAYS * 86_400_000).toISOString()
  const found = new Map<string, StartSource>()
  for (const set of history) {
    const exercise = exercises[set.exerciseId]
    const value = set.isWarmup || set.loggedAt < since ? null : e1rm(set.weightKg, set.reps, set.rir)
    if (!exercise || value === null) continue
    const known = found.get(set.exerciseId)
    found.set(set.exerciseId, {
      exerciseId: set.exerciseId,
      exercise,
      e1rmKg: Math.max(value, known?.e1rmKg ?? 0),
      at: known && known.at > set.loggedAt ? known.at : set.loggedAt,
    })
  }
  return [...found.values()]
}

/** Sa përsëritje mbi kufirin e sipërm e bëjnë setin e parë "të lehtë". */
const FAR_ABOVE = 3
/** Epley vlen deri këtu kur ndreqet seti i dytë. */
const MAX_REPS = 20
/** Një hap lart nuk kalon kaq. */
const MAX_UP = 0.3

export interface Adjusted {
  weightKg: number
  /** Si doli seti 1. */
  was: 'light' | 'heavy'
}

/**
 * Seti i dytë i një ushtrimi pa histori (V212): kur seti i parë doli 3 ose më shumë përsëritje mbi kufirin e
 * sipërm, ose nën të poshtmin, pesha që i bën intervalit. Null kur pesha e setit të parë mbetet.
 */
export function adjustedWeight(input: {
  /**
   * Seti i vetëm i këtij ushtrimi në seancë (`soleSet` te `next-set.ts`); undefined para tij dhe pas setit të dytë.
   */
  last: LoggedSet | undefined
  target: Target
  exercise: { equipment: Equipment; tracking: Tracking }
  stepKg: number
  /** Asnjë set i ushtrimit para kësaj seance. */
  fresh: boolean
  /** Dumbbell-i më i rëndë i palestrës (V227d). */
  maxDumbbellKg?: number | null
}): Adjusted | null {
  const { last, target, exercise, stepKg, fresh } = input
  if (!fresh || !last || target.kind !== 'reps' || exercise.tracking !== 'weight_reps') return null
  const weightKg = last.weightKg ?? 0
  const reps = last.reps ?? 0
  if (weightKg <= 0 || reps < 1) return null
  const light = target.max !== null && reps >= target.max + FAR_ABOVE
  if (!light && reps >= target.min) return null
  const oneRmKg = weightKg * (1 + (Math.min(reps, MAX_REPS) + (last.rir ?? 0)) / 30)
  const fits = roundToRange(oneRmKg, { min: target.min, top: target.max ?? target.min, rir: target.rir?.min ?? 0 }, stepKg)
  if (light) {
    const next = capDumbbell(Math.min(fits, roundDown(weightKg * (1 + MAX_UP), stepKg)), exercise.equipment, input.maxDumbbellKg)
    return next > weightKg ? { weightKg: next, was: 'light' } : null
  }
  const bar = BAR_KG[exercise.equipment]
  const next = Math.max(fits, bar !== undefined && weightKg >= bar ? barWeight(exercise.equipment, stepKg) : stepKg)
  return next < weightKg ? { weightKg: next, was: 'heavy' } : null
}

/** Asnjë set pune i ushtrimit para kësaj seance, kudo që erdhi pesha e setit të parë. */
export function firstTime(history: readonly HistorySet[], exerciseId: string, sessionId: string): boolean {
  return !setsOf(history, exerciseId).some((set) => set.sessionId !== sessionId && !set.isWarmup)
}

/** Ushtrimet ku mbahet një dumbbell i vetëm me dy duar: aty "një dumbbell" nuk ka çfarë të sqarojë. */
const ONE_DUMBBELL = new RegExp(`${TWO_HANDS.source}|around the world|swing`, 'i')

/** A shkruhet "një dumbbell" pranë peshës (§6): ushtrimet me dy dumbbell ose me një dorë. */
export function perDumbbell(exercise: { name: string; equipment: Equipment }): boolean {
  return exercise.equipment === 'dumbbell' && !ONE_DUMBBELL.test(exercise.name)
}
