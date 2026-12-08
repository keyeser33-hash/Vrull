import type { CatalogUpdate } from '@/data/db'
import type { CatalogServerRow } from './server-row'
import type { CatalogDish, CatalogFood, CatalogSource } from './types'

// Përditësimet e Listës që publikon Admini (V134, SPEC §0.3p): rreshti i serverit bëhet `CatalogFood` dhe bashkohet
// mbi skedarët e app-it. Logjikë e pastër, pa bazë dhe pa rrjet.

/** Licenca e pjatave te serveri (`vrull`) është te app-i `Vrull-recipe` (si te skedarët). */
const LICENSE: Record<string, string> = { vrull: 'Vrull-recipe' }

function dishOf(row: CatalogServerRow): CatalogDish | null {
  if (row.source !== 'vrull_recipe' || !row.recipe) return null
  const { recipe } = row
  return {
    ingredients: (row.ingredients ?? []).map(({ text, grams, id }) => ({ text, grams, id })),
    source: recipe.source,
    estimates: recipe.estimates,
    estimate: recipe.estimate,
    readers: recipe.readers,
    note: recipe.note,
    portion: recipe.portion,
  }
}

export function decodeServerRow(row: CatalogServerRow): CatalogFood {
  return {
    id: row.id,
    nameEn: row.name_en,
    nameSq: row.name_sq,
    nameSource: row.name_source ?? null,
    carbsNote: row.carbs_note ?? null,
    nameSqChecked: row.name_sq !== null && row.name_sq_checked,
    group: row.food_group ?? '',
    source: row.source as CatalogSource,
    license: LICENSE[row.license] ?? row.license,
    kcal: row.kcal,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    fiberG: row.fiber_g ?? null,
    portions: row.portions.map((portion) => ({ label: portion.label_en, labelSq: portion.label_sq, grams: portion.grams })),
    alsoIn: row.also_in ?? [],
    commonRank: row.common_rank ?? null,
    dish: dishOf(row),
    photo: row.photo ? { path: row.photo.path, source: row.photo.source, author: row.photo.author ?? null, url: row.photo.url ?? null, license: row.photo.license } : null,
    icon: row.icon ?? null,
    listVersion: row.list_version,
  }
}

/** Rreshti i serverit si rekord i ruajtur te `_catalog_updates`. */
export function toUpdate(row: CatalogServerRow): CatalogUpdate {
  return { id: row.id, listVersion: row.list_version, deleted: row.deleted_at !== null, food: decodeServerRow(row) as unknown as Record<string, unknown> }
}

/** Bashkon përditësimet mbi ushqimet e skedarëve; ato me version ≤ versionit të skedarëve hidhen. */
export function mergeCatalog(foods: CatalogFood[], updates: readonly CatalogUpdate[], filesVersion: number): CatalogFood[] {
  const fresh = updates.filter((entry) => entry.listVersion > filesVersion)
  if (fresh.length === 0) return foods
  const byId = new Map(fresh.map((entry) => [entry.id, entry]))
  const merged: CatalogFood[] = []
  for (const food of foods) {
    const entry = byId.get(food.id)
    if (!entry) merged.push(food)
    else if (!entry.deleted) merged.push(entry.food as unknown as CatalogFood)
  }
  const present = new Set(foods.map((food) => food.id))
  for (const entry of fresh) if (!entry.deleted && !present.has(entry.id)) merged.push(entry.food as unknown as CatalogFood)
  return merged
}

/** Hapi i të zakonshmeve: si `mergeCatalog`, por rreshti i përditësuar pa `common_rank` del (vjen te lista e plotë). */
export function mergeCommon(common: CatalogFood[], updates: readonly CatalogUpdate[], filesVersion: number): CatalogFood[] {
  const merged = mergeCatalog(common, updates, filesVersion)
  return merged === common ? common : merged.filter((food) => food.listVersion === undefined || food.commonRank !== null)
}
