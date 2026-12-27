import bundledPhotos from './exercise-photos.json'
import { alternatives, libraryTracking, primaryGroups } from './alternatives'
import { normalName } from './exercise-catalog'
import { type Joint, loadsAny } from './joint-load'
import type { LibraryExercise } from './library'
import { lightTargetOf } from './light-week'
import { supersetPlaces } from './supersets'
import type { Equipment, PlannedSlot, Target, Technique, Tracking } from './types'
import { workoutMinutes } from './week-plan'

// "Përshtate për sot" (V181, SPEC §0.3z), pa UI dhe pa bazë: stërvitja e sotme sipas kohës, vendit dhe një
// vendi që dhemb. Programi nuk ndryshon. Radha: së pari ushtrimet (vendi që dhemb, pastaj pajisja), në fund
// koha, që të shkurtohet stërvitja që do të bëhet vërtet. E njëjta hyrje jep gjithmonë të njëjtin plan.

/** Si plani; në shtëpi me dumbbell dhe një stol; pa pajisje, vetëm me trupin. */
export type AdaptPlace = 'plan' | 'home' | 'none'

export interface AdaptOptions {
  /** Minutat që ka përdoruesi; null: sa plani. */
  minutes: number | null
  place: AdaptPlace
  avoid: readonly Joint[]
}

export const NO_ADAPT: AdaptOptions = { minutes: null, place: 'plan', avoid: [] }

export interface AdaptExercise {
  name: string
  libraryId: string | null
  equipment: Equipment
  tracking: Tracking
  /** Çelësat e muskujve kryesorë (Shtojca D). */
  primary: string[]
}

export type AdaptSlot = Pick<PlannedSlot, 'slotId' | 'position' | 'exerciseId' | 'sets' | 'restSeconds' | 'target' | 'supersetGroup' | 'lightDay'> & {
  /** Setet e bëra tashmë në seancë. */
  done: number
}

export type AdaptReason = 'joint' | 'place' | 'time'

export interface AdaptedSlot {
  slotId: string
  /** Ushtrimi i planit. */
  exerciseId: string
  /** Ushtrimi që e zëvendëson sot, ose null. */
  swap: LibraryExercise | null
  planSets: number
  /** Setet e sotme; 0 kur ushtrimi hiqet. */
  sets: number
  /** Pse ndryshon sloti (arsyeja e parë), ose null. */
  reason: AdaptReason | null
  /** Intervali i lehtë i ushtrimit të ndërruar (`lightTarget`), ose null kur mbetet ai i planit. */
  light: LightReason | null
  lightDay?: true
}

export interface AdaptResult {
  /** Çdo slot i planit, me radhën e tij. */
  slots: AdaptedSlot[]
  changed: boolean
  /** Minutat e seteve që mbeten, para dhe pas. */
  minutesBefore: number
  minutesAfter: number
}

// --- Vendi ---

/** Ushtrimet me peshën e trupit që duan shufër ose paralele: nuk bëhen në shtëpi. */
const NEEDS_BAR = /hanging|pull-?\s?ups?|pullups?|chin-?\s?ups?|\bdips\b(?!.*bench)/i
const BENCH_DIPS = /bench dips/i

function fits(exercise: { name: string; equipment: Equipment }, place: AdaptPlace): boolean {
  if (place === 'plan') return true
  if (NEEDS_BAR.test(exercise.name) && !BENCH_DIPS.test(exercise.name)) return false
  // Fleta thotë "dumbbell dhe një stol": brezat dhe kettlebell-i, që i ka vetëm dikush, nuk merren si të dhëna.
  return exercise.equipment === 'bodyweight' || (place === 'home' && exercise.equipment === 'dumbbell')
}

// --- Zëvendësimet ---

/**
 * Zëvendësimet e zgjedhura për çdo grup (free-exercise-db), të parat më të mirat: lëvizjet bazë përpara, pastaj
 * izolimet; aty hyjnë edhe ato që mbajnë punën kur një kyç dhemb (floor press, kapja neutrale). Lista e plotë e
 * bibliotekës ka 739 ushtrime dhe një renditje automatike jep variante të rralla.
 */
