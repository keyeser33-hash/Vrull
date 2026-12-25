import { describe, expect, it } from 'vitest'
import { measureJumps } from './measure-check'

// Kontrolli i një shtypjeje të gabuar te "Shto matjen" (V199).
const before = { weight_kg: { date: '2026-12-22', value: 89.4 }, waist_cm: { date: '2026-10-01', value: 90 }, body_fat_pct: { date: '2026-12-22', value: 15 } }
const keys = (values: Parameters<typeof measureJumps>[0], date = '2026-12-25') => measureJumps(values, before, date).map((jump) => jump.key)

describe('measureJumps', () => {
  it('pesha mbi 5% nga matja e fundit pyet; deri në 5% jo', () => {
    expect(measureJumps({ weight_kg: 48.9 }, before, '2026-12-25')).toEqual([{ key: 'weight_kg', value: 48.9, before: before.weight_kg }])
    expect(keys({ weight_kg: 93.87 })).toEqual([])
    expect(keys({ weight_kg: 93.9 })).toEqual(['weight_kg'])
    expect(keys({ weight_kg: 84.9 })).toEqual(['weight_kg'])
  })

  it('pas më shumë se 14 ditësh pesha pyet vetëm mbi 10%', () => {
    // Saktësisht 14 ditë: ende 5% (95 kg është 6,3% më shumë). Ditën e 15-të nuk pyet më.
    expect(keys({ weight_kg: 95 }, '2027-01-05')).toEqual(['weight_kg'])
    expect(keys({ weight_kg: 95 }, '2027-01-06')).toEqual([])
    expect(keys({ weight_kg: 98.4 }, '2027-01-06')).toEqual(['weight_kg'])
  })

  it('një perimetër mbi 10% pyet, sado e vjetër të jetë matja; % e yndyrës jo', () => {
    expect(keys({ waist_cm: 99 })).toEqual([])
    expect(keys({ waist_cm: 99.1 })).toEqual(['waist_cm'])
    expect(keys({ waist_cm: 80.9 })).toEqual(['waist_cm'])
    expect(keys({ body_fat_pct: 25 })).toEqual([])
  })

  it('pa matje të mëparshme, ose me fushë të fshirë, nuk pyet', () => {
    expect(keys({ neck_cm: 200, waist_cm: null })).toEqual([])
    expect(measureJumps({ weight_kg: 48.9 }, {}, '2026-12-25')).toEqual([])
  })
})
