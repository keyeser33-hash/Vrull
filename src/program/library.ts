import type { Equipment, Tracking } from './types'

// Biblioteka e ushtrimeve (free-exercise-db, domain publik), për zëvendësimet dhe editorin.
// Ngarkohet vetëm kur hapet zgjedhja e ushtrimit, që nisja e app-it të mos e paguajë.
// Skedari ndërtohet me tools/exercise-library/build.mjs.

export interface LibraryExercise {
  id: string
  /** Rreshti te `exercises`, kur zgjedhja është një ushtrim që është tashmë në telefon (V216). */
  exerciseId?: string
  name: string
  equipment: Equipment
  /** Grupet e free-exercise-db (chest, lats...). */
  primary: string[]
  secondary: string[]
}

export async function loadLibrary(): Promise<LibraryExercise[]> {
  const data = await import('./library.json')
  return data.exercises as LibraryExercise[]
}

// Shtojca D.
export const GROUP_KEYS: Record<string, string[]> = {
  chest: ['pectoralis_major_clavicular', 'pectoralis_major_sternocostal', 'pectoralis_minor'],
  shoulders: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'],
  traps: ['trapezius'],
  lats: ['latissimus_dorsi'],
  'middle back': ['rhomboid_major', 'rhomboid_minor', 'teres_major', 'infraspinatus'],
  'lower back': ['erector_spinae'],
  biceps: ['biceps_brachii', 'brachialis'],
  forearms: ['brachioradialis', 'forearm_flexors'],
  triceps: ['triceps_brachii'],
  abdominals: ['rectus_abdominis', 'external_oblique'],
  glutes: ['gluteus_maximus', 'gluteus_medius'],
  abductors: ['gluteus_medius', 'tensor_fasciae_latae'],
  adductors: ['adductor_magnus', 'adductor_longus'],
  quadriceps: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis'],
  hamstrings: ['biceps_femoris', 'semitendinosus', 'semimembranosus'],
  calves: ['gastrocnemius', 'soleus'],
  neck: ['sternocleidomastoid'],
}

/** Mbajtjet statike të bibliotekës (V211): maten me sekonda, jo me përsëritje. */
export const HELD_LIBRARY_IDS: ReadonlySet<string> = new Set([
  'Plank',
  'Side_Bridge',
  'Isometric_Chest_Squeezes',
  'Isometric_Neck_Exercise_-_Front_And_Back',
  'Isometric_Neck_Exercise_-_Sides',
])

/** Si regjistrohet një ushtrim i bibliotekës. */
export function libraryTracking(exercise: Pick<LibraryExercise, 'equipment'> & { id?: string }): Tracking {
  if (exercise.id && HELD_LIBRARY_IDS.has(exercise.id)) return 'timed'
  return exercise.equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps'
}

/** Çelësat e muskujve në model për grupet e free-exercise-db (Shtojca D). */
export function muscleKeys(groups: string[]): string[] {
  return [...new Set(groups.flatMap((group) => GROUP_KEYS[group] ?? []))]
}
