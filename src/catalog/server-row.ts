// Rreshti i `food_catalog` në Supabase (V134, SPEC §0.3p; migrimet 20261115120000_food_catalog.sql dhe
// 20261211090000_catalog_admin.sql): kolonat që telefoni lexon në sinkronizim dhe që Admini i shkruan si draft
// (`food_catalog_drafts.data`, pa `id`, `status`, `list_version`, `updated_at`). Emrat janë ata të SQL-it.

/** Burimet që pranon SQL-i (`food_catalog.source`). */
export type CatalogServerSource =
  | 'usda_foundation'
  | 'usda_sr_legacy'
  | 'usda_fndds'
  | 'ciqual'
  | 'cofid'
  | 'livsmedelsverket'
  | 'frida'
  | 'vrull_recipe'

/** Licencat e rreshtit (`food_catalog.license`); `vrull` = recetë e Vrullit (te skedarët: `Vrull-recipe`). */
export type CatalogServerLicense = 'CC0-1.0' | 'etalab-2.0' | 'OGL-3.0' | 'CC-BY-4.0' | 'vrull'

/** Licencat e fotos së pjatës (V136); `own` = e bërë nga Admini për Vrullin. */
export const PHOTO_LICENSES = ['own', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'] as const
export type PhotoLicense = (typeof PHOTO_LICENSES)[number]

export interface CatalogServerPhoto {
  /** `<id e ushqimit>/<koha në ms>.jpg` te kova `food-photos`. */
  path: string
  /** Burimi që shfaqet ("Vrull", "Wikimedia Commons"), 1–120 shenja. */
  source: string
  author?: string | null
  url?: string | null
  license: PhotoLicense
}

export interface CatalogServerPortion {
  label_en: string
  label_sq: string | null
  grams: number
}

export interface CatalogServerIngredient {
  /** Si e thotë receta ("500 gr miell"). */
  text: string
  /** Gramët e pjesës së ngrënshme. */
  grams: number
  /** ID e rreshtit të Listës ("usda-fdc-168936"). */
  id: string
}

/** Pjesa tjetër e recetës së pjatës (CatalogDish pa përbërësit), plus pesha e gatshme. */
export interface CatalogServerRecipe {
  source: { label: string; title: string; url: string | null }
  estimates: string[]
  estimate: boolean
  readers: boolean
  note: { sq: string; en: string }
  portion: { sq: string; en: string }
  /** Pesha e pjatës së gatshme; null = shuma e gramëve të përbërësve. */
  cooked_weight_g: number | null
}

/** Fushat e rreshtit pa ato që vendos serveri në publikim. Këto ruhen te `food_catalog_drafts.data`. */
export interface CatalogServerData {
  source: CatalogServerSource
  source_id: string
  license: CatalogServerLicense
  name_en: string
  name_source?: string | null
  name_sq: string | null
  name_sq_checked: boolean
  food_group: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  carbs_note?: 'computed' | 'includes_fiber' | null
  fat_g: number
  fiber_g: number | null
  portions: CatalogServerPortion[]
  ingredients: CatalogServerIngredient[] | null
  recipe_source: string | null
  also_in: string[]
  common_rank: number | null
  photo: CatalogServerPhoto | null
  icon: string | null
  recipe: CatalogServerRecipe | null
  /** ISO; jo null = Admini e hoqi nga lista. */
  deleted_at: string | null
}

/** Rreshti i publikuar siç e lexon telefoni. */
export interface CatalogServerRow extends CatalogServerData {
  id: string
  status: 'publikuar'
  list_version: number
  updated_at: string
}

/** Kolonat që telefoni zgjedh me emër (jo `select('*')`). */
export const CATALOG_SERVER_COLUMNS =
  'id, source, source_id, license, name_en, name_source, name_sq, name_sq_checked, food_group, kcal, protein_g, carbs_g, carbs_note, fat_g, fiber_g, portions, ingredients, recipe_source, also_in, common_rank, photo, icon, recipe, deleted_at, status, list_version, updated_at'

/** Një draft i Adminit (`food_catalog_drafts`). */
export interface CatalogDraftRow {
  id: string
  data: CatalogServerData
  status: 'draft' | 'gati'
  created_at: string
  updated_at: string
}
