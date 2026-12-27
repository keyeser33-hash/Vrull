import { describe, expect, it } from 'vitest'
import { plateShares } from './plate'

describe('pjata (V237a)', () => {
  it('pjesët e kalorive mblidhen 100', () => {
    expect(plateShares({ proteinG: 25, carbsG: 50, fatG: 100 / 9 })).toEqual({ protein: 25, carbs: 50, fat: 25, other: 0 })
    const thirds = plateShares({ proteinG: 9, carbsG: 9, fatG: 4 })!
    expect(thirds.protein + thirds.carbs + thirds.fat).toBe(100)
  })
  it('alkooli ka pjesën e vet dhe përqindjet mblidhen 100 (V260c)', () => {
    // 2 gota verë: 8 g karbohidrate nga 250 kcal.
    expect(plateShares({ kcal: 250, proteinG: 0, carbsG: 8, fatG: 0 })).toEqual({ protein: 0, carbs: 13, fat: 0, other: 87 })
    const raki = plateShares({ kcal: 221, proteinG: 0, carbsG: 0, fatG: 13.8 })!
    expect(raki.fat + raki.other).toBe(100)
    expect(raki.other).toBeGreaterThan(40)
  })
  it('vetëm pije të forta, pa asnjë makro: e gjithë pjata është alkool (V260c)', () => {
    expect(plateShares({ kcal: 221, proteinG: 0, carbsG: 0, fatG: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0, other: 100 })
    expect(plateShares({ kcal: 8, proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull()
  })
  it('një ndryshim i vogël nga 4/4/9 nuk bëhet pjesë më vete', () => {
    expect(plateShares({ kcal: 420, proteinG: 25, carbsG: 50, fatG: 100 / 9 })).toEqual({ protein: 25, carbs: 50, fat: 25, other: 0 })
    expect(plateShares({ kcal: 380, proteinG: 25, carbsG: 50, fatG: 100 / 9 })?.other).toBe(0)
  })
  it('pa makro nuk ka pjatë', () => {
    expect(plateShares({ proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull()
  })
})
