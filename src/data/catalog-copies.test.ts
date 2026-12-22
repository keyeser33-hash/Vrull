import type { CatalogFood } from '@/catalog/types'
import { upgradeCatalogPortions } from './catalog-copies'
import { createDatabase } from './db'
import { foodById, saveCatalogFood } from './foods'
import { createLocalStore } from './store'

const USER = '11111111-1111-4111-8111-111111111111'
const honey = {
  id: 'usda-fdc-169640', nameEn: 'Honey', nameSq: 'Mjaltë', nameSqChecked: true, group: 'Sweets', source: 'usda_sr_legacy', license: 'CC0',
  kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0, fiberG: 0.2, portions: [{ label: '1 cup', labelSq: null, grams: 339 }], alsoIn: [], commonRank: 5, dish: null,
} as unknown as CatalogFood

describe('porcionet e reja te ushqimet e përdorura (V174)', () => {
  it('kopja e një versioni më të vjetër merr lugën në vend të filxhanit, një herë', async () => {
    const store = createLocalStore(createDatabase(`copies-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-22T10:00:00Z') })
    const id = await saveCatalogFood(store, honey, 'sq')
    // Si e ruante 0.54: filxhani, 1 031 kcal me një prekje.
    await store.put('foods', { id, serving_g: 339, serving_label: '1 filxhan' })
    const foods = vi.fn(async (ids: ReadonlySet<string>) => [honey].filter((food) => ids.has(food.id)))
    expect(await upgradeCatalogPortions(store, foods, 'sq')).toBe(1)
    expect(await foodById(store, id)).toMatchObject({ servingG: 21, servingLabel: '1 lugë gjelle' })
    expect(await upgradeCatalogPortions(store, foods, 'sq')).toBe(0)
    expect(foods).toHaveBeenCalledTimes(1)
  })

  it('ndryshon vetëm porcioni, në gjuhën e emrit të kopjes: telefoni i ri nuk e ka ende gjuhën e llogarisë', async () => {
    const store = createLocalStore(createDatabase(`copies-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-22T10:00:00Z') })
    // Pa kopje ende (para sinkronizimit të parë) nuk shënohet si e bërë.
    expect(await upgradeCatalogPortions(store, async () => [honey], 'en')).toBe(0)
    const id = await saveCatalogFood(store, honey, 'sq')
    await store.put('foods', { id, serving_g: 339, serving_label: '1 filxhan', kcal: 310 })
    expect(await upgradeCatalogPortions(store, async () => [honey], 'en')).toBe(1)
    expect(await foodById(store, id)).toMatchObject({ name: 'Mjaltë', servingG: 21, servingLabel: '1 lugë gjelle' })
    expect((await store.get('foods', id))?.kcal).toBe(310)
  })

  it('pa asnjë kopje Lista nuk ngarkohet; kur leximi dështon, provohet herën tjetër', async () => {
    const store = createLocalStore(createDatabase(`copies-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-22T10:00:00Z') })
    const foods = vi.fn(async () => [honey])
    expect(await upgradeCatalogPortions(store, foods, 'sq')).toBe(0)
    expect(foods).not.toHaveBeenCalled()
    const other = createLocalStore(createDatabase(`copies-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-22T10:00:00Z') })
    const id = await saveCatalogFood(other, honey, 'sq')
    await other.put('foods', { id, serving_g: 339, serving_label: '1 filxhan' })
    await expect(upgradeCatalogPortions(other, async () => Promise.reject(new Error('skedari')), 'sq')).rejects.toThrow('skedari')
    expect(await upgradeCatalogPortions(other, foods, 'sq')).toBe(1)
  })
})
