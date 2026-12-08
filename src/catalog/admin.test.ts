import { describe, expect, it } from 'vitest'
import type { ExternalFood } from '@/nutrition/off'
import { checkMacros, crop43, dishId, dishMacros, draftFromFood, draftFromUsda, newDishData, photoPath, validateDraft } from './admin'
import type { CatalogServerData } from './server-row'
import type { CatalogFood } from './types'

// Logjika e Adminit pa UI (V135, V136): kontrolli i makrove, kontrolli i draftit sipas SQL-it, makrot e pjatës,
// ID e pjatës së re, drafti nga një ushqim i Listës ose i USDA-s.

const egg: CatalogFood = {
  id: 'usda-fdc-171287',
  nameEn: 'Egg, whole, raw, fresh',
  nameSq: 'Vezë',
  nameSqChecked: true,
  group: 'Dairy and Egg Products',
  source: 'usda_foundation',
  license: 'CC0-1.0',
  kcal: 143,
  proteinG: 12.6,
  carbsG: 0.7,
  fatG: 9.5,
  fiberG: 0,
  portions: [
    { label: '1 large', grams: 50, labelSq: '1 e madhe' },
    { label: '1 cup', grams: 243 },
  ],
  alsoIn: ['ciqual-22000'],
  commonRank: 1,
  dish: null,
}

const valid = (patch: Partial<CatalogServerData> = {}): CatalogServerData => ({ ...draftFromFood(egg), ...patch })
const fields = (data: CatalogServerData, id = egg.id) => validateDraft(id, data).map((issue) => `${issue.field}:${issue.code}`)

describe('kontrolli i makrove', () => {
  it('kaloritë kundrejt 4·P + 4·K + 9·Y: paralajmërim mbi 10% të vlerës së llogaritur', () => {
    // 4·12,6 + 4·0,7 + 9·9,5 = 138,7; 143 është brenda 10%.
    expect(checkMacros({ kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5 })).toEqual({ computed: 138.7, diff: 4.3, warn: false })
    expect(checkMacros({ kcal: 200, proteinG: 12.6, carbsG: 0.7, fatG: 9.5 }).warn).toBe(true)
    // Kufiri është i mbyllur: diferenca 10% e saktë nuk paralajmëron.
    expect(checkMacros({ kcal: 110, proteinG: 25, carbsG: 0, fatG: 0 }).warn).toBe(false)
    expect(checkMacros({ kcal: 111, proteinG: 25, carbsG: 0, fatG: 0 }).warn).toBe(true)
  })

  it('pa paralajmërim nën 20 kcal; me zero të llogaritura dhe kalori të dukshme paralajmëron', () => {
    expect(checkMacros({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }).warn).toBe(false)
    expect(checkMacros({ kcal: 15, proteinG: 0, carbsG: 2, fatG: 0 }).warn).toBe(false)
    expect(checkMacros({ kcal: 300, proteinG: 0, carbsG: 0, fatG: 0 }).warn).toBe(true)
  })
})

