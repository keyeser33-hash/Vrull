import type { CatalogUpdate } from '@/data/db'
import type { CatalogServerRow } from './server-row'
import type { CatalogFood } from './types'
import { decodeServerRow, mergeCatalog, mergeCommon, toUpdate } from './updates'

const serverRow = (overrides: Partial<CatalogServerRow> = {}): CatalogServerRow => ({
  id: 'vrull-byrek',
  source: 'vrull_recipe',
  source_id: 'byrek',
  license: 'vrull',
  name_en: 'Byrek',
  name_source: null,
  name_sq: 'Byrek',
  name_sq_checked: true,
  food_group: null,
  kcal: 250,
  protein_g: 8,
  carbs_g: 30,
  carbs_note: null,
  fat_g: 10,
  fiber_g: 2,
  portions: [{ label_en: '1 piece', label_sq: '1 copë', grams: 120 }],
  ingredients: [{ text: '500 gr miell', grams: 500, id: 'usda-fdc-1' }],
  recipe_source: 'Recetat',
  also_in: [],
  common_rank: 100,
  photo: { path: 'vrull-byrek/1.jpg', source: 'Vrull', author: null, url: null, license: 'own' },
  icon: 'byrek',
  recipe: { source: { label: 'Recetat', title: 'Byrek', url: null }, estimates: ['vaji'], estimate: true, readers: false, note: { sq: 'sq', en: 'en' }, portion: { sq: '1 copë', en: '1 piece' }, cooked_weight_g: null },
  deleted_at: null,
  status: 'publikuar',
  list_version: 2,
  updated_at: '2026-12-01T00:00:00Z',
  ...overrides,
})

const food = (id: string, overrides: Partial<CatalogFood> = {}): CatalogFood => ({
  id,
  nameEn: id,
  nameSq: null,
  nameSqChecked: false,
  group: 'G',
  source: 'usda_sr_legacy',
  license: 'CC0-1.0',
  kcal: 1,
  proteinG: 1,
  carbsG: 1,
  fatG: 1,
  fiberG: null,
  portions: [],
  alsoIn: [],
  commonRank: null,
  dish: null,
  ...overrides,
})

const update = (id: string, listVersion: number, overrides: Partial<CatalogFood> = {}, deleted = false): CatalogUpdate => ({ id, listVersion, deleted, food: food(id, { listVersion, ...overrides }) as unknown as Record<string, unknown> })

describe('rreshti i serverit', () => {
  it('dekodohet si ushqim i Listës me porcionet në dy gjuhë, recetën, foton dhe ikonën', () => {
    const decoded = decodeServerRow(serverRow())
    expect(decoded).toMatchObject({
      id: 'vrull-byrek',
      nameEn: 'Byrek',
      nameSq: 'Byrek',
      nameSqChecked: true,
      group: '',
      source: 'vrull_recipe',
      license: 'Vrull-recipe',
      kcal: 250,
      proteinG: 8,
      carbsG: 30,
      fatG: 10,
      fiberG: 2,
      commonRank: 100,
      icon: 'byrek',
      listVersion: 2,
      photo: { path: 'vrull-byrek/1.jpg', source: 'Vrull', author: null, url: null, license: 'own' },
    })
    expect(decoded.portions).toEqual([{ label: '1 piece', labelSq: '1 copë', grams: 120 }])
    expect(decoded.dish).toEqual({
      ingredients: [{ text: '500 gr miell', grams: 500, id: 'usda-fdc-1' }],
      source: { label: 'Recetat', title: 'Byrek', url: null },
      estimates: ['vaji'],
      estimate: true,
      readers: false,
      note: { sq: 'sq', en: 'en' },
      portion: { sq: '1 copë', en: '1 piece' },
    })
  })

  it('pa recetë dhe pa foto: dish, photo dhe icon janë null; grupi bosh kur mungon', () => {
    const decoded = decodeServerRow(serverRow({ source: 'ciqual', license: 'etalab-2.0', recipe: null, ingredients: null, photo: null, icon: null, food_group: 'Fruta', fiber_g: null }))
    expect(decoded).toMatchObject({ dish: null, photo: null, icon: null, group: 'Fruta', license: 'etalab-2.0', fiberG: null })
  })

  it('rreshti i hequr bëhet përditësim me deleted', () => {
    expect(toUpdate(serverRow({ deleted_at: '2026-12-02T00:00:00Z' }))).toMatchObject({ id: 'vrull-byrek', listVersion: 2, deleted: true })
    expect(toUpdate(serverRow())).toMatchObject({ deleted: false })
  })
})

describe('bashkimi me skedarët', () => {
  const base = [food('a'), food('b'), food('c')]

  it('rreshti i ndryshuar zëvendëson atë me të njëjtën ID, i hequri del, i riu shtohet', () => {
    const merged = mergeCatalog(base, [update('b', 2, { kcal: 99 }), update('c', 3, {}, true), update('d', 2)], 1)
    expect(merged.map((entry) => entry.id)).toEqual(['a', 'b', 'd'])
    expect(merged[1].kcal).toBe(99)
  })

  it('përditësimet me version jo më të madh se i skedarëve hidhen', () => {
    const merged = mergeCatalog(base, [update('a', 1, { kcal: 99 }), update('b', 1, {}, true), update('z', 1)], 1)
    expect(merged).toEqual(base)
  })

  it('pa përditësime kthen të njëjtën listë', () => {
    expect(mergeCatalog(base, [], 1)).toBe(base)
  })

  it('të zakonshmet: i riu me common_rank hyn, pa common_rank pret listën e plotë; i ndryshuari pa rang del', () => {
    const common = [food('a', { commonRank: 1 }), food('b', { commonRank: 2 })]
    const merged = mergeCommon(common, [update('n', 2, { commonRank: 5 }), update('m', 2), update('b', 2, { commonRank: null })], 1)
    expect(merged.map((entry) => entry.id)).toEqual(['a', 'n'])
  })
})
