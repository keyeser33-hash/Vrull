import { buildSearchIndex, searchHistory, type SearchSession } from './history-search'

const sessions: SearchSession[] = [
  {
    id: 'a',
    names: ['Ditë e rëndë'],
    exercises: [
      { id: 'bench', name: 'Barbell Bench Press', muscles: ['Gjoksi', 'Chest'] },
      { id: 'curl', name: 'Dumbbell Curl', muscles: ['Bicepsi', 'Biceps'] },
    ],
  },
  { id: 'b', names: ['Këmbë', 'Legs'], exercises: [{ id: 'squat', name: 'Squat (Barbell)', muscles: ['Kuadricepsi', 'Quads'] }] },
]
const index = buildSearchIndex(sessions)
const found = (query: string) => searchHistory(index, query)

describe('kërkimi te historiku (V263b)', () => {
  it('gjen sipas ushtrimit, me ushtrimin që u gjet', () => {
    expect(found('bench')).toEqual([{ id: 'a', exerciseIds: ['bench'] }])
    expect(found('barbell')).toEqual([
      { id: 'a', exerciseIds: ['bench'] },
      { id: 'b', exerciseIds: ['squat'] },
    ])
  })

  it('gjen sipas muskulit në të dy gjuhët dhe sipas emrit, pa shenja', () => {
    expect(found('gjoks')).toEqual([{ id: 'a', exerciseIds: [] }])
    expect(found('quads')).toEqual([{ id: 'b', exerciseIds: [] }])
    expect(found('kembe')).toEqual([{ id: 'b', exerciseIds: [] }])
    expect(found('RENDE')).toEqual([{ id: 'a', exerciseIds: [] }])
  })

  it('kërkon çdo fjalë, secilën te cilado fushë', () => {
    expect(found('rende bicepsi bench')).toEqual([{ id: 'a', exerciseIds: ['bench'] }])
    expect(found('bench kembe')).toEqual([])
  })

  it('e para del ushtrimi që përputhet me më shumë fjalë', () => {
    expect(found('dumbbell curl press')[0].exerciseIds).toEqual(['curl', 'bench'])
  })

  it('përputh fillimin e fjalës, jo mesin', () => {
    expect(found('ench')).toEqual([])
    expect(found('ben pre')).toEqual([{ id: 'a', exerciseIds: ['bench'] }])
  })

  it('pa fjalë nuk gjen asgjë', () => {
    expect(found('  ')).toEqual([])
  })

  it('kur një ushtrim i ka në emër të gjitha fjalët, dalin vetëm seancat me të', () => {
    const legs = buildSearchIndex([
      { id: 'legs', names: ['Legs'], exercises: [{ id: 'ext', name: 'Leg Extension', muscles: ['Quads', 'legs'] }] },
      {
        id: 'chest',
        names: ['Chest'],
        exercises: [
          { id: 'triceps', name: 'Dumbbell Overhead Triceps Extension', muscles: ['Triceps'] },
          { id: 'calf', name: 'Calf Raise', muscles: ['Calves', 'legs'] },
        ],
      },
    ])
    expect(searchHistory(legs, 'leg extension')).toEqual([{ id: 'legs', exerciseIds: ['ext'] }])
    // Asnjë emër s'i ka të dyja: fushat përzihen si më parë.
    expect(searchHistory(legs, 'calf chest')).toEqual([{ id: 'chest', exerciseIds: ['calf'] }])
    // Një fjalë e vetme gjen edhe sipas muskulit.
    expect(searchHistory(legs, 'leg').map((hit) => hit.id)).toEqual(['legs', 'chest'])
  })
})
