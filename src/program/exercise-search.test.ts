import { buildCatalog, type CatalogItem, filterCatalog, groupsOf, LIBRARY_AREAS, type LibraryArea } from './exercise-catalog'
import { loadLibrary } from './library'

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
