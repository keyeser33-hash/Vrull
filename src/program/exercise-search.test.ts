import { buildCatalog, type CatalogItem, filterCatalog, groupsOf, LIBRARY_AREAS, type LibraryArea } from './exercise-catalog'
import { loadLibrary } from './library'
import { SHORTCUT_TO_SIZE } from './shortcut-to-size'

// Fjalët e përditshme (V216, rishikimi i Valës 24): zonat me emrat që përdor app-i, me dhe pa shenja, shqip dhe anglisht.

let catalog: CatalogItem[] = []
beforeAll(async () => {
  catalog = buildCatalog(await loadLibrary(), [], new Set())
})

const names = (query: string) => filterCatalog(catalog, { query }).map((item) => item.name)
const inArea = (item: CatalogItem, area: LibraryArea) => groupsOf(item.primary).some((group) => (LIBRARY_AREAS.find((entry) => entry.id === area)!.groups as readonly string[]).includes(group))

const ZONES: [string, LibraryArea][] = [
  ['këmbë', 'legs'], ['kembe', 'legs'], ['këmbët', 'legs'], ['kembet', 'legs'], ['këmba', 'legs'], ['legs', 'legs'],
  ['shpinë', 'back'], ['shpine', 'back'], ['shpina', 'back'], ['back', 'back'],
  ['krahë', 'arms'], ['krahe', 'arms'], ['krahët', 'arms'], ['krahet', 'arms'], ['arms', 'arms'],
  ['gjoks', 'chest'], ['gjoksi', 'chest'], ['chest', 'chest'],
  ['bark', 'abs'], ['barku', 'abs'], ['abs', 'abs'], ['core', 'abs'],
  ['shpatulla', 'shoulders'], ['shpatullat', 'shoulders'], ['shoulders', 'shoulders'],
]

describe('fjalët e përditshme te kërkimi', () => {
  it.each(ZONES)('"%s" gjen ushtrimet e zonës', (query, area) => {
    const found = filterCatalog(catalog, { query })
    const all = catalog.filter((item) => inArea(item, area))
    expect(all.length).toBeGreaterThan(20)
    expect(all.filter((item) => !found.includes(item))).toEqual([])
  })

  it.each(['biceps', 'bicepsi', 'triceps', 'tricepsi', 'pulpa', 'pulpat', 'vithe', 'vithet', 'trapez', 'squat', 'deadlift', 'bench', 'press', 'curl', 'row', 'plank', 'lunge', 'dumbbell', 'barbell', 'rdl'])('"%s" jep rezultate', (query) => {
    expect(names(query).length).toBeGreaterThan(0)
  })

  it('"ohp" nxjerr shtypjet me shtangë mbi kokë në krye', () => {
    expect(names('ohp').slice(0, 2)).toEqual(['Barbell Shoulder Press', 'Standing Military Press'])
  })
})

describe('emri i pari, zona pas', () => {
  // Parakrahët e kanë "arm" te emri i muskulit (Forearms), ndaj ata nuk janë vetëm nga zona.
  const zoneOnly = (name: string, query: string) =>
    query.split(' ').some((word) => !name.toLowerCase().includes(word.replace(/s$/, ''))) && !groupsOf(catalog.find((item) => item.name === name)!.primary).includes('parakrahet')

  it.each(['leg raise', 'leg raises', 'leg lift', 'arm curl', 'arm extension'])('"%s": ushtrimet me fjalët në emër dalin para atyre të zonës', (query) => {
    const found = names(query)
    const words = query.split(' ').map((word) => word.replace(/s$/, ''))
    const lastNamed = found.findLastIndex((name) => words.every((word) => name.toLowerCase().includes(word)))
    const firstZone = found.findIndex((name) => zoneOnly(name, query))
    expect(lastNamed).toBeGreaterThanOrEqual(0)
    if (firstZone >= 0) expect(lastNamed).toBeLessThan(firstZone)
  })

  it.each(['leg raise', 'leg raises'])('"%s": emrat me "Leg Raise" njëra pas tjetrës janë në krye', (query) => {
    expect(names(query)[0]).toMatch(/leg raise/i)
    expect(names(query).indexOf('Hanging Leg Raise')).toBeLessThan(names(query).indexOf('Dumbbell Seated One-Leg Calf Raise'))
  })

  it('zona vjen pas emrit edhe për ushtrimet e programit', () => {
    const active = catalog.map((item) => (item.name === 'Standing Calf Raises' ? { ...item, active: true } : item))
    const found = filterCatalog(active, { query: 'leg raise' }).map((item) => item.name)
    expect(found.indexOf('Hanging Leg Raise')).toBeLessThan(found.indexOf('Standing Calf Raises'))
  })
})

describe('një fjalë, dhe fjalët te muskuli', () => {
  const mine = new Set(SHORTCUT_TO_SIZE.exercises.map((entry) => entry.name))
  const withProgram = () => catalog.map((item) => (mine.has(item.name) ? { ...item, active: true } : item))

  it.each(['krahët', 'krah', 'arms', 'legs', 'shpatullat', 'shoulders'])('"%s": ushtrimet e programit mbeten në krye', (query) => {
    const found = filterCatalog(withProgram(), { query })
    const active = found.filter((item) => item.active)
    expect(active.length).toBeGreaterThan(0)
    expect(found.slice(0, active.length)).toEqual(active)
  })

  it('"arm curl": "arm" brenda "Forearms" nuk është përputhje te muskuli', () => {
    const found = names('arm curl')
    expect(found.indexOf('One Arm Dumbbell Preacher Curl')).toBeLessThan(found.indexOf('Cable Wrist Curl'))
    expect(found.indexOf('One Arm Dumbbell Preacher Curl')).toBeLessThan(found.indexOf('Finger Curls'))
  })
})
