import type { Joint } from './joint-load'

// Shtrirja pas stërvitjes (V191, SPEC §0.3ac): 22 shtrirje statike të free-exercise-db (domain publik), pa pajisje dhe pa
// partner, të zgjedhura duke parë fotot një nga një. Lista rri më vete, jashtë bibliotekës (library.json), që një shtrirje të
// mos ofrohet kurrë si zëvendësim i një ushtrimi me peshë. Fotot: tools/exercise-library/photos.mjs, që e lexon këtë skedar;
// fjalia "si bëhet": 'stretch.how.<id>' te i18n/areas/stretch.ts. Logjikë pa UI dhe pa bazë.

/** 30 sekonda për çdo anë, me 5 sekonda për t'u vendosur (ACSM: 10–30 sekonda). */
export const STRETCH_SECONDS = { settle: 5, hold: 30 } as const
const MIN = 4
const MAX = 6

interface StretchShape {
  /** ID-ja te free-exercise-db, edhe emri i fotove. */
  id: string
  /** Emri i burimit, në anglisht si emrat e ushtrimeve. */
  name: string
  /** Grupi (`MUSCLE_GROUPS`); qafa shkon te trapezi. */
  group: string
  sides: 1 | 2
  /** Vendet që i ngarkon: kur njëri dhemb (V181), shtrirja nuk del. */
  joints: readonly Joint[]
  /** Fotoja që tregon mbajtjen; te disa burimi e ka të qartë te e para. */
  hold: 'start' | 'end'
  /** Fotoja tjetër tregon si hyhet te mbajtja (jo thjesht një njeri në këmbë). */
  steps?: true
  /** Vendi në radhë: në këmbë (1–12), në gjunjë dhe ulur (20–23), shtrirë (30–35). */
  order: number
}

// Brenda një grupi e para është ajo e javës së parë; të tjerat dalin me radhë javët pas saj (`turn`).
export const STRETCHES = [
  { id: 'On_Your_Side_Quad_Stretch', name: 'On Your Side Quad Stretch', group: 'kuadricepsi', sides: 2, joints: ['knee', 'hip', 'shoulder'], hold: 'end', order: 30 },
  { id: 'Kneeling_Hip_Flexor', name: 'Kneeling Hip Flexor', group: 'kuadricepsi', sides: 2, joints: ['knee', 'hip'], hold: 'end', order: 20 },
  { id: '90_90_Hamstring', name: '90/90 Hamstring', group: 'kofshet-e-pasme', sides: 2, joints: ['hip'], hold: 'end', steps: true, order: 31 },
  { id: 'Seated_Floor_Hamstring_Stretch', name: 'Seated Floor Hamstring Stretch', group: 'kofshet-e-pasme', sides: 2, joints: ['back', 'hip', 'knee'], hold: 'end', order: 23 },
  { id: 'Runners_Stretch', name: "Runner's Stretch", group: 'kofshet-e-pasme', sides: 2, joints: ['back', 'hip'], hold: 'end', order: 12 },
  { id: 'Ankle_On_The_Knee', name: 'Ankle On The Knee', group: 'vithet', sides: 2, joints: ['hip', 'knee'], hold: 'end', steps: true, order: 32 },
  { id: 'Knee_Across_The_Body', name: 'Knee Across The Body', group: 'vithet', sides: 2, joints: ['back', 'hip'], hold: 'end', steps: true, order: 33 },
  { id: 'One_Knee_To_Chest', name: 'One Knee To Chest', group: 'vithet', sides: 2, joints: ['back', 'hip', 'knee'], hold: 'end', order: 34 },
  { id: 'Calf_Stretch_Hands_Against_Wall', name: 'Calf Stretch Hands Against Wall', group: 'pulpat', sides: 2, joints: ['wrist'], hold: 'start', order: 10 },
  { id: 'Standing_Soleus_And_Achilles_Stretch', name: 'Standing Soleus And Achilles Stretch', group: 'pulpat', sides: 2, joints: ['knee'], hold: 'start', order: 11 },
  { id: 'Elbows_Back', name: 'Elbows Back', group: 'gjoksi', sides: 1, joints: ['shoulder'], hold: 'end', order: 4 },
  { id: 'One_Arm_Against_Wall', name: 'One Arm Against Wall', group: 'shpina', sides: 2, joints: ['shoulder'], hold: 'end', order: 9 },
  { id: 'Upper_Back_Stretch', name: 'Upper Back Stretch', group: 'shpina', sides: 1, joints: ['wrist'], hold: 'end', order: 6 },
  { id: 'Childs_Pose', name: "Child's Pose", group: 'mesi', sides: 1, joints: ['back', 'hip', 'knee', 'shoulder'], hold: 'start', order: 22 },
  { id: 'Hug_Knees_To_Chest', name: 'Hug Knees To Chest', group: 'mesi', sides: 1, joints: ['back', 'hip', 'knee'], hold: 'end', steps: true, order: 35 },
  { id: 'Shoulder_Stretch', name: 'Shoulder Stretch', group: 'shpatullat', sides: 2, joints: ['shoulder'], hold: 'end', order: 2 },
  { id: 'Triceps_Stretch', name: 'Triceps Stretch', group: 'tricepsi', sides: 2, joints: ['shoulder', 'elbow'], hold: 'end', order: 3 },
  { id: 'Standing_Biceps_Stretch', name: 'Standing Biceps Stretch', group: 'bicepsi', sides: 1, joints: ['shoulder', 'elbow', 'wrist'], hold: 'end', steps: true, order: 5 },
  { id: 'Kneeling_Forearm_Stretch', name: 'Kneeling Forearm Stretch', group: 'parakrahet', sides: 1, joints: ['wrist', 'knee'], hold: 'end', steps: true, order: 21 },
  { id: 'Overhead_Stretch', name: 'Overhead Stretch', group: 'barku', sides: 1, joints: ['shoulder', 'wrist'], hold: 'end', order: 7 },
  { id: 'Standing_Lateral_Stretch', name: 'Standing Lateral Stretch', group: 'barku', sides: 2, joints: ['back', 'shoulder'], hold: 'end', steps: true, order: 8 },
  { id: 'Side_Neck_Stretch', name: 'Side Neck Stretch', group: 'trapezi', sides: 2, joints: [], hold: 'end', order: 1 },
] as const satisfies readonly StretchShape[]

