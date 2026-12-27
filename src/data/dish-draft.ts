import { safeStorage } from '@/lib/safe-storage'
import { dishValues, type DishValues } from '@/nutrition/dish'
import type { Macros } from '@/nutrition/targets'
import { parseGrams } from '@/routes/nutrition-format'
import type { Dish, DishInput } from './dishes'

// Drafti i një gatimi (V240): ruhet në telefon te çdo ndryshim, që të mbijetojë largimin nga faqja, butonin mbrapa dhe
// vrasjen e app-it. Numrat mbahen si tekst, siç u shkruan. Logjikë pa UI.

export interface DraftItem {
  key: string
  foodId: string
  name: string
  sourceId: string | null
  grams: string
  per100: Macros
}

export interface DishDraft {
  /** Receta mbi të cilën nisën ndryshimet; mungon te një gatim i ri. */
  base?: string
  name: string
  items: DraftItem[]
  /** Pesha e peshuar; me tenxhere kur `pot` është plot. */
  cooked: string
  pot: string
  servings: string
}

export const EMPTY_DRAFT: DishDraft = { name: '', items: [], cooked: '', pot: '', servings: '' }
export const DRAFT_KEY = 'vrull.dish-draft'

export type DraftProblem = 'name' | 'items' | 'grams' | 'weight' | 'pot' | 'servings' | 'dense'

export function checkDraft(draft: DishDraft): { values: DishValues | null; problem: DraftProblem | null; input: Omit<DishInput, 'id'> | null } {
  const parts = draft.items.map((item) => ({ per100: item.per100, grams: parseGrams(item.grams), foodId: item.foodId }))
  const filled = parts.filter((part): part is typeof part & { grams: number } => part.grams !== null && part.grams <= 99999)
  const number = (text: string) => (text.trim() === '' ? null : (parseGrams(text) ?? Number.NaN))
  const [weighed, pot, servings] = [number(draft.cooked), number(draft.pot), number(draft.servings)]
  const weightBad = weighed !== null && !(weighed >= 1 && weighed <= 99999)
  // Tenxherja pa peshë të gatuar s'ka çfarë zbret.
  const potBad = !weightBad && weighed !== null && pot !== null && !(pot < weighed - 0.5)
  const cooked = weighed === null || weightBad || potBad ? null : weighed - (pot ?? 0)
  const servingsBad = servings !== null && !(servings >= 1 && servings <= 100)
  const values = dishValues(filled, cooked, servingsBad ? null : servings)
  const dense = !!values && (values.per100.kcal > 900 || values.per100.proteinG + values.per100.carbsG + values.per100.fatG > 100.5)
  const problem: DraftProblem | null = !draft.name.trim()
    ? 'name'
    : draft.items.length === 0
      ? 'items'
      : filled.length < parts.length
        ? 'grams'
        : weightBad
          ? 'weight'
          : potBad
            ? 'pot'
            : servingsBad
              ? 'servings'
              : dense
                ? 'dense'
                : null
  return {
    values,
    problem,
    input: problem ? null : { name: draft.name, items: filled.map(({ foodId, grams }) => ({ foodId, grams })), cookedG: cooked, potG: cooked === null ? null : pot, servings },
  }
}

/** Gatimi i ruajtur si draft, me numrat në shkrimin e gjuhës. */
export function draftOf(dish: Dish, shown: (value: number) => string): DishDraft {
  return {
    base: dish.recipeId,
    name: dish.name,
    items: dish.items.map((item, index) => ({ key: `${index}:${item.foodId}`, foodId: item.foodId, name: item.name, sourceId: item.sourceId, grams: shown(item.grams), per100: item.per100 })),
    cooked: dish.cookedG === null ? '' : shown(Math.round((dish.cookedG + (dish.potG ?? 0)) * 10) / 10),
    pot: dish.potG === null ? '' : shown(dish.potG),
    servings: dish.servings === null ? '' : shown(dish.servings),
  }
}

type Storage = Pick<typeof safeStorage, 'getItem' | 'setItem' | 'removeItem'>

function readAll(storage: Storage): Record<string, DishDraft> {
  try {
    const parsed = JSON.parse(storage.getItem(DRAFT_KEY) ?? '{}') as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, DishDraft>) : {}
  } catch {
    return {}
  }
}

const isDraft = (value: unknown): value is DishDraft => {
  const draft = value as DishDraft | null
  return !!draft && [draft.name, draft.cooked, draft.pot, draft.servings].every((text) => typeof text === 'string') && Array.isArray(draft.items) && draft.items.every((item) => !!item && typeof item.foodId === 'string' && typeof item.grams === 'string' && typeof item.name === 'string' && !!item.per100)
}

export function loadDraft(id: string, storage: Storage = safeStorage): DishDraft | null {
  const draft = readAll(storage)[id]
  return isDraft(draft) ? draft : null
}

/** `null` e heq; pa asnjë draft nuk mbetet gjurmë. */
export function saveDraft(id: string, draft: DishDraft | null, storage: Storage = safeStorage) {
  const all = readAll(storage)
  if (draft) all[id] = draft
  else delete all[id]
  if (Object.keys(all).length === 0) storage.removeItem(DRAFT_KEY)
  else storage.setItem(DRAFT_KEY, JSON.stringify(all))
}
