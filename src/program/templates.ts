import { type ExerciseDef, SHORTCUT_TO_SIZE } from './shortcut-to-size'
import type { Prescription, Program, ProgressionRule, Slot, SlotOverride, Tracking } from './types'

// Shabllonet e ndërtuesit (V2-E1-10, bordi "Programet"; GLOSSARY "Shablloni i programit"): programe
// të gatshme nga të cilat nis ndërtuesi. Ndërtuesi i kopjon te programet e përdoruesit
// (`data/program-editor.ts`, `createFromTemplate`); kopja nuk lidhet me shabllonin.
//
// Shortcut to Size është vetë programi i §5, me emrat e tij (Java 0, Faza 1…, që `@/i18n/domain` i
// përkthen). Full body dhe Upper/Lower kanë ushtrimet e bibliotekës (free-exercise-db) me ID-në e saj
// dhe emrat e blloqeve e të ditëve si çelësa (`builder.template.block.*`, `builder.template.day.*`),
// që kopja i merr në gjuhën e përdoruesit.

export type TemplateId =
  | 'shortcut_to_size'
  | 'full_body_3'
  | 'upper_lower_4'
  | 'home_basics_3'
  | 'full_body_glutes_3'
  | 'ppl_6'
  | 'upper_lower_glutes_4'
  | 'ppl_periodized_6'
  | 'powerbuilding_5'
  | 'glutes_legs_5'

/** Niveli për të cilin është ndërtuar programi (V101, hapi 4 i V102). */
export type Level = 'beginner' | 'intermediate' | 'advanced'
/** Ku stërvitet: palestër, ose shtëpi me një palë dumbbell dhe një stol ose karrige. */
export type Place = 'gym' | 'home'
/** 'lower': më shumë punë për vithet dhe këmbët (ndërtuar për femrat, i hapur për këdo, V101). */
export type Focus = 'balanced' | 'lower'

export type TemplateSource =
  /** Ushtrimet me muskujt e vet (Shtojca E). */
  | { kind: 'defs'; exercises: ExerciseDef[] }
  /** Ushtrimet e bibliotekës sipas ID-së; `tracking` kur nuk është me peshë (p.sh. Plank me kohë). */
  | { kind: 'library'; tracking: Record<string, Tracking> }

export interface ProgramTemplate {
  id: TemplateId
  /** Blloqet dhe ditët; te shabllonet `localized` emrat janë çelësa të katalogut. */
  program: Program
  source: TemplateSource
  localized: boolean
  /** "Progresi i zgjuar" i gjithë programit që merr kopja. */
  progression: ProgressionRule | null
  author: string | null
  level: Level
  place: Place
  focus: Focus
}

/** Interval përsëritjesh me RIR të synuar ("4 × 6–8 · RIR 2"). */
const rir = (min: number, max: number, target: number): Prescription => ({ type: 'rir', reps: { min, max }, rir: { min: target, max: target } })

/**
 * [ID e bibliotekës, setet, pushimi, receta, receta e blloqeve pas të parit kur ndryshon]. Një recetë e
 * vetme vlen për bllokun e dytë; një listë për blloqet 2, 3… me radhë (V101: vetëm ushtrimet kryesore me
 * shufër ndryshojnë sipas bllokut).
 */
type SlotDef = [libraryId: string, sets: number, restSeconds: number, prescription: Prescription, later?: Prescription | Prescription[]]

const SMART: ProgressionRule = { minRir: 2, incrementKg: 2.5 }

/** Blloku i uljes (V101): gjysma e seteve, lart, dhe RIR 4 me intervalin e bllokut të parë. */
const DELOAD = 'deload'
const deloadOf = (prescription: Prescription): Prescription => (prescription.type === 'rir' ? { ...prescription, rir: { min: 4, max: 4 } } : prescription)

