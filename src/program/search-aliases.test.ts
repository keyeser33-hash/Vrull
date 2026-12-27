import { buildCatalog, filterCatalog } from './exercise-catalog'
import { loadLibrary } from './library'

// V254: emrat që njerëzit shkruajnë në palestër gjejnë ushtrimin e bibliotekës, mes pesë të parëve.

const CASES: [query: string, expected: string][] = [
  ['pec deck', 'Butterfly'],
  ['pecdeck', 'Butterfly'],
  ['Bulgarian split squat', 'Split Squat with Dumbbells'],
  ['bulgarian', 'Split Squat with Dumbbells'],
  ['overhead press', 'Barbell Shoulder Press'],
  ['ohp', 'Barbell Shoulder Press'],
  ['military press', 'Standing Military Press'],
  ['chinup', 'Chin-Up'],
  ['chin ups', 'Chin-Up'],
  ['pullup', 'Pullups'],
  ['pull up', 'Pullups'],
  ['pushup', 'Pushups'],
  ['push ups', 'Pushups'],
  ['situp', 'Sit-Up'],
  ['tbar row', 'T-Bar Row with Handle'],
  ['t bar', 'Lying T-Bar Row'],
  ['ab wheel', 'Ab Roller'],
  ['nordic', 'Natural Glute Ham Raise'],
  ['nordic curl', 'Glute Ham Raise'],
  ['hamstring curl', 'Seated Leg Curl'],
  ['rdl', 'Romanian Deadlift'],
  ['skullcrusher', 'EZ-Bar Skullcrusher'],
  ['skull crusher', 'EZ-Bar Skullcrusher'],
  ['facepull', 'Face Pull'],
  ['latpulldown', 'Wide-Grip Lat Pulldown'],
  ['goodmorning', 'Good Morning'],
  ['farmers carry', "Farmer's Walk"],
  ['shrugs', 'Barbell Shrug'],
  ['back squat', 'Barbell Squat'],
  ['chest fly', 'Butterfly'],
  ['hip abduction', 'Thigh Abductor'],
  ['db bench press', 'Dumbbell Bench Press'],
  // Shqip.
  ['pompa', 'Pushups'],
  ['fleksione', 'Pushups'],
  ['tërheqje', 'Pullups'],
  ['mbledhje barku', 'Crunches'],
  ['ulje ngritje', 'Barbell Squat'],
  ['ngritje vdekjeprurëse', 'Romanian Deadlift'],
  ['dërrasa', 'Plank'],
  ['shtytje nga banka', 'Dumbbell Bench Press'],
  ['shtytje me këmbë', 'Leg Press'],
]

describe('kërkimi me emrat e palestrës (V254)', () => {
  let search: (query: string) => string[]
  beforeAll(async () => {
    const items = buildCatalog(await loadLibrary(), [], new Set())
    search = (query) => filterCatalog(items, { query }).map((item) => item.name)
  })

  it.each(CASES)('"%s" gjen %s', (query, expected) => {
    expect(search(query).slice(0, 5)).toContain(expected)
  })

  it('emrat që njerëzit shkruajnë më shpesh dalin në krye', () => {
    expect(search('pec deck')[0]).toBe('Butterfly')
    expect(search('chinup')[0]).toBe('Chin-Up')
    expect(search('overhead press').slice(0, 2)).toEqual(['Barbell Shoulder Press', 'Standing Military Press'])
    expect(search('ab wheel')[0]).toBe('Ab Roller')
  })

  it('fjalët e ngjitura nisin vetëm te fillimi i një fjale', () => {
    expect(search('tbar')).not.toContain('Wrist Rotations with Straight Bar')
  })
})