export type StretchId = (typeof STRETCHES)[number]['id']
export interface Stretch extends StretchShape {
  id: StretchId
}

const ALL: readonly Stretch[] = STRETCHES

/** Kur grupet e seancës janë pak, lista plotësohet nga ata që punojnë pranë tyre; edhe grupet pa shtrirje të tyren. */
const NEIGHBOURS: Record<string, readonly string[]> = {
  gjoksi: ['shpatullat', 'tricepsi', 'shpina'],
  shpatullat: ['gjoksi', 'trapezi', 'tricepsi', 'shpina'],
  trapezi: ['shpatullat', 'shpina', 'gjoksi'],
  qafa: ['trapezi', 'shpatullat'],
  shpina: ['bicepsi', 'shpatullat', 'mesi'],
  mesi: ['vithet', 'kofshet-e-pasme', 'barku'],
  bicepsi: ['parakrahet', 'shpina', 'gjoksi'],
  tricepsi: ['shpatullat', 'gjoksi', 'shpina'],
  parakrahet: ['bicepsi', 'shpina'],
  barku: ['mesi', 'kuadricepsi', 'shpina'],
  vithet: ['kofshet-e-pasme', 'kuadricepsi', 'mesi'],
  kuadricepsi: ['vithet', 'kofshet-e-pasme', 'pulpat'],
  'kofshet-e-pasme': ['vithet', 'pulpat', 'mesi'],
  aduktoret: ['vithet', 'kofshet-e-pasme', 'kuadricepsi'],
  pulpat: ['kofshet-e-pasme', 'kuadricepsi', 'vithet'],
}

const WHOLE_BODY = ['kuadricepsi', 'kofshet-e-pasme', 'vithet', 'pulpat', 'gjoksi', 'shpina']