function build(id: TemplateId, blocks: [name: string, weeks: number][], days: [name: string, slots: SlotDef[]][]): Program {
  const slots: Slot[] = []
  const overrides: SlotOverride[] = []
  const blockIds = blocks.map((_, index) => `${id}-b${index + 1}`)
  const deloadId = blocks.findIndex(([name]) => name === DELOAD)
  days.forEach(([, defs], dayIndex) => {
    const dayId = `${id}-d${dayIndex + 1}`
    defs.forEach(([exerciseId, sets, restSeconds, prescription, later], position) => {
      const slotId = `${dayId}-s${position + 1}`
      slots.push({ id: slotId, dayId, position, exerciseId, sets, restSeconds })
      overrides.push({ slotId, blockId: null, week: null, prescription })
      const next = later === undefined ? [] : Array.isArray(later) ? later : [later]
      next.forEach((value, index) => overrides.push({ slotId, blockId: blockIds[index + 1], week: null, prescription: value }))
      if (deloadId >= 0) overrides.push({ slotId, blockId: blockIds[deloadId], week: null, sets: Math.ceil(sets / 2), prescription: deloadOf(prescription) })
    })
  })
  return {
    id,
    blocks: blocks.map(([name, weeks], position) => ({ id: blockIds[position], position, name, weeks })),
    days: days.map(([name], position) => ({ id: `${id}-d${position + 1}`, position, name })),
    slots,
    overrides,
    exercises: {},
  }
}

/** Çelësat e blloqeve dhe të ditëve te shabllonet `localized` (`builder.template.block.*`, `builder.template.day.*`). */
export const TEMPLATE_BLOCKS = ['base', 'strength', 'volume', 'peak', 'deload'] as const
export const TEMPLATE_DAYS = [
  'upperA',
  'lowerA',
  'upperB',
  'lowerB',
  'fullA',
  'fullB',
  'fullC',
  'push',
  'pull',
  'legs',
  'pushA',
  'pullA',
  'legsA',
  'pushB',
  'pullB',
  'legsB',
  'squat',
  'bench',
  'deadlift',
  'press',
  'mass',
  'glutes',
  'quads',
  'hams',
] as const

/** Receta me kohë (Plank). */
const timed = (seconds: number): Prescription => ({ type: 'timed', seconds })

/** Blloqet e çdo niveli (V101): fillestarët 4 + 4 javë, mesatarët 5 + 5, të avancuarit 4 + 4 + 3 + 1. */
const BEGINNER_BLOCKS: [string, number][] = [
  ['base', 4],
  ['strength', 4],
]
const INTERMEDIATE_BLOCKS: [string, number][] = [
  ['base', 5],
  ['strength', 5],
]
const ADVANCED_BLOCKS: [string, number][] = [
  ['volume', 4],
  ['strength', 4],
  ['peak', 3],
  [DELOAD, 1],
]
/** Ushtrimi kryesor me shufër te të avancuarit: Vëllimi 8–10, Forca 5–7, Kulmi 3–5 (RIR 1). */
const MAIN_LIFT: [Prescription, Prescription[]] = [rir(8, 10, 2), [rir(5, 7, 2), rir(3, 5, 1)]]
/** Deadlift-i te të avancuarit: Vëllimi 5–6, Forca 3–5, Kulmi 2–4 (RIR 1). */
const DEADLIFT: [Prescription, Prescription[]] = [rir(5, 6, 2), [rir(3, 5, 2), rir(2, 4, 1)]]

// Full body 3 ditë, për fillestarë: tri ditë me tërë trupin, 8–12 përsëritje me 2–3 në rezervë te
// Bazat; te Forca ushtrimet kryesore zbresin në 6–8 (Bench Press 3 × 6–8 · RIR 2).
const FULL_BODY = build(
  'full_body_3',
  [
    ['base', 4],
    ['strength', 4],
  ],
  [
    [
      'fullA',
      [
        ['Goblet_Squat', 3, 120, rir(10, 12, 3), rir(8, 10, 2)],
        ['Dumbbell_Bench_Press', 3, 120, rir(10, 12, 2), rir(8, 10, 2)],
        ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
        ['Dumbbell_Shoulder_Press', 2, 90, rir(10, 12, 2)],
        ['Plank', 3, 60, { type: 'timed', seconds: 30 }],
      ],
    ],
    [
      'fullB',
      [
        ['Romanian_Deadlift', 3, 120, rir(10, 12, 3), rir(8, 10, 2)],
        ['Wide-Grip_Lat_Pulldown', 3, 90, rir(10, 12, 2)],
        ['Incline_Dumbbell_Press', 3, 90, rir(10, 12, 2)],
        ['Dumbbell_Lunges', 2, 90, rir(10, 12, 2)],
        ['Dumbbell_Bicep_Curl', 2, 60, rir(12, 15, 2)],
      ],
    ],
    [
      'fullC',
      [
        ['Leg_Press', 3, 120, rir(10, 12, 2), rir(8, 10, 2)],
        ['Barbell_Bench_Press_-_Medium_Grip', 3, 120, rir(8, 10, 2), rir(6, 8, 2)],
        ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
        ['Lying_Leg_Curls', 2, 60, rir(12, 15, 2)],
        ['Triceps_Pushdown', 2, 60, rir(12, 15, 2)],
        ['Cable_Crunch', 2, 60, rir(12, 15, 2)],
      ],
    ],
  ],
)

