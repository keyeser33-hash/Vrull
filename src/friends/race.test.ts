import { raceStart, raceValue, seenAfter } from './race'

describe('gara e javës (V238)', () => {
  it('vendi në korsi është pjesa e qëllimit, jo përtej fundit', () => {
    expect(raceValue(0, 4)).toBe(0)
    expect(raceValue(3, 4)).toBe(0.75)
    expect(raceValue(6, 4)).toBe(1)
  })

  const seen = { week: '2026-12-21|training', counts: { a: 2, d: 3 } }

  it('nis nga vendi i parë herën e fundit; herën e parë të javës, nga fillimi', () => {
    expect(raceStart(seen, seen.week, 'a', 3)).toBe(2)
    expect(raceStart(seen, seen.week, 'e-re', 3)).toBe(0)
    expect(raceStart(seen, '2026-12-28|training', 'a', 3)).toBe(0)
    expect(raceStart(null, seen.week, 'a', 3)).toBe(0)
  })

  it('kurrë mbrapsht: një numër më i vogël (kopje e vjetër, stërvitje e fshirë) rri te vendi i vet', () => {
    expect(raceStart(seen, seen.week, 'd', 1)).toBe(1)
  })

  it('ruan çfarë u pa; një rresht i prishur lexohet si asgjë', () => {
    expect(seenAfter(seen.week, [{ userId: 'a', count: 3 }])).toEqual({ week: seen.week, counts: { a: 3 } })
    expect(raceStart({ week: seen.week, counts: 'x' }, seen.week, 'a', 3)).toBe(0)
    expect(raceStart('x', seen.week, 'a', 3)).toBe(0)
  })
})
