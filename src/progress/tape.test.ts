import { navyBodyFat } from '@/nutrition/calculator'
import { leanMassKg, leanMassAt, tapeEstimate } from './tape'

const man = { sex: 'male' as const, heightCm: 185 }
const woman = { sex: 'female' as const, heightCm: 165 }
const before = (value: number) => ({ date: '2026-12-13', value })

describe('tapeEstimate', () => {
  it('nga beli dhe qafa e kësaj date, me një shifër pas presjes', () => {
    const pct = navyBodyFat({ ...man, neckCm: 40, waistCm: 85 })!
    expect(tapeEstimate(man, { waist_cm: 85, neck_cm: 40 }, {})).toEqual({ pct: Math.round(pct * 10) / 10, older: [] })
  })

  it('qafa e matjes së fundit vlen kur sot s’u mat; data e saj thuhet', () => {
    expect(tapeEstimate(man, { waist_cm: 85 }, { neck_cm: before(40) })?.older).toEqual([{ key: 'neck_cm', date: '2026-12-13' }])
  })

  it('beli duhet të jetë i kësaj date', () => {
    expect(tapeEstimate(man, { waist_cm: null }, { waist_cm: before(85), neck_cm: before(40) })).toBeNull()
  })

  it('gratë duan edhe vithet', () => {
    expect(tapeEstimate(woman, { waist_cm: 72, neck_cm: 32 }, {})).toBeNull()
    expect(tapeEstimate(woman, { waist_cm: 72, neck_cm: 32, hips_cm: 98 }, {})?.pct).toBeCloseTo(27.7, 1)
  })

  it('pa gjatësi, gjini ose qafë nuk ka vlerësim', () => {
    expect(tapeEstimate({ sex: 'male', heightCm: null }, { waist_cm: 85, neck_cm: 40 }, {})).toBeNull()
    expect(tapeEstimate({ sex: null, heightCm: 185 }, { waist_cm: 85, neck_cm: 40 }, {})).toBeNull()
    expect(tapeEstimate(man, { waist_cm: 85 }, {})).toBeNull()
    expect(tapeEstimate(man, { waist_cm: 40, neck_cm: 45 }, {})).toBeNull()
  })
})

describe('pa yndyrë', () => {
  it('pesha pa pjesën e yndyrës', () => {
    expect(leanMassKg(88, 16)).toBeCloseTo(73.92, 2)
  })

  it('me peshën e ditës së yndyrës; null pa peshë deri atëherë ose kur pesha është mbi 14 ditë e vjetër', () => {
    const weights = [{ date: '2026-12-01', weightKg: 88 }]
    expect(leanMassAt(weights, { date: '2026-12-10', value: 16 })).toBeCloseTo(73.92, 2)
    expect(leanMassAt(weights, { date: '2026-11-30', value: 16 })).toBeNull()
    expect(leanMassAt(weights, { date: '2026-12-20', value: 16 })).toBeNull()
  })
})
