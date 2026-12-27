import type { Joint } from './joint-load'
import { pickByGroups, type PickOptions } from './stretches'

// Ngrohja me hapa (V229, SPEC §0.3ah), pa UI dhe pa bazë: 3 minuta lëvizje e lehtë, pastaj 4–6 lëvizje dinamike pa
// pajisje nga free-exercise-db (domain publik), të zgjedhura duke parë të dyja fotot e secilës. Lista rri jashtë
// bibliotekës, si shtrirjet. Fotot: tools/exercise-library/photos.mjs; fjalia "si bëhet": 'warmflow.how.<id>'.
// Burimi i fjalisë për ngrohjen: Fradkin, Zazryn dhe Smoliga (2010), "Effects of warming-up on physical performance: a
// systematic review with meta-analysis", J Strength Cond Res 24(1):140–148, https://pubmed.ncbi.nlm.nih.gov/19996770/

/** Ngrohja e lehtë dhe çdo lëvizje, në sekonda (pa 5 sekondat e vendosjes). */
export const WARMUP_SECONDS = { easy: 180, move: 30 } as const

interface MoveShape {
  /** ID-ja te free-exercise-db, edhe emri i fotove. */
  id: string
  /** Emri i burimit, në anglisht si emrat e ushtrimeve. */
  name: string
  group: string
  /** Vendet që i ngarkon: kur njëri dhemb (V181), lëvizja nuk del. */
  joints: readonly Joint[]
  /** Vendi në radhë: në këmbë (1–19), me duart në tokë (20–29), shtrirë (30–). */
  order: number
}

export const WARMUP_MOVES = [
  { id: 'Ankle_Circles', name: 'Ankle Circles', group: 'pulpat', joints: [], order: 1 },
  { id: 'Knee_Circles', name: 'Knee Circles', group: 'pulpat', joints: ['knee'], order: 2 },
  { id: 'Standing_Hip_Circles', name: 'Standing Hip Circles', group: 'vithet', joints: ['hip'], order: 3 },
  { id: 'Front_Leg_Raises', name: 'Front Leg Raises', group: 'kofshet-e-pasme', joints: ['hip'], order: 4 },
  { id: 'Side_Leg_Raises', name: 'Side Leg Raises', group: 'aduktoret', joints: ['hip'], order: 5 },
  { id: 'Arm_Circles', name: 'Arm Circles', group: 'shpatullat', joints: ['shoulder'], order: 6 },
  { id: 'Shoulder_Circles', name: 'Shoulder Circles', group: 'trapezi', joints: ['shoulder'], order: 7 },
  { id: 'Elbow_Circles', name: 'Elbow Circles', group: 'tricepsi', joints: ['shoulder', 'elbow'], order: 8 },
  { id: 'Wrist_Circles', name: 'Wrist Circles', group: 'parakrahet', joints: ['wrist'], order: 9 },
  { id: 'Dynamic_Chest_Stretch', name: 'Dynamic Chest Stretch', group: 'gjoksi', joints: ['shoulder'], order: 10 },
  { id: 'Dynamic_Back_Stretch', name: 'Dynamic Back Stretch', group: 'shpina', joints: ['shoulder'], order: 11 },
  { id: 'Bodyweight_Squat', name: 'Bodyweight Squat', group: 'kuadricepsi', joints: ['knee', 'hip', 'back'], order: 12 },
  { id: 'Bodyweight_Walking_Lunge', name: 'Bodyweight Walking Lunge', group: 'kuadricepsi', joints: ['knee', 'hip'], order: 13 },
  { id: 'Inchworm', name: 'Inchworm', group: 'barku', joints: ['wrist', 'shoulder', 'back'], order: 20 },
  { id: 'Cat_Stretch', name: 'Cat Stretch', group: 'mesi', joints: ['back', 'wrist', 'knee'], order: 21 },
  { id: 'Butt_Lift_Bridge', name: 'Butt Lift (Bridge)', group: 'vithet', joints: ['back', 'hip'], order: 30 },
] as const satisfies readonly MoveShape[]

export type WarmupMoveId = (typeof WARMUP_MOVES)[number]['id']
export interface WarmupMove extends MoveShape {
  id: WarmupMoveId
}

const WHOLE_BODY = ['kuadricepsi', 'shpatullat', 'vithet', 'gjoksi', 'mesi', 'kofshet-e-pasme']

/** 4–6 lëvizje për grupet e stërvitjes (sipas seteve të planit); pa grupe, për gjithë trupin. */
export const pickWarmupMoves = (groups: readonly { groupId: string; sets: number }[], options?: PickOptions): WarmupMove[] =>
  pickByGroups<WarmupMove>(WARMUP_MOVES, WHOLE_BODY, groups, options)

/** null: lëvizja e lehtë e fillimit, gjithnjë e para. */
export type WarmupStep = WarmupMove | null

export const warmupStepsOf = (moves: readonly WarmupMove[]): WarmupStep[] => [null, ...moves]

/** Sa mbahet secili hap, në ms (`ClockPlan`). */
export const warmupHolds = (steps: readonly WarmupStep[]) => steps.map((step) => (step ? WARMUP_SECONDS.move : WARMUP_SECONDS.easy) * 1000)

/** "rreth 6 min": lëvizja e lehtë dhe lëvizjet, pa vendosjet. */
export const warmupMinutes = (moves: number) => Math.round((WARMUP_SECONDS.easy + moves * WARMUP_SECONDS.move) / 60)