// Upper/Lower 4 ditë (bordi "Dita"): sipër dhe poshtë dy herë në javë. Te Forca ushtrimet kryesore
// zbresin te 4–6 me RIR 1; të tjerat mbeten.
const UPPER_LOWER = build(
  'upper_lower_4',
  [
    ['base', 4],
    ['strength', 4],
  ],
  [
    [
      'upperA',
      [
        ['Barbell_Bench_Press_-_Medium_Grip', 4, 150, rir(6, 8, 2), rir(4, 6, 1)],
        ['Wide-Grip_Lat_Pulldown', 4, 120, rir(8, 10, 2)],
        ['Incline_Dumbbell_Press', 3, 90, rir(8, 10, 2)],
        ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
        ['Side_Lateral_Raise', 3, 60, rir(12, 15, 1)],
        ['Dumbbell_Bicep_Curl', 3, 60, rir(10, 12, 1)],
      ],
    ],
    [
      'lowerA',
      [
        ['Barbell_Squat', 4, 180, rir(6, 8, 2), rir(4, 6, 1)],
        ['Romanian_Deadlift', 3, 150, rir(8, 10, 2)],
        ['Leg_Press', 3, 120, rir(10, 12, 2)],
        ['Lying_Leg_Curls', 3, 90, rir(10, 12, 1)],
        ['Standing_Calf_Raises', 4, 60, rir(12, 15, 1)],
      ],
    ],
    [
      'upperB',
      [
        ['Standing_Military_Press', 4, 150, rir(6, 8, 2), rir(4, 6, 1)],
        ['Bent_Over_Barbell_Row', 4, 150, rir(6, 8, 2), rir(4, 6, 1)],
        ['Dumbbell_Bench_Press', 3, 120, rir(8, 10, 2)],
        ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
        ['Triceps_Pushdown', 3, 60, rir(10, 12, 1)],
        ['Hammer_Curls', 3, 60, rir(10, 12, 1)],
      ],
    ],
    [
      'lowerB',
      [
        ['Barbell_Deadlift', 3, 180, rir(5, 6, 2), rir(3, 5, 1)],
        ['Dumbbell_Lunges', 3, 90, rir(8, 10, 2)],
        ['Leg_Extensions', 3, 60, rir(12, 15, 1)],
        ['Seated_Leg_Curl', 3, 60, rir(10, 12, 1)],
        ['Seated_Calf_Raise', 4, 60, rir(12, 15, 1)],
      ],
    ],
  ],
)

// ——— Vala 1 (V101): programet sipas nivelit, nga lista e miratuar më 06.12.2026 me ndreqjet e
// rishikimit të pavarur (gjoksi, vetëm dumbbell në shtëpi, ushtrimi më i rëndë i pari). ———

