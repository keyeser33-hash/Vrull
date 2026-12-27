import { checkDraft, type DishDraft, draftOf, EMPTY_DRAFT, loadDraft, saveDraft } from './dish-draft'

// Drafti i gatimit (V240): kontrollet para ruajtjes dhe ruajtja në telefon.
const item = { key: 'a', foodId: 'f1', name: 'Fasule', sourceId: null, grams: '500', per100: { kcal: 333, proteinG: 23, carbsG: 60, fatG: 0.8 } }
const full: DishDraft = { name: 'Fasule', items: [item], cooked: '2 000', pot: '', servings: '5' }

const memory = () => {
  const map = new Map<string, string>()
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key), map }
}

describe('drafti i gatimit', () => {
  it('pa problem jep hyrjen e ruajtjes; tenxherja bosh zbritet', () => {
    expect(checkDraft(full).input).toMatchObject({ cookedG: 2000, potG: null, servings: 5, items: [{ foodId: 'f1', grams: 500 }] })
    expect(checkDraft({ ...full, cooked: '3500', pot: '1500' }).input).toMatchObject({ cookedG: 2000, potG: 1500 })
    expect(checkDraft({ ...full, cooked: '', servings: '' }).input).toMatchObject({ cookedG: null, potG: null, servings: null })
  })

  it('tregon problemin e parë', () => {
    expect(checkDraft(EMPTY_DRAFT).problem).toBe('name')
    expect(checkDraft({ ...full, items: [] }).problem).toBe('items')
    expect(checkDraft({ ...full, items: [{ ...item, grams: '' }] }).problem).toBe('grams')
    expect(checkDraft({ ...full, cooked: 'abc' }).problem).toBe('weight')
    expect(checkDraft({ ...full, cooked: '1000', pot: '1200' }).problem).toBe('pot')
    expect(checkDraft({ ...full, servings: '0,5' }).problem).toBe('servings')
    expect(checkDraft({ ...full, cooked: '100' }).problem).toBe('dense')
  })

  it('ruhet për çdo gatim veç e veç dhe hiqet pa lënë gjurmë', () => {
    const storage = memory()
    saveDraft('i-ri', full, storage)
    saveDraft('x', EMPTY_DRAFT, storage)
    expect(loadDraft('i-ri', storage)).toEqual(full)
    saveDraft('i-ri', null, storage)
    expect(loadDraft('i-ri', storage)).toBeNull()
    saveDraft('x', null, storage)
    expect(storage.map.size).toBe(0)
  })

  it('gatimi i ruajtur kthehet me peshën me tenxhere', () => {
    const dish = { id: 'x', recipeId: 'r', name: 'Fasule', items: [], cookedG: 2000, potG: 1500.5, servings: null, left: null }
    expect(draftOf(dish, (value) => String(value).replace('.', ','))).toMatchObject({ cooked: '3500,5', pot: '1500,5', servings: '' })
  })
})