const PICKS: Partial<Record<string, readonly string[]>> = {
  chest: ['Dumbbell_Bench_Press', 'Incline_Dumbbell_Press', 'Dumbbell_Flyes', 'Pushups', 'Incline_Dumbbell_Flyes', 'Push-Ups_With_Feet_Elevated', 'Push-Up_Wide', 'Incline_Push-Up', 'Dumbbell_Floor_Press'],
  // Supi ka tri pjesë me punë të ndryshme (`shoulderPart`): shtypja, anash, përpara dhe prapa.
  shoulders: ['Dumbbell_Shoulder_Press', 'Side_Lateral_Raise', 'Reverse_Flyes', 'Face_Pull', 'Cable_Rear_Delt_Fly', 'External_Rotation_with_Cable', 'Push-Ups_With_Feet_Elevated', 'Pushups'],
  'shoulders/side': ['Side_Lateral_Raise', 'Reverse_Flyes', 'Cable_Rear_Delt_Fly', 'External_Rotation_with_Cable'],
  'shoulders/front': ['Front_Two-Dumbbell_Raise', 'Reverse_Flyes', 'Cable_Rear_Delt_Fly', 'External_Rotation_with_Cable'],
  'shoulders/rear': ['Reverse_Flyes', 'Face_Pull', 'Cable_Rear_Delt_Fly', 'External_Rotation_with_Cable'],
  traps: ['Dumbbell_Shrug', 'Barbell_Shrug'],
  lats: ['One-Arm_Dumbbell_Row', 'Seated_Cable_Rows', 'Close-Grip_Front_Lat_Pulldown', 'Straight-Arm_Pulldown', 'Dumbbell_Incline_Row', 'Bent_Over_Two-Dumbbell_Row', 'Bent-Arm_Dumbbell_Pullover', 'Straight-Arm_Dumbbell_Pullover'],
  'middle back': ['One-Arm_Dumbbell_Row', 'Seated_Cable_Rows', 'Dumbbell_Incline_Row', 'Bent_Over_Two-Dumbbell_Row', 'Leverage_High_Row'],
  // Zgjatja e mesit pa stol të posaçëm do një njeri që mban këmbët, ndaj nuk është këtu.
  'lower back': ['Stiff-Legged_Dumbbell_Deadlift'],
  biceps: ['Dumbbell_Bicep_Curl', 'Hammer_Curls', 'Incline_Dumbbell_Curl', 'Concentration_Curls', 'Cable_Hammer_Curls_-_Rope_Attachment'],
  triceps: ['Standing_Dumbbell_Triceps_Extension', 'Lying_Dumbbell_Tricep_Extension', 'Tricep_Dumbbell_Kickback', 'Triceps_Pushdown', 'Bench_Dips', 'Push-Ups_-_Close_Triceps_Position', 'Triceps_Pushdown_-_Rope_Attachment'],
  forearms: ['Seated_Dumbbell_Palms-Up_Wrist_Curl', 'Seated_Dumbbell_Palms-Down_Wrist_Curl'],
  quadriceps: ['Leg_Press', 'Dumbbell_Squat', 'Split_Squat_with_Dumbbells', 'Dumbbell_Lunges', 'Dumbbell_Step_Ups', 'Bodyweight_Squat', 'Leg_Extensions', 'Dumbbell_Squat_To_A_Bench'],
  hamstrings: ['Lying_Leg_Curls', 'Seated_Leg_Curl', 'Stiff-Legged_Dumbbell_Deadlift', 'Single_Leg_Glute_Bridge', 'Butt_Lift_Bridge'],
  glutes: ['Barbell_Hip_Thrust', 'Single_Leg_Glute_Bridge', 'Butt_Lift_Bridge', 'Glute_Kickback', 'One-Legged_Cable_Kickback'],
  calves: ['Standing_Calf_Raises', 'Seated_Calf_Raise', 'Standing_Dumbbell_Calf_Raise', 'Dumbbell_Seated_One-Leg_Calf_Raise'],
  abdominals: ['Crunches', 'Reverse_Crunch', 'Oblique_Crunches', 'Air_Bike', 'Alternate_Heel_Touchers', 'Dead_Bug', 'Pallof_Press'],
}

/** Pjesa e supit që punon ushtrimi, sipas emrit; shtypjet dhe çdo tjetër te lista e përgjithshme. */
function shoulderPart(name: string): 'side' | 'front' | 'rear' | null {
  if (/rear|reverse fl|face pull|pull apart|back flye|bent.?over.*(raise|lateral)/i.test(name)) return 'rear'
  if (/front.*raise/i.test(name)) return 'front'
  return /lateral|side.*raise|upright|deltoid raise|scaption/i.test(name) ? 'side' : null
}

function picksFor(exercise: AdaptExercise, group: string): readonly string[] | undefined {
  const part = group === 'shoulders' ? shoulderPart(exercise.name) : null
  return PICKS[part ? `shoulders/${part}` : group]
}

