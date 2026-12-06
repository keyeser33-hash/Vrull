import { type ShopItem, shoppingList, shoppingText } from './shopping'

// Lista e blerjeve (V107): gramët e 7 ditëve mblidhen sipas ushqimit, grupohen sipas dyqanit dhe rrumbullakosen për blerje.

const item = (food: string, grams: number, unit: ShopItem['unit'] = 'gram', unitGrams = 1, name = food): ShopItem => ({ food, name, sourceId: food, grams, unit, unitGrams })
const find = (lines: ReturnType<typeof shoppingList>, food: string) => lines.find((line) => line.food === food)

describe('lista e blerjeve', () => {
  it('mbledh dy llojet e ditëve sipas radhës së javës', () => {
    const plans = { training: [item('vrull:oats', 200)], rest: [item('vrull:oats', 100), item('vrull:almonds', 100)] }
    const lines = shoppingList(plans, ['training', 'rest', 'training', 'rest', 'training', 'rest', 'training'])
    expect(find(lines, 'vrull:oats')?.amount).toEqual({ kind: 'mass', grams: 1100 })
    expect(find(lines, 'vrull:almonds')?.amount).toEqual({ kind: 'mass', grams: 300 })
  })

  it('orizi, fasulet, mishi dhe patatet blihen para gatimit (gramët e planit janë të gatuar)', () => {
    const plans = { training: [item('vrull:rice', 200), item('vrull:beans', 100), item('vrull:chicken_breast', 150), item('vrull:potato', 250), item('vrull:oats', 40)], rest: [] }
    const lines = shoppingList(plans, Array(7).fill('training'))
    // 1 400 g oriz i zier ≈ 504 g i thatë; 700 g fasule ≈ 294 g; 1 050 g pulë e pjekur ≈ 1 397 g e papjekur.
    expect(find(lines, 'vrull:rice')).toMatchObject({ amount: { kind: 'mass', grams: 600 }, raw: true })
    expect(find(lines, 'vrull:beans')).toMatchObject({ amount: { kind: 'mass', grams: 300 }, raw: true })
    expect(find(lines, 'vrull:chicken_breast')).toMatchObject({ amount: { kind: 'mass', grams: 1400 }, raw: true })
    expect(find(lines, 'vrull:potato')).toMatchObject({ amount: { kind: 'mass', grams: 2000 }, raw: true })
    expect(find(lines, 'vrull:oats')).toMatchObject({ amount: { kind: 'mass', grams: 300 }, raw: false })
  })

  it('një lloj dite pa plan nuk prish asgjë', () => {
    expect(shoppingList({ training: [], rest: [item('vrull:rice', 100)] }, ['rest', 'training'])).toHaveLength(1)
    expect(shoppingList({ training: [], rest: [] }, ['rest'])).toEqual([])
  })

  it('grupon sipas dyqanit: Vrulli nga ushqimi, Jimi dhe PDF nga hartat, ushqimi i përdoruesit te të tjerat', () => {
    const plans = {
      training: [item('vrull:apple', 180, 'piece', 180), item('vrull:chicken_breast', 150), item('vrull:greek_yogurt', 150), item('vrull:oats', 40), item('salmon', 227), item('pdf:chicken_thigh', 100), item('food:abc', 80)],
      rest: [],
    }
    const aisle = (food: string) => find(shoppingList(plans, ['training']), food)?.aisle
    expect(aisle('vrull:apple')).toBe('produce')
    expect(aisle('vrull:chicken_breast')).toBe('meat')
    expect(aisle('vrull:greek_yogurt')).toBe('dairy')
    expect(aisle('vrull:oats')).toBe('pantry')
    expect(aisle('salmon')).toBe('meat')
    expect(aisle('pdf:chicken_thigh')).toBe('meat')
    expect(aisle('food:abc')).toBe('other')
  })

  it('vezët dhe frutat me copë rrumbullakosen lart në copë', () => {
    const plans = { training: [item('vrull:egg', 100, 'egg', 50), item('vrull:banana', 118, 'piece', 118)], rest: [item('vrull:egg', 100, 'egg', 50), item('vrull:banana', 59, 'piece', 118)] }
    const lines = shoppingList(plans, ['training', 'training', 'rest'])
    expect(find(lines, 'vrull:egg')?.amount).toEqual({ kind: 'count', count: 6, unit: 'egg' })
    expect(find(lines, 'vrull:banana')?.amount).toEqual({ kind: 'count', count: 3, unit: 'piece' })
  })

  it('buka me feta bëhet bukë (1 bukë = 20 feta) dhe tregon fetat', () => {
    const plans = { training: [item('vrull:wholegrain_bread', 64, 'slice', 32)], rest: [item('wheat_bread', 32, 'slice', 32)] }
    const lines = shoppingList(plans, ['training', 'training', 'training', 'training', 'rest', 'rest', 'rest'])
    expect(find(lines, 'vrull:wholegrain_bread')?.amount).toEqual({ kind: 'loaf', loaves: 1, slices: 8 })
    expect(find(lines, 'wheat_bread')?.amount).toEqual({ kind: 'loaf', loaves: 1, slices: 3 })
    const many = shoppingList({ training: [item('vrull:wholegrain_bread', 32 * 3, 'slice', 32)], rest: [] }, Array(7).fill('training'))
    expect(many[0].amount).toEqual({ kind: 'loaf', loaves: 2, slices: 21 })
  })

  it('lugët dhe të tjerat rrumbullakosen në 50 g, mbi 500 g në 100 g, mbi 1 000 g në kg', () => {
    const lines = shoppingList(
      {
        training: [item('vrull:olive_oil', 13.5, 'tbsp', 13.5), item('vrull:greek_yogurt', 150), item('vrull:oats', 200), item('vrull:salad', 80)],
        rest: [],
      },
      Array(7).fill('training'),
    )
    expect(find(lines, 'vrull:olive_oil')?.amount).toEqual({ kind: 'mass', grams: 100 })
    expect(find(lines, 'vrull:greek_yogurt')?.amount).toEqual({ kind: 'mass', grams: 1100 })
    expect(find(lines, 'vrull:oats')?.amount).toEqual({ kind: 'mass', grams: 1400 })
    expect(find(lines, 'vrull:salad')?.amount).toEqual({ kind: 'mass', grams: 600 })
    const small = shoppingList({ training: [item('vrull:almonds', 20)], rest: [] }, ['training', 'training', 'training'])
    expect(small[0].amount).toEqual({ kind: 'mass', grams: 100 })
    const tiny = shoppingList({ training: [item('vrull:honey', 0.4)], rest: [] }, ['training'])
    expect(tiny[0].amount).toEqual({ kind: 'mass', grams: 50 })
  })

  it('asnjë rresht nuk del 0 dhe gramët zero nuk hyjnë', () => {
    const lines = shoppingList({ training: [item('vrull:rice', 0.01), item('vrull:beans', 0)], rest: [] }, ['training'])
    expect(lines).toHaveLength(1)
    expect(lines[0].amount).toEqual({ kind: 'mass', grams: 50 })
  })

  it('pluhuri i proteinës dhe lugët matëse nuk hyjnë në listë', () => {
    const plans = { training: [item('protein', 30, 'scoop', 30), item('whey', 60, 'scoopShake', 30), item('vrull:rice', 100)], rest: [] }
    expect(shoppingList(plans, ['training']).map((line) => line.food)).toEqual(['vrull:rice'])
  })

  it('teksti për ndarje ka grupet dhe sasitë, pa "E mora"', () => {
    const lines = shoppingList({ training: [item('vrull:rice', 200, 'gram', 1, 'Oriz'), item('vrull:egg', 100, 'egg', 50, 'Vezë')], rest: [] }, ['training'])
    const text = shoppingText(lines, { title: 'Lista', aisle: (a) => a.toUpperCase(), line: (line) => `${line.name} ${line.amount.kind}` })
    expect(text.indexOf('DAIRY')).toBeLessThan(text.indexOf('PANTRY'))
    expect(text).toContain('- Oriz mass')
    expect(text).not.toMatch(/mora/i)
  })
})
