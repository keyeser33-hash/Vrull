// Lista e Vrullit në telefon (V59, V61, SPEC §0.3h): rreshti i dekoduar që përdor kërkimi. Skedari i app-it
// (`data/foods-*.json`) vjen nga `tools/food-catalog/app-file.mjs`; vlerat janë për 100 g pjesë të ngrënshme.

export const CATALOG_SOURCES = ['usda_foundation', 'usda_sr_legacy', 'usda_fndds', 'ciqual', 'cofid', 'livsmedelsverket', 'vrull_recipe'] as const
export type CatalogSource = (typeof CATALOG_SOURCES)[number]

/** Një porcion i burimit ("1 large" · 50 g); etiketa mbetet siç e ka burimi (anglisht). */
export interface CatalogPortion {
  label: string
  grams: number
  /** Etiketa shqip që vendosi Admini (V135); pa të, `portion-sq.ts` e përkthen. */
  labelSq?: string | null
}

/** Fotoja e pjatës (V136): shtegu te kova `food-photos` dhe kreditimi. */
export interface CatalogFoodPhoto {
  path: string
  source: string
  author: string | null
  url: string | null
  /** `own` | `CC0-1.0` | `CC-BY-4.0` | `CC-BY-SA-4.0`. */
  license: string
}

/**
 * Receta e një pjate shqiptare (V65): përbërësit si te burimi me gramët dhe ID e Listës, burimi me lidhje, çfarë është vlerësim.
 * Makrot e rreshtit janë llogaritur nga përbërësit (`tools/food-catalog/dishes.mjs`).
 */
export interface CatalogDish {
  /** Përbërësit si i thotë burimi ("500 gr miell"), me gramët e pjesës së ngrënshme dhe ID e rreshtit të Listës. */
  ingredients: { text: string; grams: number; id: string }[]
  source: { label: string; title: string; url: string | null }
  /** Çfarë është vlerësuar nga Vrulli (vaji, uji, porcioni); tekst shqip, siç e shkruan receta. */
  estimates: string[]
  /** true kur pesha e gatshme mungon ose ka vlerësime: app-i e tregon "vlerësim". */
  estimate: boolean
  /** true kur burimi është recetë e lexuesve (flija, V65). */
  readers: boolean
  note: { sq: string; en: string }
  /** Etiketa e porcionit në të dy gjuhët ("1 copë", "1 porcion"). */
  portion: { sq: string; en: string }
}

export interface CatalogFood {
  /** ID e qëndrueshme: "usda-fdc-171287", "ciqual-22000". */
  id: string
  nameEn: string
  /** Emri shqip; null kur ushqimi nuk është i zakonshëm (pa përkthim). */
  nameSq: string | null
  /** false = përkthim i pakontrolluar: emri anglisht del krahas (SPEC §0.3h). */
  nameSqChecked: boolean
  group: string
  source: CatalogSource
  license: string
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number | null
  portions: CatalogPortion[]
  /** ID të burimeve të tjera ku del i njëjti ushqim ("edhe te"). */
  alsoIn: string[]
  /** 1 = më i zakonshmi; null jashtë të zakonshmeve. */
  commonRank: number | null
  /** Receta kur rreshti është pjatë shqiptare (burimi `vrull_recipe`); null për çdo ushqim tjetër. */
  dish: CatalogDish | null
  /** Fotoja e pjatës nga Admini (V136); mungon te skedarët. */
  photo?: CatalogFoodPhoto | null
  /** Ikona që zgjodhi Admini (çelësi i `FOOD_ICONS`); mungon = rregullat e `food-icon-map.ts`. */
  icon?: string | null
  /** Emri në gjuhën e burimit (frëngjisht, suedisht…), kur ndryshon nga anglishtja; vetëm te rreshtat e serverit, që drafti ta ruajë. */
  nameSource?: string | null
  /** Shënimi i karbohidrateve të burimit (`computed` | `includes_fiber`); vetëm te rreshtat e serverit, që drafti ta ruajë. */
  carbsNote?: 'computed' | 'includes_fiber' | null
  /** Versioni i listës ku u publikua (V134); mungon te rreshtat e skedarëve (versioni 1). */
  listVersion?: number
}

/** Kokët e skedarit (të përbashkëta për çdo pjesë) që duhen për të dekoduar rreshtat e ruajtur te Dexie. */
export interface CatalogHeader {
  version: number
  sources: string[]
  licenses: string[]
  idPrefixes: string[]
  groups: string[]
  fields: string[]
  /** Shenja e emrave shqip të pjesës tjetër (V257); mungon te të zakonshmet dhe te një kokë e ruajtur më parë. */
  names?: string
}

/** Një skedar i app-it siç është te disku: kokët, numri dhe rreshtat e ngjeshur. */
export interface CatalogFile extends CatalogHeader {
  part: 'common' | 'rest'
  count: number
  rows: unknown[][]
}

/** Numrat dhe madhësitë e ndërtimit (`data/foods-meta.json`). */
export interface CatalogMeta {
  version: number
  total: number
  common: { count: number; bytes: number; gzipBytes: number }
  rest: { count: number; bytes: number; gzipBytes: number }
  bySource: Record<CatalogSource, number>
  /** Versioni i të dhënave të çdo burimi (p.sh. "2018-04"), nga summary.json i ndërtimit. */
  sourceVersions: Partial<Record<CatalogSource, string>>
  /** Emrat shqip jashtë të zakonshmeve (V257): shenja e tyre dhe sa janë. */
  names?: { mark: string; count: number }
}
