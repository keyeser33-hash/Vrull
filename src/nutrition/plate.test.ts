import { describe, expect, it } from 'vitest'
import { plateShares } from './plate'

describe('pjata (V237a)', () => {
  it('pjesët e kalorive mblidhen 100', () => {
    expect(plateShares({ proteinG: 25, carbsG: 50, fatG: 100 / 9 })).toEqual({ protein: 25, carbs: 50, fat: 25 })
    const thirds = plateShares({ proteinG: 9, carbsG: 9, fatG: 4 })!
    expect(thirds.protein + thirds.carbs + thirds.fat).toBe(100)
  })
  it('pa makro nuk ka pjatë', () => {
    expect(plateShares({ proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull()
  })
})