const PHOTOS = new Set<string>(bundledPhotos.ids)

interface Named {
  name: string
  libraryId: string | null
}

/** Zëvendësimi i parë që bëhet në vendin e zgjedhur, nuk ngarkon vendin që dhemb dhe nuk përsërit një ushtrim. */
function replacement(exercise: AdaptExercise, used: readonly Named[], input: { library: LibraryExercise[]; place: AdaptPlace; avoid: readonly Joint[]; homeProfile: boolean; hidden?: ReadonlySet<string> }): LibraryExercise | null {
  const { library, avoid } = input
  // Pa vend të zgjedhur vlen vendi i përdoruesit: kush stërvitet në shtëpi nuk merr një makinë.
  const place = input.place === 'plan' && input.homeProfile ? 'home' : input.place
  const group = primaryGroups(exercise, library)[0]
  if (!group) return null
  const ids = new Set(used.map((item) => item.libraryId).filter((id): id is string => id !== null))
  const names = new Set(used.map((item) => normalName(item.name)))
  const suits = (item: LibraryExercise) => fits(item, place) && !loadsAny({ name: item.name, groups: item.primary }, avoid) && !ids.has(item.id) && !input.hidden?.has(item.id) && !names.has(normalName(item.name))
  const picks = picksFor(exercise, group)
  const picked = (picks ?? []).map((id) => library.find((item) => item.id === id)).find((item): item is LibraryExercise => item !== undefined && suits(item))
  if (picked) return picked
  if (picks) return null
  // Një grup pa listë (p.sh. abductors): vetëm ushtrime me foto në app, sipas renditjes së "Ndrysho ushtrimin".
  const others = alternatives({ library, current: exercise, exclude: [...used], place: place === 'plan' ? 'gym' : 'home', limit: library.length })
  return others.find((item) => PHOTOS.has(item.id) && suits(item)) ?? null
}

// --- Intervali i ushtrimit të ndërruar ---

export type LightReason = 'joint' | 'place'

/** Nën këto përsëritje një ushtrim me peshë më të lehtë nuk e jep punën e planit. */
const LIGHT_BELOW = 12

/**
 * Një ushtrim i ndërruar me pajisje më të lehtë, ose me një vend që dhemb, nuk bëhet me 3–5 përsëritje të rënda:
 * merr 10–20 (në shtëpi edhe më shumë, deri sa mundesh) ose 12–15. Recetat me % të 1RM-së nuk vlejnë për një
 * ushtrim tjetër. Me një vend që dhemb vlen gjithmonë, edhe kur intervali i planit është i lehtë: ai mbetet, por pa
 * dështim (`lighten`). Null: receta e planit mbetet.
 */
function lightReason(target: Target, reason: LightReason): LightReason | null {
  if (target.kind === 'timed') return null
  if (reason === 'joint' || target.kind !== 'reps') return reason
  return target.max !== null && target.max < LIGHT_BELOW ? reason : null
}

/**
 * Intervali i sotëm mbi atë të planit; një interval i lehtë i planit mbetet, pa "sa të mundesh" kur diçka dhemb. Në një
 * ditë të javës së lehtë (`lightDay`, V261a) intervali i zëvendësuesit mban rregullin e saj: RIR 3 dhe kurrë dështim.
 */
export function lightTarget(reason: LightReason, plan: Target, lightDay = false): Target {
  const target = ((): Target => {
    if (reason === 'place') return { kind: 'reps', min: 10, max: 20, beyond: true }
    if (plan.kind === 'reps' && plan.max !== null && plan.max >= LIGHT_BELOW) return { ...plan, beyond: false }
    return { kind: 'reps', min: 12, max: 15, beyond: false }
  })()
  return lightDay ? lightTargetOf(target) : target
}

/** Sloti me intervalin e lehtë: pa drop set ose rest-pause, që duan peshën e planit dhe shkojnë në dështim. */
export function lighten<S extends { target: Target; technique: Technique; lightDay?: true }>(slot: S, reason: LightReason): S {
  return { ...slot, target: lightTarget(reason, slot.target, slot.lightDay), technique: { type: 'none' } }
}

// --- Koha ---

interface Unit {
  /** Indekset e sloteve: një ushtrim ose i gjithë superset-i. */
  indexes: number[]
  groups: string[]
}

/** Setet e një ushtrimi shtesë dhe të një ushtrimi të parë të muskulit, kur koha mbaron. */
const EXTRA_SETS = 2
const FIRST_SETS = 3
/** Sa ushtrime mban një muskul para se të shkurtohen setet. */
const PER_GROUP = 2

