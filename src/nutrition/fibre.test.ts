import { describe, expect, it } from 'vitest'
import common from '@/catalog/data/foods-common.json'
import { decodeFile } from '@/catalog/decode'
import type { CatalogFile } from '@/catalog/types'
import { dayFibre, fibreFor, fibrePer100, type FibreLine, VRULL_FIBRE } from './fibre'
import { VRULL_FOODS, type VrullFoodKey } from './vrull-plan'

// Fibra (V246).

const line = (name: string, grams: number | null, per100: number | null): FibreLine => ({ name, sourceId: null, grams, per100 })

describe('dayFibre', () => {
  it('mbledh nga gramët dhe vlera për 100 g', () => {
    expect(dayFibre([line('Tërshërë', 80, 10), line('Banane', 120, 2.5)])).toEqual({ grams: 11, missing: 0, names: [], more: false })
  })

  it('numëron shënimet pa vlerë dhe jep deri në tre emra, pa përsëritje', () => {
    const result = dayFibre([line('Tërshërë', 50, 10), line('Kos', 150, null), line('Kos', 150, null), line('Bukë', 60, null), line('Vaj', 10, null), line('Qofte', 100, null)])
    expect(result).toMatchObject({ grams: 5, missing: 5, more: true })
    expect(result.names.map((entry) => entry.name)).toEqual(['Kos', 'Bukë', 'Vaj'])
  })

  it('një porcion pa gramë nuk ka vlerë; zero është vlerë', () => {
    expect(dayFibre([line('Byrek', null, 3)])).toMatchObject({ grams: null, missing: 1 })
    expect(dayFibre([line('Vezë', 100, 0)])).toMatchObject({ grams: 0, missing: 0 })
  })

  it('pa asnjë shënim nuk ka asgjë për të thënë', () => {
    expect(dayFibre([])).toEqual({ grams: null, missing: 0, names: [], more: false })
  })

  it('sasia e një ushqimi, ose null kur s’dihet', () => {
    expect(fibreFor(2.4, 180)).toBeCloseTo(4.32)
    expect(fibreFor(null, 180)).toBeNull()
  })
})

describe('fibrePer100', () => {
  it('vlera e rreshtit të ushqimit; për Planin e Vrullit pa të, ajo e Listës', () => {
    expect(fibrePer100({ fiber_g: 3.5, source: 'custom', source_id: null })).toBe(3.5)
    expect(fibrePer100({ fiber_g: null, source: 'template', source_id: 'vrull:oats' })).toBe(10.1)
    expect(fibrePer100({ source: 'template', source_id: 'jim:oats' })).toBeNull()
    expect(fibrePer100(undefined)).toBeNull()
  })

  it('vlerat e Planit të Vrullit janë ato të skedarit të Listës', () => {
    const foods = new Map(decodeFile(common as unknown as CatalogFile).map((food) => [food.id, food.fiberG]))
    for (const [key, food] of Object.entries(VRULL_FOODS)) expect(VRULL_FIBRE[key as VrullFoodKey], key).toBe(foods.get(food.catalogId) ?? null)
  })
})
