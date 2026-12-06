import { supersetGroups, supersetPlaces } from './supersets'

const slot = (key: string, position: number, supersetGroup: number | null = null) => ({ key, position, supersetGroup })
const keyOf = (entry: { key: string }) => entry.key

describe('grupet e superset-eve dhe qarqeve (V110)', () => {
  it('slotet e njëpasnjëshme me të njëjtin numër janë një grup, me shkronjën sipas radhës', () => {
    const groups = supersetGroups([slot('a', 0), slot('b', 1, 1), slot('c', 2, 1), slot('d', 3), slot('e', 4, 2), slot('f', 5, 2), slot('g', 6, 2)], keyOf)
    expect(groups).toEqual([
      { letter: 'A', kind: 'superset', keys: ['b', 'c'] },
      { letter: 'B', kind: 'circuit', keys: ['e', 'f', 'g'] },
    ])
  })

  it('radha vjen nga pozicioni, jo nga radha e listës', () => {
    expect(supersetGroups([slot('c', 2, 5), slot('a', 0), slot('b', 1, 5)], keyOf)).toEqual([{ letter: 'A', kind: 'superset', keys: ['b', 'c'] }])
  })

  it('një numër pa fqinj me të njëjtin numër nuk është grup', () => {
    expect(supersetGroups([slot('a', 0, 1), slot('b', 1), slot('c', 2, 1)], keyOf)).toEqual([])
    expect(supersetGroups([slot('a', 0, 1), slot('b', 1, 2)], keyOf)).toEqual([])
  })

  it('grupi mban deri në 4 ushtrime; i pesti nis grupin tjetër vetëm kur ka fqinj', () => {
    const five = [0, 1, 2, 3, 4].map((position) => slot(String(position), position, 1))
    expect(supersetGroups(five, keyOf).map((group) => group.keys)).toEqual([['0', '1', '2', '3']])
    const six = [0, 1, 2, 3, 4, 5].map((position) => slot(String(position), position, 1))
    expect(supersetGroups(six, keyOf).map((group) => group.keys)).toEqual([
      ['0', '1', '2', '3'],
      ['4', '5'],
    ])
  })

  it('vendi i çdo sloti në grup', () => {
    const places = supersetPlaces([slot('a', 0, 3), slot('b', 1, 3), slot('c', 2)], keyOf)
    expect(places.get('a')).toMatchObject({ index: 0, group: { letter: 'A' } })
    expect(places.get('b')).toMatchObject({ index: 1 })
    expect(places.has('c')).toBe(false)
  })
})
