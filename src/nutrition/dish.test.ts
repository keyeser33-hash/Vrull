import { dishValues, portionsLeft } from './dish'

// Gatimi (V240): vlerat për 100 g dhe për porcion, dhe porcionet e mbetura.
const beans = { per100: { kcal: 333, proteinG: 23, carbsG: 60, fatG: 0.8 }, grams: 500 }
const oil = { per100: { kcal: 884, proteinG: 0, carbsG: 0, fatG: 100 }, grams: 45 }

describe('vlerat e gatimit', () => {
  it('pesha e gatuar pjesëton përbërësit, porcioni është pesha pjesëtuar me porcionet', () => {
    const values = dishValues([beans, oil], 2000, 5)!
    expect(values).toMatchObject({ totalG: 2000, weighed: true, portionG: 400 })
    expect(values.per100.kcal).toBeCloseTo((333 * 5 + 884 * 0.45) / 20, 5)
    expect(values.perPortion!.kcal).toBeCloseTo((333 * 5 + 884 * 0.45) / 5, 5)
  })

  it('pa peshë të gatuar merret shuma e përbërësve; pa porcione nuk ka porcion', () => {
    expect(dishValues([beans, oil], null, null)).toMatchObject({ totalG: 545, weighed: false, portionG: null, perPortion: null })
  })

  it('pa përbërës nuk ka vlera', () => {
    expect(dishValues([], 1000, 4)).toBeNull()
    expect(dishValues([{ ...beans, grams: 0 }], null, null)).toBeNull()
  })
})

describe('porcionet e mbetura', () => {
  it('zbriten gramët e ngrënë me madhësinë e porcionit, jo nën zero', () => {
    expect(portionsLeft(5, 400, 800)).toBe(3)
    expect(portionsLeft(5, 400, 200)).toBe(4.5)
    expect(portionsLeft(3, 666.7, 666.7)).toBe(2)
    expect(portionsLeft(2, 400, 2000)).toBe(0)
  })
})
