import { alternatives, libraryTracking, primaryGroups } from './alternatives'
import type { LibraryExercise } from './library'

// Alternativat për "Ndrysho ushtrimin" (V111, SPEC §0.3k): ushtrimet e bibliotekës me të njëjtin muskul
// kryesor të parë, pa ushtrimin e tanishëm dhe pa ato të seancës, me radhën: pajisja e vendit, lloji i
// regjistrimit, muskujt kryesorë të përbashkët, foto, emri.

const entry = (id: string, equipment: LibraryExercise['equipment'], primary: string[], secondary: string[] = []): LibraryExercise => ({
  id,
  name: id.replace(/_/g, ' '),
  equipment,
  primary,
  secondary,
})

const LIBRARY: LibraryExercise[] = [
  entry('Barbell_Bench_Press', 'barbell', ['chest'], ['shoulders', 'triceps']),
  entry('Dumbbell_Bench_Press', 'dumbbell', ['chest'], ['shoulders', 'triceps']),
  entry('Pushups', 'bodyweight', ['chest'], ['shoulders', 'triceps']),
  entry('Machine_Chest_Press', 'machine', ['chest']),
  entry('Cable_Crossover', 'cable', ['chest']),
  entry('Band_Chest_Fly', 'band', ['chest']),
  entry('Close_Grip_Press', 'barbell', ['triceps', 'chest']),
  entry('Kettlebell_Floor_Press', 'kettlebell', ['chest', 'triceps']),
  entry('Smith_Bench_Press', 'machine', ['chest', 'triceps']),
  entry('Barbell_Curl', 'barbell', ['biceps']),
]

const bench = { name: 'Bench Press', libraryId: 'Barbell_Bench_Press', tracking: 'weight_reps' as const, primary: ['pectoralis_major_sternocostal'] }
const ids = (list: LibraryExercise[]) => list.map((item) => item.id)
const NO_PHOTOS = new Set<string>()

describe('alternativat për të njëjtin muskul (V111)', () => {
  it('vetëm ushtrimet me të njëjtin muskul kryesor të parë, pa vetë ushtrimin', () => {
    const found = ids(alternatives({ library: LIBRARY, current: bench, exclude: [], place: 'gym', photos: NO_PHOTOS, limit: 20 }))
    expect(found).not.toContain('Barbell_Bench_Press')
    // Tricepsi i pari: jo; bicepsi: jo.
    expect(found).not.toContain('Close_Grip_Press')
    expect(found).not.toContain('Barbell_Curl')
    expect(found).toHaveLength(7)
  })

  it('pa ushtrimet e tjera të seancës, sipas ID-së së bibliotekës ose emrit', () => {
    const found = ids(
      alternatives({
        library: LIBRARY,
        current: bench,
        exclude: [
          { name: 'Cable Crossover', libraryId: 'Cable_Crossover' },
          { name: 'pushups ', libraryId: null },
        ],
        place: 'gym',
        photos: NO_PHOTOS,
        limit: 20,
      }),
    )
    expect(found).not.toContain('Cable_Crossover')
    expect(found).not.toContain('Pushups')
    expect(found).toContain('Dumbbell_Bench_Press')
  })

  it('në shtëpi dalin të parat dumbbell, pesha e trupit, llastiku dhe kettlebell', () => {
    const found = ids(alternatives({ library: LIBRARY, current: bench, exclude: [], place: 'home', photos: NO_PHOTOS, limit: 20 }))
    expect(found.slice(0, 4).sort()).toEqual(['Band_Chest_Fly', 'Dumbbell_Bench_Press', 'Kettlebell_Floor_Press', 'Pushups'])
    expect(found.slice(4).sort()).toEqual(['Cable_Crossover', 'Machine_Chest_Press', 'Smith_Bench_Press'])
  })

  it('në palestër çdo pajisje vlen njësoj; pa profil si në palestër', () => {
    const gym = ids(alternatives({ library: LIBRARY, current: bench, exclude: [], place: 'gym', photos: NO_PHOTOS, limit: 20 }))
    expect(ids(alternatives({ library: LIBRARY, current: bench, exclude: [], place: null, photos: NO_PHOTOS, limit: 20 }))).toEqual(gym)
    // Pajisja nuk e ndan radhën: me peshë (si Bench Press) para peshës së trupit, pastaj emri.
    expect(gym).toEqual(['Band_Chest_Fly', 'Cable_Crossover', 'Dumbbell_Bench_Press', 'Kettlebell_Floor_Press', 'Machine_Chest_Press', 'Smith_Bench_Press', 'Pushups'])
  })

  it('i njëjti lloj regjistrimi para tjetrit: ushtrimi me peshën e trupit gjen të parin Pushups', () => {
    const dips = { name: 'Chest Dip', libraryId: null, tracking: 'bodyweight_reps' as const, primary: ['pectoralis_major_sternocostal', 'triceps_brachii'] }
    const found = ids(alternatives({ library: LIBRARY, current: dips, exclude: [], place: 'gym', photos: NO_PHOTOS, limit: 20 }))
    expect(found[0]).toBe('Pushups')
    expect(libraryTracking({ equipment: 'bodyweight' })).toBe('bodyweight_reps')
    expect(libraryTracking({ equipment: 'band' })).toBe('weight_reps')
  })

  it('më shumë muskuj kryesorë të përbashkët dalin më herët', () => {
    const press = { name: 'Floor Press', libraryId: null, tracking: 'weight_reps' as const, primary: ['pectoralis_major_sternocostal', 'triceps_brachii'] }
    const found = ids(alternatives({ library: LIBRARY, current: press, exclude: [], place: 'gym', photos: NO_PHOTOS, limit: 20 }))
    // Kettlebell dhe Smith kanë gjoksin dhe tricepsin kryesorë.
    expect(found.slice(0, 2).sort()).toEqual(['Kettlebell_Floor_Press', 'Smith_Bench_Press'])
  })

  it('me foto para pa foto, pastaj sipas emrit', () => {
    const photos = new Set(['Machine_Chest_Press'])
    const found = ids(alternatives({ library: LIBRARY, current: bench, exclude: [], place: 'gym', photos, limit: 20 }))
    // Të njëjtët muskuj (vetëm gjoksi) dhe me peshë: Machine me foto, pastaj Band, Cable, Dumbbell sipas emrit.
    expect(found.slice(0, 4)).toEqual(['Machine_Chest_Press', 'Band_Chest_Fly', 'Cable_Crossover', 'Dumbbell_Bench_Press'])
  })

  it('deri në 6', () => {
    expect(alternatives({ library: LIBRARY, current: bench, exclude: [], place: 'gym', photos: NO_PHOTOS })).toHaveLength(6)
  })

  it('muskuli kryesor nga biblioteka, ose nga çelësat e muskujve kur ushtrimi s\'është në bibliotekë', () => {
    expect(primaryGroups(bench, LIBRARY)).toEqual(['chest'])
    expect(primaryGroups({ libraryId: null, primary: ['latissimus_dorsi', 'rhomboid_major'] }, LIBRARY)).toEqual(['lats', 'middle back'])
    expect(primaryGroups({ libraryId: 'Nuk_Ekziston', primary: ['biceps_brachii', 'brachialis'] }, LIBRARY)).toEqual(['biceps'])
    expect(alternatives({ library: LIBRARY, current: { ...bench, libraryId: null, primary: [] }, exclude: [], place: 'gym', photos: NO_PHOTOS })).toEqual([])
  })
})
