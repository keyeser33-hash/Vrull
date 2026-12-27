import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodeFile } from '../../src/catalog/decode'
import { buildAppFiles, writeAppFiles } from './app-file.mjs'
import { DEFAULT_NAMES, loadNames, nameFile, namesMark, validateNames, withNames } from './names.mjs'

// Emrat shqip të pjesës tjetër të Listës (V257).
const row = (n, overrides = {}) => ({
  id: `usda-fdc-${n}`, source: 'usda_sr_legacy', source_id: String(n), license: 'CC0-1.0', name_en: `Food ${n}`, food_group: 'Group',
  kcal: 100, protein_g: 1, carbs_g: 2, fat_g: 3, fiber_g: null, portions: [], list_version: 1, ...overrides,
})
const rows = [row(1, { name_sq: 'Vezë', name_sq_checked: false, common_rank: 1 }), row(2), row(3, { fiber_g: 2, portions: [{ label_en: '1 cup', grams: 80 }] }), row(4)]
const names = { 'usda-fdc-2': 'Speltë, e zier', 'usda-fdc-3': 'Supë me elb' }

describe('emrat shqip të Listës', () => {
  it('skedari i gatshëm dhe ndërtimi i plotë japin të njëjtat rreshta, dhe dekoduesi i lexon', () => {
    const plain = buildAppFiles(rows)
    const named = nameFile(plain.rest, plain.common, names)
    const dir = mkdtempSync(join(tmpdir(), 'food-names-'))
    const meta = writeAppFiles(rows, dir, undefined, names)
    const written = JSON.parse(readFileSync(join(dir, 'foods-rest.json'), 'utf8'))
    expect(named.rows).toEqual(written.rows)
    expect(written.names).toBe(namesMark(names))
    expect(meta.names).toEqual({ mark: namesMark(names), count: 2 })
    expect(decodeFile(written).map((food) => [food.id, food.nameSq, food.nameSqChecked, food.fiberG, food.portions.length])).toEqual([
      ['usda-fdc-2', 'Speltë, e zier', false, null, 0],
      ['usda-fdc-3', 'Supë me elb', false, 2, 1],
      ['usda-fdc-4', null, false, null, 0],
    ])
  })

  it('një emër i hequr zhduket kur skedari emërtohet përsëri', () => {
    const plain = buildAppFiles(rows)
    const again = nameFile(nameFile(plain.rest, plain.common, names), plain.common, { 'usda-fdc-3': 'Supë me elb' })
    expect(again.rows).toEqual(nameFile(plain.rest, plain.common, { 'usda-fdc-3': 'Supë me elb' }).rows)
    expect(again.rows[0]).toEqual(plain.rest.rows[0])
  })

  it('kontrolli kap ID e panjohur, të zakonshmen, emrin e dyfishtë dhe atë të pavlefshëm', () => {
    expect(validateNames({ 'usda-fdc-9': 'Diçka' }, rows)[0]).toMatch(/nuk është te Lista/)
    expect(validateNames({ 'usda-fdc-1': 'Vezë pule' }, rows)[0]).toMatch(/të zakonshmet/)
    expect(validateNames({ 'usda-fdc-2': 'veze' }, rows)[0]).toMatch(/e ka edhe usda-fdc-1/)
    expect(validateNames({ 'usda-fdc-2': 'Mel', 'usda-fdc-3': 'mel' }, rows)).toHaveLength(1)
    expect(validateNames({ 'usda-fdc-2': ' Mel' }, rows)[0]).toMatch(/pavlefshëm/)
    expect(() => withNames(rows, { 'usda-fdc-9': 'Diçka' })).toThrow(/Emrat shqip/)
  })

  it('skedarët e app-it kanë të njëjtët emra si names/sq.json', () => {
    const data = join(DEFAULT_NAMES, '../../../../src/catalog/data')
    const read = (name) => JSON.parse(readFileSync(join(data, name), 'utf8'))
    const [rest, common, meta, own] = [read('foods-rest.json'), read('foods-common.json'), read('foods-meta.json'), loadNames()]
    const mark = namesMark(own) ?? undefined
    expect([rest.names, meta.names?.mark, meta.names?.count]).toEqual([mark, mark, mark && Object.keys(own).length])
    expect(rest.rows).toEqual(nameFile(rest, common, own).rows)
  })
})