/**
 * Shkurton setet deri sa minutat hyjnë te koha. Hapat, nga më pak e dhimbshmi: ushtrimi i tretë e tutje i të
 * njëjtit muskul hiqet; setet e ushtrimeve shtesë bien në 2; ushtrimet shtesë hiqen; ushtrimet e para bien në
 * 3 dhe pastaj në 2 sete; në fund hiqen nga fundi, por i pari mbetet. Setet e bëra nuk preken kurrë.
 */
function fitTime(slots: { sets: number; done: number; restSeconds: number; position: number; supersetGroup?: number | null; groups: string[]; key: string }[], minutes: number): number[] {
  const sets = slots.map((slot) => slot.sets)
  const left = () => workoutMinutes(slots.map((slot, index) => ({ ...slot, sets: Math.max(0, sets[index] - slot.done) })))
  const places = supersetPlaces(slots, (slot) => slot.key)
  const units: Unit[] = []
  slots.forEach((slot, index) => {
    if (sets[index] === 0) return
    const place = places.get(slot.key)
    // Një anëtar i hequr (dhimbja, vendi) nuk e mban grupin: ata që mbeten shkurtohen si të tjerët.
    const mates = place ? place.group.keys.map((key) => slots.findIndex((candidate) => candidate.key === key)).filter((mate) => sets[mate] > 0) : [index]
    if (mates[0] !== index) return
    units.push({ indexes: mates, groups: [...new Set(mates.flatMap((mate) => slots[mate].groups.slice(0, 1)))] })
  })
  const alive = (unit: Unit) => unit.indexes.some((index) => sets[index] > 0)
  const open = (unit: Unit) => unit.indexes.some((index) => sets[index] > slots[index].done)
  const count = (group: string, before = units.length) => units.slice(0, before).filter((unit) => alive(unit) && unit.groups.includes(group)).length
  /** Ushtrimi i parë i mbetur i të paktën një muskuli. */
  const first = (unit: Unit) => unit.groups.length === 0 || unit.groups.some((group) => count(group, units.indexOf(unit)) === 0)
  const trim = (unit: Unit, floor: number): boolean => {
    let cut = false
    const most = Math.max(...unit.indexes.map((index) => sets[index]))
    if (most <= floor) return false
    for (const index of unit.indexes) {
      const least = Math.max(floor, slots[index].done)
      if (sets[index] === most && sets[index] > least) {
        sets[index]--
        cut = true
      }
    }
    return cut
  }
  const drop = (unit: Unit) => unit.indexes.forEach((index) => (sets[index] = slots[index].done))
  /** Një kalim nga fundi; true kur u ndryshua diçka. */
  const last = (test: (unit: Unit) => boolean, act: (unit: Unit) => boolean | void): boolean => {
    for (const unit of [...units].reverse()) if (open(unit) && test(unit) && act(unit) !== false) return true
    return false
  }
  const steps: (() => boolean)[] = [
    // Nga muskuli me më shumë ushtrime, i fundit.
    () => {
      const most = Math.max(0, ...units.filter((unit) => alive(unit) && open(unit)).flatMap((unit) => unit.groups.map((group) => count(group))))
      return most > PER_GROUP && last((unit) => !first(unit) && unit.groups.some((group) => count(group) === most), drop)
    },
    () => last((unit) => !first(unit), (unit) => trim(unit, EXTRA_SETS)),
    () => last((unit) => !first(unit), drop),
    () => last((unit) => units.indexOf(unit) > 0, (unit) => trim(unit, FIRST_SETS)),
    () => last((unit) => units.indexOf(unit) > 0, (unit) => trim(unit, EXTRA_SETS)),
    () => last((unit) => units.indexOf(unit) > 0, drop),
    () => last(() => true, (unit) => trim(unit, EXTRA_SETS)),
  ]
  for (const step of steps) while (left() > minutes) if (!step()) break
  return sets
}

// --- E gjitha ---

export interface AdaptInput {
  /** Stërvitja e sotme pa përshtatjen (ndërrimet me dorë dhe seanca më e lehtë janë brenda). */
  slots: AdaptSlot[]
  exercises: Record<string, AdaptExercise | undefined>
  library: LibraryExercise[]
  options: AdaptOptions
  /** Përdoruesi stërvitet në shtëpi (`training_profile.place`). */
  homeProfile?: boolean
  /** Emrat e ushtrimeve që përdoruesi i hoqi sot me dorë ("Jo sot"): nuk kthehen si zëvendësim. */
  refused?: readonly string[]
  /** ID-të e bibliotekës "Mos e propozo" (V243). */
  hidden?: ReadonlySet<string>
}