describe('kontrolli i draftit sipas SQL-it', () => {
  it('një ushqim i vlefshëm nuk ka gabime', () => {
    expect(fields(valid())).toEqual([])
  })

  it('kufijtë e kaloritë dhe makrove', () => {
    expect(fields(valid({ kcal: 951 }))).toEqual(['kcal:range'])
    expect(fields(valid({ kcal: -1 }))).toEqual(['kcal:range'])
    expect(fields(valid({ kcal: 950 }))).toEqual([])
    expect(fields(valid({ protein_g: 100.1 }))).toEqual(['protein:range'])
    expect(fields(valid({ carbs_g: Number.NaN }))).toEqual(['carbs:range'])
    expect(fields(valid({ fat_g: 101 }))).toEqual(['fat:range'])
    expect(fields(valid({ fiber_g: 101 }))).toEqual(['fiber:range'])
    expect(fields(valid({ fiber_g: null }))).toEqual([])
  })

  it('emrat, grupi dhe ID', () => {
    expect(fields(valid({ name_en: '  ' }))).toEqual(['nameEn:required'])
    expect(fields(valid({ name_en: 'x'.repeat(201) }))).toEqual(['nameEn:too_long'])
    expect(fields(valid({ name_sq: 'x'.repeat(201) }))).toEqual(['nameSq:too_long'])
    expect(fields(valid({ food_group: 'x'.repeat(81) }))).toEqual(['group:too_long'])
    expect(fields(valid(), 'Vezë')).toEqual(['id:bad_id'])
    expect(fields(valid(), 'ab')).toEqual(['id:bad_id'])
  })

  it('porcionet duhen më shumë se 0 g dhe me etiketë', () => {
    expect(fields(valid({ portions: [{ label_en: '1 large', label_sq: null, grams: 0 }] }))).toEqual(['portions:grams'])
    expect(fields(valid({ portions: [{ label_en: '', label_sq: null, grams: 5 }] }))).toEqual(['portions:required'])
    const issue = validateDraft(egg.id, valid({ portions: [{ label_en: '1', label_sq: null, grams: 5 }, { label_en: '2', label_sq: null, grams: -1 }] }))
    expect(issue).toEqual([{ field: 'portions', code: 'grams', index: 1 }])
  })

  it('fotoja ka shtegun e ushqimit, burimin dhe licencën', () => {
    const photo = { path: `${egg.id}/1733480000000.jpg`, source: 'Vrull', author: null, url: null, license: 'own' as const }
    expect(fields(valid({ photo }))).toEqual([])
    expect(fields(valid({ photo: { ...photo, source: ' ' } }))).toEqual(['photo:photo_source'])
    expect(fields(valid({ photo: { ...photo, license: 'CC-BY-NC' as never } }))).toEqual(['photo:photo_license'])
    expect(fields(valid({ photo: { ...photo, path: 'tjeter/1733480000000.jpg' } }))).toEqual(['photo:photo_path'])
    expect(fields(valid({ photo: { ...photo, path: `${egg.id}/12.jpg` } }))).toEqual(['photo:photo_path'])
    expect(fields(valid({ photo: { ...photo, url: 'x'.repeat(501) } }))).toEqual(['photo:too_long'])
  })

  it('kufijtë e tjerë të SQL-it: recipe_source ≤ 500, name_source ≤ 300, radha > 0, carbs_note', () => {
    expect(validateDraft('usda-fdc-1', valid({ recipe_source: 'x'.repeat(501) }))).toEqual([{ field: 'recipe', code: 'too_long' }])
    expect(validateDraft('usda-fdc-1', valid({ name_source: 'x'.repeat(301) }))).toEqual([{ field: 'nameSource', code: 'too_long' }])
    expect(validateDraft('usda-fdc-1', valid({ common_rank: 0 }))).toEqual([{ field: 'rank', code: 'range' }])
    expect(validateDraft('usda-fdc-1', valid({ common_rank: 3 }))).toEqual([])
    expect(validateDraft('usda-fdc-1', valid({ carbs_note: 'x' as never }))).toEqual([{ field: 'carbsNote', code: 'range' }])
  })

  it('drafti nga një ushqim i serverit ruan name_source dhe carbs_note', () => {
    const data = draftFromFood({ ...egg, nameSource: 'Œuf', carbsNote: 'includes_fiber' })
    expect(data).toMatchObject({ name_source: 'Œuf', carbs_note: 'includes_fiber' })
  })

  it('pjata ka përbërës, burim dhe recetë', () => {
    const dish = newDishData()
    expect(validateDraft('vrull-dish-byrek', { ...dish, name_en: 'Byrek' }).map((issue) => issue.field)).toEqual(expect.arrayContaining(['ingredients', 'recipe']))
    const ok: CatalogServerData = {
      ...dish,
      name_en: 'Byrek',
      source_id: 'byrek',
      portions: [{ label_en: '1 piece', label_sq: null, grams: 136 }],
      ingredients: [
        { text: '500 gr miell', grams: 500, id: 'usda-fdc-1' },
        { text: '2 vezë', grams: 100, id: 'usda-fdc-2' },
      ],
      recipe_source: 'Burimi, Titulli',
      recipe: { ...dish.recipe!, source: { label: 'Burimi', title: 'Titulli', url: null } },
    }
    expect(validateDraft('vrull-dish-byrek', ok)).toEqual([])
    // Pjata pa asnjë porcion 1–1000 g nuk publikohet.
    expect(validateDraft('vrull-dish-byrek', { ...ok, portions: [] })).toEqual([{ field: 'portions', code: 'grams' }])
    expect(validateDraft('vrull-dish-byrek', { ...ok, portions: [{ label_en: '1 tray', label_sq: null, grams: 1500 }] })).toEqual([{ field: 'portions', code: 'grams' }])
    expect(validateDraft('vrull-dish-byrek', { ...ok, ingredients: [ok.ingredients![0]] })).toEqual([{ field: 'ingredients', code: 'ingredients' }])
    expect(validateDraft('vrull-dish-byrek', { ...ok, ingredients: [ok.ingredients![0], { text: 'x', grams: 0, id: 'usda-fdc-2' }] })).toEqual([{ field: 'ingredients', code: 'grams', index: 1 }])
    expect(validateDraft('vrull-dish-byrek', { ...ok, recipe: { ...ok.recipe!, source: { label: '', title: 'T', url: null } } })).toEqual([{ field: 'recipe', code: 'recipe_source' }])
  })
})