// Bazat në shtëpi: 3 ditë, vetëm një palë dumbbell dhe një stol ose karrige. Te Forca ushtrimet me peshë
// zbresin nga 10–12 te 8–10.
const HOME_BASICS = build('home_basics_3', BEGINNER_BLOCKS, [
  [
    'fullA',
    [
      ['Dumbbell_Squat', 3, 90, rir(10, 12, 3), rir(8, 10, 2)],
      ['Pushups', 3, 90, rir(8, 15, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Stiff-Legged_Dumbbell_Deadlift', 3, 90, rir(10, 12, 3), rir(8, 10, 2)],
      ['Dead_Bug', 2, 60, rir(10, 10, 2)],
    ],
  ],
  [
    'fullB',
    [
      ['Split_Squat_with_Dumbbells', 3, 90, rir(8, 10, 2)],
      ['Dumbbell_Floor_Press', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Bent_Over_Two-Dumbbell_Row', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Seated_Dumbbell_Press', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Single_Leg_Glute_Bridge', 3, 60, rir(12, 12, 2)],
      ['Dumbbell_Bicep_Curl', 2, 60, rir(12, 15, 1)],
    ],
  ],
  [
    'fullC',
    [
      ['Dumbbell_Step_Ups', 3, 90, rir(10, 10, 2)],
      ['Push-Ups_With_Feet_Elevated', 3, 90, rir(8, 12, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Stiff-Legged_Dumbbell_Deadlift', 3, 90, rir(10, 12, 2), rir(8, 10, 2)],
      ['Tricep_Dumbbell_Kickback', 2, 60, rir(12, 15, 1)],
      ['Plank', 3, 60, timed(30)],
    ],
  ],
])

// Full body me theks te këmbët dhe vithet: 3 ditë, palestër; vithet ~15 sete në javë, gjoksi 6.
const FULL_BODY_GLUTES = build('full_body_glutes_3', BEGINNER_BLOCKS, [
  [
    'fullA',
    [
      ['Goblet_Squat', 3, 120, rir(10, 12, 3), rir(8, 10, 2)],
      ['Barbell_Hip_Thrust', 3, 120, rir(10, 12, 2), rir(8, 10, 2)],
      ['Wide-Grip_Lat_Pulldown', 3, 90, rir(10, 12, 2)],
      ['Dumbbell_Bench_Press', 3, 90, rir(10, 12, 2)],
      ['Thigh_Abductor', 2, 60, rir(15, 20, 1)],
      ['Plank', 3, 60, timed(30)],
    ],
  ],
  [
    'fullB',
    [
      ['Romanian_Deadlift', 3, 120, rir(10, 12, 3), rir(8, 10, 2)],
      ['Split_Squat_with_Dumbbells', 3, 90, rir(10, 10, 2)],
      ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
      ['Dumbbell_Shoulder_Press', 2, 90, rir(10, 12, 2)],
      ['Glute_Kickback', 2, 60, rir(12, 15, 1)],
    ],
  ],
  [
    'fullC',
    [
      ['Leg_Press', 3, 120, rir(10, 12, 2), rir(8, 10, 2)],
      ['Barbell_Hip_Thrust', 3, 120, rir(8, 10, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
      ['Incline_Dumbbell_Press', 3, 90, rir(10, 12, 2)],
      ['Side_Lateral_Raise', 2, 60, rir(12, 15, 1)],
      ['Lying_Leg_Curls', 2, 60, rir(12, 15, 1)],
      ['Dead_Bug', 2, 60, rir(10, 10, 2)],
    ],
  ],
])

// Push/Pull/Legs: 6 ditë, çdo ditë dy herë në javë. Te Forca ushtrimi i parë me shufër zbret te 4–6 · RIR 1.
const PUSH: SlotDef[] = [
  ['Barbell_Bench_Press_-_Medium_Grip', 4, 150, rir(6, 8, 2), rir(4, 6, 1)],
  ['Seated_Dumbbell_Press', 3, 120, rir(8, 10, 2)],
  ['Incline_Dumbbell_Press', 3, 90, rir(8, 10, 2)],
  ['Side_Lateral_Raise', 3, 60, rir(12, 15, 1)],
  ['Triceps_Pushdown', 3, 60, rir(10, 12, 1)],
  ['Cable_Rope_Overhead_Triceps_Extension', 2, 60, rir(12, 15, 1)],
]
const PULL: SlotDef[] = [
  ['Pullups', 4, 120, rir(6, 10, 2)],
  ['Bent_Over_Barbell_Row', 3, 120, rir(6, 8, 2)],
  ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
  ['Face_Pull', 3, 60, rir(12, 15, 1)],
  ['Barbell_Curl', 3, 60, rir(8, 10, 1)],
  ['Hammer_Curls', 2, 60, rir(10, 12, 1)],
]
const LEGS: SlotDef[] = [
  ['Barbell_Squat', 4, 180, rir(6, 8, 2), rir(4, 6, 1)],
  ['Romanian_Deadlift', 3, 120, rir(8, 10, 2)],
  ['Leg_Press', 3, 120, rir(10, 12, 2)],
  ['Lying_Leg_Curls', 3, 60, rir(10, 12, 1)],
  ['Standing_Calf_Raises', 4, 60, rir(12, 15, 1)],
  ['Hanging_Leg_Raise', 3, 60, rir(10, 15, 2)],
]
const PPL = build('ppl_6', INTERMEDIATE_BLOCKS, [
  ['push', PUSH],
  ['pull', PULL],
  ['legs', LEGS],
  ['push', PUSH],
  ['pull', PULL],
  ['legs', LEGS],
])

// Upper/Lower me theks poshtë: 4 ditë; vithet ~17 sete në javë, gjoksi 8.
const UPPER_LOWER_GLUTES = build('upper_lower_glutes_4', INTERMEDIATE_BLOCKS, [
  [
    'lowerA',
    [
      ['Barbell_Squat', 3, 180, rir(6, 8, 2), rir(4, 6, 1)],
      ['Barbell_Hip_Thrust', 4, 120, rir(8, 10, 2)],
      ['Split_Squat_with_Dumbbells', 3, 90, rir(8, 10, 2)],
      ['Lying_Leg_Curls', 3, 60, rir(10, 12, 1)],
      ['Thigh_Abductor', 3, 60, rir(15, 20, 1)],
    ],
  ],
  [
    'upperA',
    [
      ['Dumbbell_Bench_Press', 4, 120, rir(8, 10, 2)],
      ['Wide-Grip_Lat_Pulldown', 3, 90, rir(8, 10, 2)],
      ['Seated_Dumbbell_Press', 3, 90, rir(8, 10, 2)],
      ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
      ['Side_Lateral_Raise', 3, 60, rir(12, 15, 1)],
    ],
  ],
  [
    'lowerB',
    [
      ['Romanian_Deadlift', 4, 150, rir(8, 10, 2), rir(6, 8, 2)],
      ['Leg_Press', 3, 120, rir(10, 12, 2)],
      ['Dumbbell_Step_Ups', 3, 90, rir(10, 10, 2)],
      ['One-Legged_Cable_Kickback', 3, 60, rir(12, 15, 1)],
      ['Seated_Calf_Raise', 3, 60, rir(12, 15, 1)],
    ],
  ],
  [
    'upperB',
    [
      ['Band_Assisted_Pull-Up', 3, 120, rir(6, 10, 2)],
      ['Incline_Dumbbell_Press', 4, 90, rir(8, 10, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
      ['Face_Pull', 3, 60, rir(12, 15, 1)],
      ['Triceps_Pushdown', 2, 60, rir(12, 15, 1)],
      ['Dumbbell_Bicep_Curl', 2, 60, rir(12, 15, 1)],
    ],
  ],
])

// Push/Pull/Legs me periodizim: 6 ditë, dita A e rëndë (ushtrimi kryesor me shufër ndryshon sipas
// bllokut), dita B me vëllim; 14–20 sete në javë për çdo grup.
const PPL_PERIODIZED = build('ppl_periodized_6', ADVANCED_BLOCKS, [
  [
    'pushA',
    [
      ['Barbell_Bench_Press_-_Medium_Grip', 4, 180, ...MAIN_LIFT],
      ['Standing_Military_Press', 3, 150, rir(6, 8, 2)],
      ['Incline_Dumbbell_Press', 3, 120, rir(8, 10, 2)],
      ['Dips_-_Chest_Version', 3, 90, rir(8, 12, 2)],
      ['Side_Lateral_Raise', 4, 60, rir(12, 15, 1)],
      ['Lying_Triceps_Press', 3, 90, rir(8, 10, 1)],
    ],
  ],
  [
    'pullA',
    [
      ['Barbell_Deadlift', 3, 180, ...DEADLIFT],
      ['Pullups', 4, 120, rir(6, 10, 2)],
      ['Bent_Over_Barbell_Row', 3, 120, rir(6, 8, 2)],
      ['Face_Pull', 3, 60, rir(15, 15, 1)],
      ['Barbell_Curl', 3, 60, rir(8, 10, 1)],
    ],
  ],
  [
    'legsA',
    [
      ['Barbell_Squat', 4, 180, ...MAIN_LIFT],
      ['Romanian_Deadlift', 3, 120, rir(8, 10, 2)],
      ['Leg_Press', 3, 120, rir(10, 12, 2)],
      ['Lying_Leg_Curls', 3, 60, rir(10, 12, 1)],
      ['Standing_Calf_Raises', 4, 60, rir(10, 15, 1)],
    ],
  ],
  [
    'pushB',
    [
      ['Smith_Machine_Incline_Bench_Press', 4, 120, rir(8, 10, 2)],
      ['Seated_Dumbbell_Press', 3, 90, rir(10, 12, 2)],
      ['Cable_Crossover', 3, 60, rir(12, 15, 1)],
      ['Cable_Seated_Lateral_Raise', 3, 60, rir(15, 15, 1)],
      ['Cable_Rope_Overhead_Triceps_Extension', 3, 60, rir(12, 12, 1)],
      ['Triceps_Pushdown', 2, 60, rir(15, 15, 1)],
    ],
  ],
  [
    'pullB',
    [
      ['Wide-Grip_Lat_Pulldown', 4, 90, rir(10, 12, 2)],
      ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
      ['Reverse_Flyes', 3, 60, rir(15, 15, 1)],
      ['Hammer_Curls', 3, 60, rir(10, 12, 1)],
      ['Preacher_Curl', 2, 60, rir(12, 12, 1)],
    ],
  ],
  [
    'legsB',
    [
      ['Front_Squat_Clean_Grip', 3, 150, rir(6, 8, 2)],
      ['Barbell_Hip_Thrust', 3, 120, rir(8, 10, 2)],
      ['Split_Squat_with_Dumbbells', 3, 90, rir(10, 10, 2)],
      ['Leg_Extensions', 3, 60, rir(12, 15, 1)],
      ['Seated_Leg_Curl', 3, 60, rir(12, 12, 1)],
      ['Seated_Calf_Raise', 4, 60, rir(15, 15, 1)],
      ['Hanging_Leg_Raise', 3, 60, rir(12, 12, 2)],
    ],
  ],
])

// Powerbuilding: 5 ditë, Squat, Bench, Deadlift dhe Military Press me sete të rënda (5–7 → 4–6 → 3–5;
// deadlift-i 4–6 → 3–5 → 2–4), pastaj punë për masë.
const POWER_LIFT: [Prescription, Prescription[]] = [rir(5, 7, 2), [rir(4, 6, 2), rir(3, 5, 1)]]
const POWERBUILDING = build('powerbuilding_5', ADVANCED_BLOCKS, [
  [
    'squat',
    [
      ['Barbell_Squat', 5, 180, ...POWER_LIFT],
      ['Romanian_Deadlift', 3, 150, rir(6, 8, 2)],
      ['Leg_Press', 3, 120, rir(10, 10, 2)],
      ['Lying_Leg_Curls', 3, 60, rir(10, 12, 1)],
      ['Hanging_Leg_Raise', 3, 60, rir(10, 15, 2)],
    ],
  ],
  [
    'bench',
    [
      ['Barbell_Bench_Press_-_Medium_Grip', 5, 180, ...POWER_LIFT],
      ['Bent_Over_Barbell_Row', 4, 120, rir(6, 8, 2)],
      ['Seated_Dumbbell_Press', 3, 90, rir(8, 10, 2)],
      ['Wide-Grip_Lat_Pulldown', 3, 90, rir(10, 10, 2)],
      ['Lying_Triceps_Press', 3, 90, rir(8, 10, 1)],
    ],
  ],
  [
    'deadlift',
    [
      ['Barbell_Deadlift', 4, 180, rir(4, 6, 2), [rir(3, 5, 2), rir(2, 4, 1)]],
      ['Front_Squat_Clean_Grip', 3, 150, rir(6, 8, 2)],
      ['Barbell_Hip_Thrust', 3, 120, rir(8, 8, 2)],
      ['Seated_Leg_Curl', 3, 60, rir(12, 12, 1)],
      ['Standing_Calf_Raises', 4, 60, rir(12, 12, 1)],
    ],
  ],
  [
    'press',
    [
      ['Standing_Military_Press', 4, 180, ...POWER_LIFT],
      ['Close-Grip_Barbell_Bench_Press', 3, 120, rir(6, 8, 2)],
      ['Pullups', 4, 120, rir(6, 10, 2)],
      ['Incline_Dumbbell_Press', 3, 90, rir(10, 10, 2)],
      ['Side_Lateral_Raise', 3, 60, rir(15, 15, 1)],
    ],
  ],
  [
    'mass',
    [
      ['Incline_Dumbbell_Press', 3, 90, rir(10, 12, 2)],
      ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
      ['Side_Lateral_Raise', 3, 60, rir(15, 15, 1)],
      ['Face_Pull', 3, 60, rir(15, 15, 1)],
      ['Barbell_Curl', 3, 60, rir(10, 10, 1)],
      ['Triceps_Pushdown', 3, 60, rir(12, 12, 1)],
      ['Cable_Crunch', 3, 60, rir(12, 12, 1)],
    ],
  ],
])

// Këmbët dhe vithet, 5 ditë: 3 ditë poshtë dhe 2 sipër; vithet ~23 sete në javë, gjoksi 8.
const GLUTES_LEGS = build('glutes_legs_5', ADVANCED_BLOCKS, [
  [
    'glutes',
    [
      ['Sumo_Deadlift', 3, 180, ...DEADLIFT],
      ['Barbell_Hip_Thrust', 4, 150, rir(8, 10, 2)],
      ['Split_Squat_with_Dumbbells', 3, 90, rir(8, 10, 2)],
      ['Thigh_Abductor', 3, 60, rir(15, 20, 1)],
      ['Cable_Crunch', 3, 60, rir(12, 12, 1)],
    ],
  ],
  [
    'upperA',
    [
      ['Dumbbell_Bench_Press', 4, 120, rir(8, 10, 2)],
      ['Pullups', 3, 120, rir(6, 10, 2)],
      ['Seated_Dumbbell_Press', 3, 90, rir(8, 10, 2)],
      ['Seated_Cable_Rows', 3, 90, rir(10, 12, 2)],
      ['Side_Lateral_Raise', 3, 60, rir(15, 15, 1)],
      ['Triceps_Pushdown', 2, 60, rir(12, 12, 1)],
    ],
  ],
  [
    'quads',
    [
      ['Barbell_Squat', 4, 180, ...MAIN_LIFT],
      ['Leg_Press', 3, 120, rir(10, 12, 2)],
      ['Barbell_Walking_Lunge', 3, 90, rir(10, 10, 2)],
      ['Leg_Extensions', 3, 60, rir(12, 15, 1)],
      ['Standing_Calf_Raises', 3, 60, rir(12, 15, 1)],
    ],
  ],
  [
    'upperB',
    [
      ['Wide-Grip_Lat_Pulldown', 3, 90, rir(10, 12, 2)],
      ['Incline_Dumbbell_Press', 4, 90, rir(10, 10, 2)],
      ['One-Arm_Dumbbell_Row', 3, 90, rir(10, 12, 2)],
      ['Face_Pull', 3, 60, rir(15, 15, 1)],
      ['Dumbbell_Bicep_Curl', 3, 60, rir(12, 12, 1)],
      ['Hanging_Leg_Raise', 3, 60, rir(10, 15, 2)],
    ],
  ],
  [
    'hams',
    [
      ['Romanian_Deadlift', 4, 150, rir(8, 10, 2)],
      ['Barbell_Glute_Bridge', 3, 90, rir(10, 12, 2)],
      ['Dumbbell_Step_Ups', 3, 90, rir(10, 10, 2)],
      ['Lying_Leg_Curls', 3, 60, rir(10, 12, 1)],
      ['One-Legged_Cable_Kickback', 3, 60, rir(15, 15, 1)],
    ],
  ],
])

/**
 * Lidh slotet e dhëna (njëpasnjëshme në të njëjtën ditë) si superset ose qark (V110): të gjithë marrin të njëjtin
 * numër, të lirë në ditë. Kthen programin e ri; i pari ruan pushimin e tij te të gjithë, që grupi të ketë një pushim.
 */
export function linkSupersets(program: Program, slotIds: string[]): Program {
  const members = slotIds.map((id) => program.slots.find((slot) => slot.id === id))
  if (members.length < 2 || members.some((slot) => !slot)) throw new Error('Një grup ka të paktën dy slote që ekzistojnë.')
  const dayId = members[0]!.dayId
  if (members.some((slot) => slot!.dayId !== dayId)) throw new Error('Slotet e një grupi janë në të njëjtën ditë.')
  const positions = members.map((slot) => slot!.position)
  if (positions.some((position, index) => index > 0 && position !== positions[index - 1] + 1)) throw new Error('Slotet e një grupi janë njëpasnjëshëm.')
  const used = new Set(program.slots.filter((slot) => slot.dayId === dayId).flatMap((slot) => (slot.supersetGroup ? [slot.supersetGroup] : [])))
  let group = 1
  while (used.has(group)) group++
  const rest = members[0]!.restSeconds
  return { ...program, slots: program.slots.map((slot) => (slotIds.includes(slot.id) ? { ...slot, supersetGroup: group, restSeconds: rest } : slot)) }
}

/** Ushtrimet e çiftit biceps–triceps te shabllonet (V110): curl-et dhe ushtrimet e tricepsit me kabllo, shufër ose dumbbell. */
const BICEPS_CURLS = new Set(['Dumbbell_Bicep_Curl', 'Barbell_Curl', 'Hammer_Curls', 'Preacher_Curl'])
const TRICEPS_PUSHES = new Set(['Triceps_Pushdown', 'Cable_Rope_Overhead_Triceps_Extension', 'Lying_Triceps_Press'])

/**
 * Çiftet biceps–triceps njëri pas tjetrit (curl dhe pushdown ose extension) me të njëjtin numër setesh dhe pushim
 * bëhen superset (V110; Zhang et al. 2025, Sports Medicine: superset-et antagoniste mbajnë vëllimin dhe kursejnë
 * kohë). Setet nuk ndryshojnë, ndaj vëllimi në javë mbetet i njëjtë.
 */
export function pairBicepsTriceps(program: Program): Program {
  let result = program
  for (const day of program.days) {
    const slots = program.slots.filter((slot) => slot.dayId === day.id).sort((a, b) => a.position - b.position)
    for (let index = 0; index + 1 < slots.length; index++) {
      const [first, second] = [slots[index], slots[index + 1]]
      const opposite =
        (BICEPS_CURLS.has(first.exerciseId) && TRICEPS_PUSHES.has(second.exerciseId)) || (TRICEPS_PUSHES.has(first.exerciseId) && BICEPS_CURLS.has(second.exerciseId))
      if (!opposite || first.sets !== second.sets || first.restSeconds !== second.restSeconds) continue
      result = linkSupersets(result, [first.id, second.id])
      index++
    }
  }
  return result
}

/** Shablloni me ushtrimet e bibliotekës, emrat si çelësa dhe "Progresin e zgjuar". */
function library(id: TemplateId, program: Program, level: Level, place: Place, focus: Focus, tracking: Record<string, Tracking> = {}): ProgramTemplate {
  // Superset-et vetëm te programet mesatare dhe të avancuara në palestër (V110); fillestarët mbeten pa to.
  if (level !== 'beginner' && place === 'gym') program = pairBicepsTriceps(program)
  return { id, program, source: { kind: 'library', tracking }, localized: true, progression: SMART, author: null, level, place, focus }
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: 'shortcut_to_size',
    program: SHORTCUT_TO_SIZE.program,
    source: { kind: 'defs', exercises: SHORTCUT_TO_SIZE.exercises },
    localized: false,
    progression: null,
    author: 'Jim Stoppani',
    level: 'intermediate',
    place: 'gym',
    focus: 'balanced',
  },
  library('full_body_3', FULL_BODY, 'beginner', 'gym', 'balanced', { Plank: 'timed' }),
  library('upper_lower_4', UPPER_LOWER, 'intermediate', 'gym', 'balanced'),
  library('home_basics_3', HOME_BASICS, 'beginner', 'home', 'balanced', { Plank: 'timed' }),
  library('full_body_glutes_3', FULL_BODY_GLUTES, 'beginner', 'gym', 'lower', { Plank: 'timed' }),
  library('ppl_6', PPL, 'intermediate', 'gym', 'balanced'),
  library('upper_lower_glutes_4', UPPER_LOWER_GLUTES, 'intermediate', 'gym', 'lower'),
  library('ppl_periodized_6', PPL_PERIODIZED, 'advanced', 'gym', 'balanced'),
  library('powerbuilding_5', POWERBUILDING, 'advanced', 'gym', 'balanced'),
  library('glutes_legs_5', GLUTES_LEGS, 'advanced', 'gym', 'lower'),
]

export const isTemplateId = (value: unknown): value is TemplateId => PROGRAM_TEMPLATES.some((template) => template.id === value)

export function templateById(id: TemplateId): ProgramTemplate {
  const template = PROGRAM_TEMPLATES.find((candidate) => candidate.id === id)
  if (!template) throw new Error(`Shablloni ${id} nuk ekziston.`)
  return template
}

/** Çdo ditë stërvit të njëjtët muskuj (full body): e thonë ditët e shabllonit, jo emri i programit (V224a). */
export const trainsSameMuscles = (template: ProgramTemplate) => template.program.days.every((day) => day.name.startsWith('full'))

/** Javët gjithsej dhe ditët në javë, për rreshtin e shabllonit ("8 javë · 4 ditë"). */
export function templateSummary(template: ProgramTemplate): { weeks: number; days: number } {
  return { weeks: template.program.blocks.reduce((sum, block) => sum + block.weeks, 0), days: template.program.days.length }
}