export function adaptWorkout({ slots, exercises, library, options, homeProfile = false, refused = [], hidden }: AdaptInput): AdaptResult {
  const { place, avoid } = options
  const named = (exercise: AdaptExercise): Named => ({ name: exercise.name, libraryId: exercise.libraryId })
  const loads = (exercise: AdaptExercise) => loadsAny({ name: exercise.name, groups: primaryGroups(exercise, library) }, avoid)
  const reasons = slots.map((slot): LightReason | null => {
    const exercise = exercises[slot.exerciseId]
    if (!exercise || slot.done >= slot.sets) return null
    return loads(exercise) ? 'joint' : fits(exercise, place) ? null : 'place'
  })
  // Ushtrimet e tjera të planit nuk dalin si zëvendësim; ai që del nga plani mund të dalë te një slot tjetër vetëm kur mbetet.
  const used: Named[] = [
    ...refused.map((name) => ({ name, libraryId: null })),
    ...slots.flatMap((slot) => {
      const exercise = exercises[slot.exerciseId]
      return exercise ? [named(exercise)] : []
    }),
  ]
  const adapted: AdaptedSlot[] = slots.map((slot, index) => {
    const base = { slotId: slot.slotId, exerciseId: slot.exerciseId, planSets: slot.sets, swap: null, light: null, ...(slot.lightDay ? { lightDay: true as const } : {}) }
    const reason = reasons[index]
    const exercise = exercises[slot.exerciseId]
    if (!reason || !exercise) return { ...base, sets: slot.sets, reason: null }
    // I nisur: mbyllet me setet e bëra. Me kohë (plank): biblioteka nuk ka zëvendësim me sekonda.
    const swap = slot.done > 0 || slot.target.kind === 'timed' ? null : replacement(exercise, used, { library, place, avoid, homeProfile, hidden })
    if (!swap) return { ...base, sets: slot.done, reason }
    used.push({ name: swap.name, libraryId: swap.id })
    return { ...base, swap, sets: slot.sets, reason, light: lightReason(slot.target, reason) }
  })
  if (options.minutes !== null) {
    const fitted = fitTime(
      adapted.map((slot, index) => ({
        key: slot.slotId,
        sets: slot.sets,
        done: slots[index].done,
        restSeconds: slots[index].restSeconds,
        position: slots[index].position,
        supersetGroup: slots[index].supersetGroup,
        // Muskuli i planit edhe pas ndërrimit: ushtrimi i tretë i shpinës hiqet i pari, edhe kur e zëvendëson një i mesit.
        groups: exercises[slot.exerciseId] ? primaryGroups(exercises[slot.exerciseId]!, library) : [],
      })),
      options.minutes,
    )
    fitted.forEach((sets, index) => {
      const slot = adapted[index]
      if (sets === slot.sets) return
      adapted[index] = { ...slot, sets, reason: slot.reason ?? 'time', ...(sets === 0 ? { swap: null, light: null, reason: 'time' as const } : {}) }
    })
  }
  const minutes = (sets: (index: number) => number) => workoutMinutes(slots.map((slot, index) => ({ ...slot, sets: Math.max(0, sets(index) - slot.done) })))
  return {
    slots: adapted,
    changed: adapted.some((slot) => slot.swap !== null || slot.sets !== slot.planSets),
    minutesBefore: minutes((index) => slots[index].sets),
    minutesAfter: minutes((index) => adapted[index].sets),
  }
}

// --- Zgjedhjet që ofron fleta ---

const TIME_CHOICES = [20, 30, 45, 60]

/** Minutat që ofrohen: vetëm ato nën stërvitjen e sotme. */
export const timeChoices = (minutes: number): number[] => TIME_CHOICES.filter((choice) => choice < minutes)

/** Cilat vende ndryshojnë diçka te stërvitja e sotme; një vend që nuk ndryshon asgjë nuk ofrohet. */
export function needsPlace(slots: readonly AdaptSlot[], exercises: Record<string, AdaptExercise | undefined>): { home: boolean; none: boolean } {
  const differs = (place: AdaptPlace) =>
    slots.some((slot) => {
      const exercise = exercises[slot.exerciseId]
      return slot.done < slot.sets && exercise !== undefined && !fits(exercise, place)
    })
  return { home: differs('home'), none: differs('none') }
}

/** Regjistrimi i ushtrimit të sotëm, për rreshtin e pamjes së parë. */
export const swapTracking = (swap: LibraryExercise): Tracking => libraryTracking(swap)
