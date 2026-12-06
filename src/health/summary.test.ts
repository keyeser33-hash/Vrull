import type { HealthDay } from '@/data/db'
import { latestRestingHeart, restingHeartNote, sleepAverage, sleepProposal, stepsAverage } from './summary'

const TODAY = '2026-12-10'
const day = (date: string, rest: Partial<HealthDay> = {}): HealthDay => ({ date, readAt: `${date}T12:00:00.000Z`, ...rest })
const back = (count: number) => `2026-12-${String(10 - count).padStart(2, '0')}`

describe('stepsAverage', () => {
  it('mesatarja e 7 ditëve para sotme, pa sot', () => {
    const days = [day(back(1), { steps: 6000 }), day(back(2), { steps: 8000 }), day(back(3), { steps: 7000 }), day(TODAY, { steps: 99999 })]
    expect(stepsAverage(days, TODAY)).toBe(7000)
  })

  it('numëron vetëm ditët me vlerë dhe injoron ditët para 7-ës', () => {
    const days = [day(back(1), { steps: 1000 }), day(back(2)), day(back(3), { steps: 2000 }), day(back(4), { steps: 2001 }), day(back(8), { steps: 90000 })]
    expect(stepsAverage(days, TODAY)).toBe(1667)
  })

  it('null nën 3 ditë me vlerë', () => {
    expect(stepsAverage([day(back(1), { steps: 5000 }), day(back(2), { steps: 5000 })], TODAY)).toBeNull()
    expect(stepsAverage([], TODAY)).toBeNull()
  })
})

describe('sleepProposal', () => {
  it('rrumbullakoset në 15 minuta', () => {
    expect(sleepProposal([day(TODAY, { sleepMinutes: 436 })], TODAY)).toBe(435)
    expect(sleepProposal([day(TODAY, { sleepMinutes: 443 })], TODAY)).toBe(450)
  })

  it('kufizohet në 840 dhe jep null pa vlerë ose me 0', () => {
    expect(sleepProposal([day(TODAY, { sleepMinutes: 1000 })], TODAY)).toBe(840)
    expect(sleepProposal([day(TODAY, { sleepMinutes: 5 })], TODAY)).toBeNull()
    expect(sleepProposal([day(TODAY, { steps: 10 })], TODAY)).toBeNull()
    expect(sleepProposal([day(back(1), { sleepMinutes: 400 })], TODAY)).toBeNull()
  })
})

describe('sleepAverage', () => {
  it('mesatarja e 7 netëve deri te sot, null nën 3', () => {
    const days = [day(TODAY, { sleepMinutes: 420 }), day(back(1), { sleepMinutes: 480 }), day(back(6), { sleepMinutes: 360 }), day(back(7), { sleepMinutes: 10 })]
    expect(sleepAverage(days, TODAY)).toBe(420)
    expect(sleepAverage(days.slice(0, 2), TODAY)).toBeNull()
  })
})

describe('restingHeartNote', () => {
  const base = [1, 2, 3, 4, 5].map((count) => day(back(count), { restingHeartRate: 54 }))

  it('bpm dhe ndryshimi ndaj mesatares së 14 ditëve', () => {
    expect(restingHeartNote([...base, day(TODAY, { restingHeartRate: 58 })], TODAY)).toEqual({ bpm: 58, diff: 4 })
    expect(restingHeartNote([...base, day(TODAY, { restingHeartRate: 50 })], TODAY)).toEqual({ bpm: 50, diff: -4 })
  })

  it('null pa sot ose nën 5 ditë baze; ditët para 14-ës nuk numërohen', () => {
    expect(restingHeartNote(base, TODAY)).toBeNull()
    expect(restingHeartNote([...base.slice(0, 4), day(TODAY, { restingHeartRate: 58 })], TODAY)).toBeNull()
    expect(restingHeartNote([...base.slice(0, 4), day('2026-11-20', { restingHeartRate: 54 }), day(TODAY, { restingHeartRate: 58 })], TODAY)).toBeNull()
  })
})

describe('latestRestingHeart', () => {
  it('dita më e re me vlerë', () => {
    expect(latestRestingHeart([day(back(3), { restingHeartRate: 55 }), day(back(1), { restingHeartRate: 57 }), day(TODAY, { steps: 1 })], TODAY)).toEqual({ bpm: 57, date: back(1) })
    expect(latestRestingHeart([], TODAY)).toBeNull()
  })
})