export interface PickOptions {
  /** Vendet që dhembin ("Përshtate për sot"). */
  avoid?: readonly Joint[]
  /** Java: brenda një grupi me disa shtrirje, çdo javë del tjetra. */
  turn?: number
}

/**
 * 4–6 lëvizje nga një listë, një për grup, nga grupi me më shumë sete; të renditura sipas `order`. Pa grupe: `wholeBody`.
 * Nën 4 mbetet vetëm kur dhembin aq vende sa nuk ka më çfarë të dalë. E përdor edhe ngrohja me hapa (V229).
 */
export function pickByGroups<T extends { group: string; joints: readonly Joint[]; order: number }>(
  all: readonly T[],
  wholeBody: readonly string[],
  groups: readonly { groupId: string; sets: number }[],
  { avoid = [], turn = 0 }: PickOptions = {},
): T[] {
  const picked = new Map<string, T>()
  const add = (groupId: string) => {
    const group = groupId === 'qafa' ? 'trapezi' : groupId
    if (picked.has(group)) return
    const fits = all.filter((item) => item.group === group && !item.joints.some((joint) => avoid.includes(joint)))
    if (fits.length) picked.set(group, fits[turn % fits.length])
  }
  const worked = groups.length ? [...groups].sort((a, b) => b.sets - a.sets).map((entry) => entry.groupId) : wholeBody
  for (const groupId of worked) if (picked.size < MAX) add(groupId)
  // Fqinjët e parë, pastaj fqinjët e tyre: lista vetë rritet ndërsa lexohet.
  const queue = [...worked]
  for (let index = 0; index < queue.length && picked.size < MIN; index++) {
    for (const neighbour of NEIGHBOURS[queue[index]] ?? []) {
      if (queue.includes(neighbour)) continue
      queue.push(neighbour)
      if (picked.size < MIN) add(neighbour)
    }
  }
  return [...picked.values()].sort((a, b) => a.order - b.order)
}

/** 4–6 shtrirje për grupet e seancës, që të mos ngrihesh dhe të mos ulesh pa nevojë; pa grupe: gjithë trupi. */
export const pickStretches = (groups: readonly { groupId: string; sets: number }[], options?: PickOptions): Stretch[] => pickByGroups(ALL, WHOLE_BODY, groups, options)

/** Një shtrirje për gjithë trupin, për ditët pa stërvitje. */
export const wholeBodyStretches = (options?: PickOptions) => pickStretches([], options)

export interface StretchStep {
  stretch: Stretch
  /** null: të dyja anët njëherësh. */
  side: 'left' | 'right' | null
  round: number
}

/** Hapat e numërimit: dy anët njëra pas tjetrës, dhe herët e së njëjtës shtrirje para se të kalohet te tjetra. */
export const stretchSteps = (list: readonly Stretch[], rounds: number): StretchStep[] =>
  list.flatMap((stretch) =>
    Array.from({ length: rounds }, (_, index) => (stretch.sides === 2 ? (['left', 'right'] as const) : [null]).map((side): StretchStep => ({ stretch, side, round: index + 1 }))).flat(),
  )

/** Kohëzgjatja e listës në sekonda, me vendosjen. */
export const planSeconds = (list: readonly Pick<Stretch, 'sides'>[], rounds: number) => list.reduce((total, { sides }) => total + sides * rounds * (STRETCH_SECONDS.settle + STRETCH_SECONDS.hold), 0)

/** Nga sekondat te minutat e ekranit: së paku 1 kur ka diçka. */
export const roundMinutes = (seconds: number) => (seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0)

/** Sa shtrirje u mbajtën të plota: të gjitha anët e së paku një here. */
export function fullStretches(steps: readonly StretchStep[], full: readonly number[]): number {
  const done = new Map<string, number>()
  for (const index of full) {
    const step = steps[index]
    if (step) done.set(`${step.stretch.id}:${step.round}`, (done.get(`${step.stretch.id}:${step.round}`) ?? 0) + 1)
  }
  return new Set(steps.filter((step) => done.get(`${step.stretch.id}:${step.round}`) === step.stretch.sides).map((step) => step.stretch.id)).size
}