describe('makrot e pjatës nga përbërësit (si dishes.mjs)', () => {
  const rows: Record<string, { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null }> = {
    flour: { kcal: 364, proteinG: 10, carbsG: 74, fatG: 1, fiberG: 3 },
    egg: { kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, fiberG: 0 },
  }
  const lookup = (id: string) => rows[id]

  it('shuma e përbërësve pjesëtuar me shumën e gramëve, një shifër pas presjes', () => {
    const result = dishMacros([{ id: 'flour', grams: 200 }, { id: 'egg', grams: 100 }], lookup, null)
    // kcal: 728 + 143 = 871; / 300 · 100 = 290,33
    expect(result.missing).toEqual([])
    expect(result.macros).toEqual({ kcal: 290.3, proteinG: 10.9, carbsG: 49.6, fatG: 3.8, fiberG: 2 })
  })

  it('pesha e gatshme zëvendëson shumën e gramëve', () => {
    const result = dishMacros([{ id: 'flour', grams: 200 }, { id: 'egg', grams: 100 }], lookup, 400)
    expect(result.macros?.kcal).toBe(217.8)
  })

  it('një përbërës që nuk është te Lista dalin te "missing" dhe nuk ka makro', () => {
    const result = dishMacros([{ id: 'flour', grams: 200 }, { id: 'zhdukur', grams: 5 }], lookup, null)
    expect(result.missing).toEqual(['zhdukur'])
    expect(result.macros).toBeNull()
  })

  it('pa përbërës nuk ka makro', () => {
    expect(dishMacros([], lookup, null).macros).toBeNull()
  })
})

describe('ID e pjatës së re', () => {
  it('vrull-dish-<slug>: ë→e, ç→c, vetëm a-z0-9 dhe viza', () => {
    expect(dishId('Tavë dheu', new Set())).toBe('vrull-dish-tave-dheu')
    expect(dishId('  Çorbë   me  pulë! ', new Set())).toBe('vrull-dish-corbe-me-pule')
    expect(dishId('Qofte (të fshira)', new Set())).toBe('vrull-dish-qofte-te-fshira')
  })

  it('unike me -2, -3', () => {
    const taken = new Set(['vrull-dish-byrek', 'vrull-dish-byrek-2'])
    expect(dishId('Byrek', taken)).toBe('vrull-dish-byrek-3')
    expect(dishId('Flija', taken)).toBe('vrull-dish-flija')
  })

  it('emër pa shkronja del me "pjate" dhe nuk kalon 80 shenja', () => {
    expect(dishId('???', new Set())).toBe('vrull-dish-pjate')
    const long = dishId('a'.repeat(200), new Set())
    expect(long.length).toBeLessThanOrEqual(80)
    expect(long).toMatch(/^[a-z0-9][a-z0-9-]{2,79}$/)
    expect(dishId('a'.repeat(200), new Set([long]))).toMatch(/-2$/)
    expect(dishId('a'.repeat(200), new Set([long])).length).toBeLessThanOrEqual(80)
  })
})

