// Cilat ushtrime ngarkojnë më shumë një kyç (V181, SPEC §0.3z), pa UI dhe pa bazë. "Përshtate për sot" i
// shmang kur përdoruesi thotë se një vend i dhemb. Rregulla sipas emrit anglisht të ushtrimit dhe grupit
// kryesor, për gjashtë vende: supi, bërryli, kyçi i dorës, mesi, ijët dhe gjuri. Janë vetëm ushtrimet me
// ngarkesë të lartë, jo çdo ushtrim ku kyçi lëviz: një dhimbje e lehtë te gjuri nuk heq shtrirjen e pulpës.
// Nuk është këshillë mjekësore; fleta e thotë.

export const JOINTS = ['shoulder', 'elbow', 'wrist', 'back', 'hip', 'knee'] as const
export type Joint = (typeof JOINTS)[number]

export interface LoadedExercise {
  name: string
  /** Grupet e free-exercise-db, i pari vendos (`primaryGroups`). */
  groups: string[]
}

/** Emri pa viza dhe shenja, me shkronja të vogla: "Reverse-Grip Incline" dhe "Reverse Grip Incline" janë njësoj. */
const plain = (name: string) =>
  ` ${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `

const SHOULDER =
  / (overhead|shoulder|military|arnold|push) press| press .*(overhead|behind the neck)| (bench|incline|decline|chest|flat|reverse grip) .*press| (seated|standing) dumbbell press| (push ?ups?|pushups|pull ?ups?|pullups?|chin ups?|dips?|upright rows?|behind (the )?neck|front (raise|squat)|pullover|jerk|snatch|clean|handstand|fl(y|ye|yes|ies)|crossover|cross over|hanging|side (plank|bridge)|lateral raise|side laterals?|front .*raise|wide grip .*(pulldown|pull)|overhead|behind back|incline .*curl|standing dumbbell triceps)/
const FLOOR_PRESS = / floor press/
/** Ushtrimet e lehta të supit që mbeten edhe kur supi dhemb: fluturimi i pasmë, tërheqja te fytyra, rrotullimi. */
const EASY_SHOULDER = / (rear delt|reverse fl|face pull|pull apart|external rotation|back flyes)/

const ELBOW = / (triceps?|skull|curls?|close grip|dips?|chin ups?|pressdown|pushdown|kickback|close triceps)/
/** Kapja neutrale e ngarkon bërrylin më pak. */
const EASY_ELBOW = / (hammer curls?|rope attachment|leg curls?|wrist curls?)/

const WRIST = / (push ?ups?|pushups|barbell curl|preacher curl|reverse grip|underhand|front (barbell )?squat|upright row|wrist|clean|snatch|dips?|lying triceps|reverse curl|handstand|glute kickback)/
/** Kablloja e lejon dorën të rrotullohet vetë. */
const EASY_WRIST = / cable lying triceps/

const BACK =
  / (deadlift|good morning|bent over|t bar|squat|military|hyperextensions?|swings?|clean|snatch|side bend|woodchopper|wood chop|russian twist|twists?|sit ups?|crunch(es)?|air bike|heel touchers|leg raise|hip raise|jackknife|pull in|windmill|barbell row|walking lunge|hip thrust|superman)/
/** Me mbështetje ose me peshë të vogël: shpina nuk mban ngarkesën. */
const EASY_BACK = / (dead bug|to a bench|goblet|bodyweight squat|dumbbell squat|split squat|barbell hip thrust|on bench)/

const HIP = / (squats?|lunges?|leg press|deadlift|step ups?|split|leg raise|good morning|swings?|abductor|adductor|adductions?|hip (raise|flexion|thrust)|knee raise|pull in|sit ups?|reverse crunch|clean|snatch|jump|monster walk)/

const KNEE = / (squats?|lunges?|leg extensions?|step ups?|jump|pistol|hack|sprint|clean|snatch|jerk|swings)/
/** Lakim i vogël i gjurit ose me mbështetje. */
const EASY_KNEE = / (to a bench|leg press)/

/** Vendet që ushtrimi i ngarkon shumë. */
export function jointLoad({ name, groups }: LoadedExercise): Set<Joint> {
  const text = plain(name)
  const joints = new Set<Joint>()
  if (SHOULDER.test(text) && !FLOOR_PRESS.test(text) && !EASY_SHOULDER.test(text)) joints.add('shoulder')
  if (ELBOW.test(text) && !EASY_ELBOW.test(text) && groups[0] !== 'glutes' && groups[0] !== 'hamstrings') joints.add('elbow')
  if (WRIST.test(text) && !EASY_WRIST.test(text)) joints.add('wrist')
  if (BACK.test(text) && !EASY_BACK.test(text)) joints.add('back')
  if (HIP.test(text) && !/ calf /.test(text)) joints.add('hip')
  if (KNEE.test(text) && !EASY_KNEE.test(text)) joints.add('knee')
  return joints
}

/** Ushtrimi ngarkon të paktën një nga vendet që dhembin. */
export function loadsAny(exercise: LoadedExercise, avoid: readonly Joint[]): boolean {
  if (avoid.length === 0) return false
  const load = jointLoad(exercise)
  return avoid.some((joint) => load.has(joint))
}
