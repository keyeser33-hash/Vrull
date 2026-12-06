import bundledPhotos from './exercise-photos.json'
import { normalName } from './exercise-catalog'
import { GROUP_KEYS, type LibraryExercise } from './library'
import type { Place } from './templates'
import type { Equipment, Tracking } from './types'

// Alternativat për "Ndrysho ushtrimin" (V111, SPEC §0.3k), pa UI dhe pa bazë: ushtrimet e bibliotekës me
// të njëjtin muskul kryesor të parë si ushtrimi i tanishëm, pa vetë ushtrimin dhe pa ushtrimet e tjera të
// seancës. Radha: pajisja që ka vendi i stërvitjes (shtëpia: dumbbell, pesha e trupit, llastiku,
// kettlebell; palestra: çdo pajisje), i njëjti lloj regjistrimi, më shumë muskuj kryesorë të përbashkët,
// me foto në app, pastaj emri. Deri në 6.

/** Pajisja që ka shtëpia (V102, `training_profile.place`). */
export const HOME_EQUIPMENT: readonly Equipment[] = ['dumbbell', 'bodyweight', 'band', 'kettlebell']

const LIMIT = 6
const BUNDLED = new Set<string>(bundledPhotos.ids)

/** Lloji i regjistrimit të një ushtrimi të bibliotekës, si e krijon `exerciseFromLibrary`. */
export function libraryTracking(exercise: Pick<LibraryExercise, 'equipment'>): Tracking {
  return exercise.equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps'
}

/** Grupi i free-exercise-db i një çelësi muskuli (Shtojca D): i pari që e ka. */
function groupOfKey(key: string): string | null {
  return Object.entries(GROUP_KEYS).find(([, keys]) => keys.includes(key))?.[0] ?? null
}

/**
 * Grupet kryesore të ushtrimit si te free-exercise-db (i pari vendos): nga biblioteka kur ushtrimi është aty,
 * përndryshe nga çelësat e muskujve kryesorë, me radhën e tyre.
 */
export function primaryGroups(current: { libraryId: string | null; primary: string[] }, library: LibraryExercise[]): string[] {
  const entry = current.libraryId ? library.find((candidate) => candidate.id === current.libraryId) : undefined
  if (entry) return entry.primary
  return [...new Set(current.primary.map(groupOfKey).filter((group): group is string => group !== null))]
}

export interface AlternativesInput {
  /** Biblioteka (edhe ushtrimet e përdoruesit, si te `exerciseChoices`). */
  library: LibraryExercise[]
  /** Ushtrimi i tanishëm i slotit; `primary`: çelësat e muskujve kryesorë (Shtojca D). */
  current: { name: string; libraryId: string | null; tracking: Tracking; primary: string[] }
  /** Ushtrimet e tjera të seancës (dhe ai i programit kur sloti është ndërruar), që nuk dalin. */
  exclude: { name: string; libraryId: string | null }[]
  /** Vendi i stërvitjes; null (pa profil) vlen si palestra. */
  place: Place | null
  /** ID-të e bibliotekës me foto në app; parazgjedhja `exercise-photos.json`. */
  photos?: ReadonlySet<string>
  limit?: number
}

export function alternatives(input: AlternativesInput): LibraryExercise[] {
  const { library, current, place } = input
  const photos = input.photos ?? BUNDLED
  const groups = primaryGroups(current, library)
  const first = groups[0]
  if (!first) return []
  const skip = [{ name: current.name, libraryId: current.libraryId }, ...input.exclude]
  const skipIds = new Set(skip.map((item) => item.libraryId).filter((id): id is string => id !== null))
  const skipNames = new Set(skip.map((item) => normalName(item.name)))
  const candidates = library.filter((item) => item.primary[0] === first && !skipIds.has(item.id) && !skipNames.has(normalName(item.name)))
  const rank = (item: LibraryExercise) => [
    place === 'home' && !HOME_EQUIPMENT.includes(item.equipment) ? 1 : 0,
    libraryTracking(item) === current.tracking ? 0 : 1,
    -item.primary.filter((group) => groups.includes(group)).length,
    photos.has(item.id) ? 0 : 1,
  ]
  const ranked = candidates.map((item) => ({ item, rank: rank(item) }))
  ranked.sort((a, b) => {
    for (let index = 0; index < a.rank.length; index++) {
      if (a.rank[index] !== b.rank[index]) return a.rank[index] - b.rank[index]
    }
    return a.item.name.localeCompare(b.item.name, 'en', { sensitivity: 'base' })
  })
  return ranked.slice(0, input.limit ?? LIMIT).map((entry) => entry.item)
}