describe('drafti nga një ushqim i Listës', () => {
  it('e kundërta e dekoduesit: source_id pa prefiksin, licenca, porcionet', () => {
    const data = draftFromFood(egg)
    expect(data).toMatchObject({
      source: 'usda_foundation',
      source_id: '171287',
      license: 'CC0-1.0',
      name_en: 'Egg, whole, raw, fresh',
      name_sq: 'Vezë',
      name_sq_checked: true,
      food_group: 'Dairy and Egg Products',
      kcal: 143,
      protein_g: 12.6,
      carbs_g: 0.7,
      fat_g: 9.5,
      fiber_g: 0,
      also_in: ['ciqual-22000'],
      common_rank: 1,
      ingredients: null,
      recipe_source: null,
      recipe: null,
      photo: null,
      icon: null,
      deleted_at: null,
    })
    expect(data.portions).toEqual([
      { label_en: '1 large', label_sq: '1 e madhe', grams: 50 },
      { label_en: '1 cup', label_sq: null, grams: 243 },
    ])
  })

  it('burimet e tjera: prefiksi i ciqual-it', () => {
    const data = draftFromFood({ ...egg, id: 'ciqual-22000', source: 'ciqual', license: 'etalab-2.0' })
    expect(data).toMatchObject({ source: 'ciqual', source_id: '22000', license: 'etalab-2.0' })
  })

  it('pjata: licenca Vrull-recipe bëhet vrull, receta me burimin dhe përbërësit', () => {
    const dish: CatalogFood = {
      ...egg,
      id: 'vrull-dish-flija',
      source: 'vrull_recipe',
      license: 'Vrull-recipe',
      commonRank: 100,
      photo: { path: 'vrull-dish-flija/1733480000000.jpg', source: 'Vrull', author: null, url: null, license: 'own' },
      icon: 'byrek',
      dish: {
        ingredients: [{ text: '500 gr miell', grams: 500, id: 'usda-fdc-1' }],
        source: { label: 'Recetë e lexuesve', title: 'Flija', url: null },
        estimates: ['vaji'],
        estimate: true,
        readers: true,
        note: { sq: 'shënim', en: 'note' },
        portion: { sq: '1 copë', en: '1 piece' },
      },
    }
    const data = draftFromFood(dish)
    expect(data).toMatchObject({ source: 'vrull_recipe', source_id: 'flija', license: 'vrull', icon: 'byrek' })
    expect(data.photo?.license).toBe('own')
    expect(data.ingredients).toEqual([{ text: '500 gr miell', grams: 500, id: 'usda-fdc-1' }])
    expect(data.recipe).toEqual({
      source: { label: 'Recetë e lexuesve', title: 'Flija', url: null },
      estimates: ['vaji'],
      estimate: true,
      readers: true,
      note: { sq: 'shënim', en: 'note' },
      portion: { sq: '1 copë', en: '1 piece' },
      cooked_weight_g: null,
    })
    expect(data.recipe_source).toBe('Recetë e lexuesve, Flija')
  })
})

describe('drafti nga USDA', () => {
  const usda = (patch: Partial<ExternalFood> = {}): ExternalFood => ({
    source: 'usda',
    sourceId: '168936',
    name: 'Rice, white, long-grain, raw',
    brand: null,
    kcal: 365,
    proteinG: 7,
    carbsG: 80,
    fatG: 0.7,
    fiberG: 1.3,
    servingG: null,
    servingLabel: null,
    usdaType: 'foundation',
    ...patch,
  })

  it('Foundation → usda_foundation, ID usda-fdc-<fdcId>, CC0; karbohidratet pa fibrat', () => {
    const draft = draftFromUsda(usda())
    expect(draft?.id).toBe('usda-fdc-168936')
    expect(draft?.data).toMatchObject({
      source: 'usda_foundation',
      source_id: '168936',
      license: 'CC0-1.0',
      name_en: 'Rice, white, long-grain, raw',
      name_sq: null,
      name_sq_checked: false,
      food_group: null,
      kcal: 365,
      protein_g: 7,
      carbs_g: 78.7,
      carbs_note: 'computed',
      fat_g: 0.7,
      fiber_g: 1.3,
      portions: [],
      ingredients: null,
    })
  })

  it('SR Legacy → usda_sr_legacy; pa fibra karbohidratet i përfshijnë ato', () => {
    const draft = draftFromUsda(usda({ usdaType: 'sr_legacy', fiberG: null }))
    expect(draft?.data).toMatchObject({ source: 'usda_sr_legacy', carbs_g: 80, carbs_note: 'includes_fiber', fiber_g: null })
  })

  it('porcioni i burimit hyn si porcion; lloj tjetër nuk pranohet', () => {
    expect(draftFromUsda(usda({ servingG: 45, servingLabel: '1 cup' }))?.data.portions).toEqual([{ label_en: '1 cup', label_sq: null, grams: 45 }])
    expect(draftFromUsda(usda({ usdaType: null }))).toBeNull()
  })

  it('fibrat mbi karbohidratet nuk japin negative', () => {
    expect(draftFromUsda(usda({ carbsG: 1, fiberG: 3 }))?.data.carbs_g).toBe(0)
  })
})

describe('fotoja', () => {
  it('shtegu <id>/<ms>.jpg me 13 shifra', () => {
    expect(photoPath('vrull-dish-byrek', 1733480000000)).toBe('vrull-dish-byrek/1733480000000.jpg')
  })

  it('prerja 4:3 në qendër: horizontale dhe vertikale', () => {
    expect(crop43(4000, 3000)).toEqual({ x: 0, y: 0, width: 4000, height: 3000 })
    expect(crop43(4000, 2000)).toEqual({ x: 667, y: 0, width: 2667, height: 2000 })
    // Gjithmonë 4:3 horizontale: një foto vertikale pritet sipër dhe poshtë.
    expect(crop43(3000, 4000)).toEqual({ x: 0, y: 875, width: 3000, height: 2250 })
    expect(crop43(2000, 4000)).toEqual({ x: 0, y: 1250, width: 2000, height: 1500 })
  })
})
