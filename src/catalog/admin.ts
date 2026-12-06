import type { ExternalFood } from '@/nutrition/off'
import { FOOD_ICONS } from './food-icons'
import { type CatalogServerData, type CatalogServerLicense, type CatalogServerSource, PHOTO_LICENSES, type PhotoLicense } from './server-row'
import type { CatalogFood } from './types'

// Logjika e Adminit për Listën e Vrullit, pa UI (V135, V136, SPEC §0.3p): kontrolli i makrove, kontrolli i draftit
// sipas kufijve të SQL-it, makrot e pjatës nga përbërësit (si `tools/food-catalog/dishes.mjs`), ID e pjatës së re,
// drafti nga një ushqim i Listës (e kundërta e dekoduesit) ose nga USDA, shtegu dhe prerja e fotos.

export const FOOD_ID = /^[a-z0-9][a-z0-9-]{2,79}$/
const PHOTO_PATH = /^[a-z0-9][a-z0-9-]{2,79}\/[0-9]{10,16}\.(jpg|webp)$/
export const DISH_ID_PREFIX = 'vrull-dish-'

/** Prefiksi i ID-së sipas burimit (`tools/food-catalog/app-file.mjs`, ID_PREFIX). */
const ID_PREFIX: Record<CatalogServerSource, string> = {
  usda_foundation: 'usda-fdc-',
  usda_sr_legacy: 'usda-fdc-',
  usda_fndds: 'usda-fdc-',
  ciqual: 'ciqual-',
  cofid: 'cofid-',
  livsmedelsverket: 'livsmedelsverket-',
  frida: 'frida-',
  vrull_recipe: DISH_ID_PREFIX,
}

/** Kufijtë e SQL-it (`food_catalog`): kaloritë deri në 950, makrot dhe fibrat deri në 100 g për 100 g. */
export const KCAL_MAX = 950
export const MACRO_MAX = 100

const round1 = (value: number) => Math.round(value * 10) / 10

// Kontrolli i makrove

export interface MacroInput {
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
}
export interface MacroCheck {
  /** 4·P + 4·K + 9·Y. */
  computed: number
  /** Diferenca absolute me kaloritë e shkruara. */
  diff: number
  warn: boolean
}

/** Kaloritë kundrejt 4·P + 4·K + 9·Y: paralajmërim mbi 10% të vlerës së llogaritur, jo nën 20 kcal. Nuk e ndal ruajtjen. */
export function checkMacros(input: MacroInput): MacroCheck {
  const computed = round1(4 * input.proteinG + 4 * input.carbsG + 9 * input.fatG)
  const diff = round1(Math.abs(input.kcal - computed))
  const small = Math.max(input.kcal, computed) < 20
  return { computed, diff, warn: !small && diff > computed * 0.1 + 1e-9 }
}

// Kontrolli i draftit

export type IssueField = 'id' | 'sourceId' | 'nameEn' | 'nameSq' | 'nameSource' | 'rank' | 'carbsNote' | 'group' | 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'portions' | 'photo' | 'icon' | 'ingredients' | 'recipe'
export type IssueCode = 'required' | 'too_long' | 'range' | 'grams' | 'photo_source' | 'photo_license' | 'photo_path' | 'bad_id' | 'ingredients' | 'recipe_source' | 'icon'
export interface DraftIssue {
  field: IssueField
  code: IssueCode
  /** Rreshti i porcionit ose i përbërësit. */
  index?: number
}

const inRange = (value: number | null | undefined, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max

/** Gabimet që SQL-i do t'i refuzonte (lista bosh = në rregull). Kontrollohen para ruajtjes. */
export function validateDraft(id: string, data: CatalogServerData): DraftIssue[] {
  const issues: DraftIssue[] = []
  const add = (field: IssueField, code: IssueCode, index?: number) => issues.push(index === undefined ? { field, code } : { field, code, index })
  if (!FOOD_ID.test(id)) add('id', 'bad_id')
  const sourceId = data.source_id.trim()
  if (sourceId.length < 1 || sourceId.length > 80) add('sourceId', sourceId ? 'too_long' : 'required')
  const nameEn = data.name_en.trim()
  if (nameEn.length < 1) add('nameEn', 'required')
  else if (nameEn.length > 200) add('nameEn', 'too_long')
  if ((data.name_sq ?? '').length > 200) add('nameSq', 'too_long')
  if ((data.name_source ?? '').length > 300) add('nameSource', 'too_long')
  if ((data.food_group ?? '').length > 80) add('group', 'too_long')
  if (!inRange(data.kcal, 0, KCAL_MAX)) add('kcal', 'range')
  if (!inRange(data.protein_g, 0, MACRO_MAX)) add('protein', 'range')
  if (!inRange(data.carbs_g, 0, MACRO_MAX)) add('carbs', 'range')
  if (!inRange(data.fat_g, 0, MACRO_MAX)) add('fat', 'range')
  if (data.fiber_g !== null && !inRange(data.fiber_g, 0, MACRO_MAX)) add('fiber', 'range')
  data.portions.forEach((portion, index) => {
    if (portion.label_en.trim() === '') add('portions', 'required', index)
    else if (!(Number.isFinite(portion.grams) && portion.grams > 0)) add('portions', 'grams', index)
  })
  if (data.common_rank !== null && !(Number.isInteger(data.common_rank) && data.common_rank > 0)) add('rank', 'range')
  if (data.carbs_note != null && data.carbs_note !== 'computed' && data.carbs_note !== 'includes_fiber') add('carbsNote', 'range')
  if ((data.recipe_source ?? '').length > 500) add('recipe', 'too_long')
  if (data.icon !== null && !(data.icon in FOOD_ICONS)) add('icon', 'icon')
  const photo = data.photo
  if (photo) {
    const source = photo.source.trim()
    if (source.length < 1 || source.length > 120) add('photo', 'photo_source')
    else if (!(PHOTO_LICENSES as readonly string[]).includes(photo.license)) add('photo', 'photo_license')
    else if (!PHOTO_PATH.test(photo.path) || !photo.path.startsWith(`${id}/`)) add('photo', 'photo_path')
    else if ((photo.author ?? '').length > 120 || (photo.url ?? '').length > 500) add('photo', 'too_long')
  }
  if (data.source === 'vrull_recipe') {
    const ingredients = data.ingredients ?? []
    if (ingredients.length < 2) add('ingredients', 'ingredients')
    ingredients.forEach((item, index) => {
      if (!(Number.isFinite(item.grams) && item.grams > 0 && item.grams <= 5000)) add('ingredients', 'grams', index)
      else if (item.text.trim() === '' || !FOOD_ID.test(item.id)) add('ingredients', 'required', index)
    })
    // Pjata ka të paktën një porcion të përdorshëm: pa të, kërkimi nuk do të kishte çfarë të shfaqte (1–1000 g).
    if (!data.portions.some((portion) => portion.label_en.trim() !== '' && inRange(portion.grams, 1, 1000))) add('portions', 'grams')
    const recipe = data.recipe
    if (!recipe || recipe.source.label.trim() === '' || recipe.source.title.trim() === '' || !data.recipe_source) add('recipe', 'recipe_source')
  }
  return issues
}

// Pjata

export interface FoodMacros {
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number | null
}

/** Makrot e një pjate për 100 g: shuma e përbërësve pjesëtuar me peshën e gatshme (ose shumën e gramëve), një shifër pas presjes. */
export function dishMacros(
  ingredients: readonly { id: string; grams: number }[],
  lookup: (id: string) => FoodMacros | undefined,
  cookedWeightG: number | null,
): { macros: FoodMacros | null; missing: string[] } {
  const missing: string[] = []
  const sum = { grams: 0, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  for (const item of ingredients) {
    const row = lookup(item.id)
    if (!row) {
      missing.push(item.id)
      continue
    }
    const factor = item.grams / 100
    sum.grams += item.grams
    sum.kcal += row.kcal * factor
    sum.proteinG += row.proteinG * factor
    sum.carbsG += row.carbsG * factor
    sum.fatG += row.fatG * factor
    sum.fiberG += (row.fiberG ?? 0) * factor
  }
  const weight = typeof cookedWeightG === 'number' && cookedWeightG > 0 ? cookedWeightG : sum.grams
  if (missing.length > 0 || ingredients.length === 0 || weight <= 0) return { macros: null, missing }
  const per100 = (value: number) => round1((value / weight) * 100)
  return { macros: { kcal: per100(sum.kcal), proteinG: per100(sum.proteinG), carbsG: per100(sum.carbsG), fatG: per100(sum.fatG), fiberG: per100(sum.fiberG) }, missing }
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/ë/g, 'e')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** ID e pjatës së re: `vrull-dish-<slug>`, unike me -2, -3 kundrejt ID-ve që ekzistojnë. */
export function dishId(name: string, taken: ReadonlySet<string>): string {
  const room = 80 - DISH_ID_PREFIX.length
  const base = slug(name).slice(0, room).replace(/-+$/, '') || 'pjate'
  if (!taken.has(DISH_ID_PREFIX + base)) return DISH_ID_PREFIX + base
  for (let n = 2; ; n++) {
    const suffix = `-${n}`
    const candidate = DISH_ID_PREFIX + base.slice(0, room - suffix.length).replace(/-+$/, '') + suffix
    if (!taken.has(candidate)) return candidate
  }
}

/** Receta bosh e një pjate të re. */
export function newDishData(): CatalogServerData {
  return {
    source: 'vrull_recipe',
    source_id: '',
    license: 'vrull',
    name_en: '',
    name_sq: null,
    name_sq_checked: true,
    food_group: 'Albanian dishes',
    kcal: 0,
    protein_g: 0,
    carbs_g: 0,
    carbs_note: 'computed',
    fat_g: 0,
    fiber_g: 0,
    portions: [],
    ingredients: [],
    recipe_source: null,
    also_in: [],
    common_rank: 100,
    photo: null,
    icon: null,
    recipe: { source: { label: '', title: '', url: null }, estimates: [], estimate: true, readers: false, note: { sq: '', en: '' }, portion: { sq: '1 porcion', en: '1 serving' }, cooked_weight_g: null },
    deleted_at: null,
  }
}

/** Burimi i recetës si tekst i kolonës `recipe_source`. */
export const recipeSourceText = (source: { label: string; title: string }) => (source.label.trim() && source.title.trim() ? `${source.label.trim()}, ${source.title.trim()}` : null)

// Drafti nga një ushqim i Listës ose nga USDA

/** E kundërta e dekoduesit: `CatalogFood` → fushat e rreshtit të serverit (ndryshimi mban të njëjtën ID). */
export function draftFromFood(food: CatalogFood): CatalogServerData {
  const prefix = ID_PREFIX[food.source] ?? ''
  const dish = food.dish
  return {
    source: food.source,
    source_id: food.id.startsWith(prefix) ? food.id.slice(prefix.length) : food.id,
    license: (food.license === 'Vrull-recipe' ? 'vrull' : food.license) as CatalogServerLicense,
    name_en: food.nameEn,
    name_source: food.nameSource ?? null,
    name_sq: food.nameSq,
    name_sq_checked: food.nameSqChecked,
    food_group: food.group || null,
    kcal: food.kcal,
    protein_g: food.proteinG,
    carbs_g: food.carbsG,
    carbs_note: food.carbsNote ?? null,
    fat_g: food.fatG,
    fiber_g: food.fiberG,
    portions: food.portions.map((portion) => ({ label_en: portion.label, label_sq: portion.labelSq ?? null, grams: portion.grams })),
    ingredients: dish ? dish.ingredients.map((item) => ({ text: item.text, grams: item.grams, id: item.id })) : null,
    recipe_source: dish ? recipeSourceText(dish.source) : null,
    also_in: food.alsoIn,
    common_rank: food.commonRank,
    photo: food.photo ? { path: food.photo.path, source: food.photo.source, author: food.photo.author, url: food.photo.url, license: food.photo.license as PhotoLicense } : null,
    icon: food.icon ?? null,
    recipe: dish ? { source: dish.source, estimates: dish.estimates, estimate: dish.estimate, readers: dish.readers, note: dish.note, portion: dish.portion, cooked_weight_g: null } : null,
    deleted_at: null,
  }
}

/** Një ushqim i USDA-s si draft: Foundation → `usda_foundation`, SR Legacy → `usda_sr_legacy`; lloj tjetër nuk hyn te Lista. */
export function draftFromUsda(food: ExternalFood): { id: string; data: CatalogServerData } | null {
  if (food.usdaType !== 'foundation' && food.usdaType !== 'sr_legacy') return null
  // Karbohidratet e USDA janë "by difference", me fibrat brenda; Lista i mban pa fibrat (V61).
  const known = food.fiberG !== null
  return {
    id: `usda-fdc-${food.sourceId}`,
    data: {
      source: food.usdaType === 'foundation' ? 'usda_foundation' : 'usda_sr_legacy',
      source_id: food.sourceId,
      license: 'CC0-1.0',
      name_en: food.name,
      name_sq: null,
      name_sq_checked: false,
      food_group: null,
      kcal: food.kcal,
      protein_g: food.proteinG,
      carbs_g: known ? round1(Math.max(0, food.carbsG - (food.fiberG ?? 0))) : food.carbsG,
      carbs_note: known ? 'computed' : 'includes_fiber',
      fat_g: food.fatG,
      fiber_g: food.fiberG,
      portions: food.servingG ? [{ label_en: food.servingLabel ?? '1 serving', label_sq: null, grams: food.servingG }] : [],
      ingredients: null,
      recipe_source: null,
      also_in: [],
      common_rank: null,
      photo: null,
      icon: null,
      recipe: null,
      deleted_at: null,
    },
  }
}

// Fotoja

/** Shtegu te kova `food-photos`: `<id>/<ms>.jpg` (13 shifra). */
export const photoPath = (id: string, now: number) => `${id}/${now}.jpg`

/** Prerja 4:3 horizontale në qendër (gjerësia : lartësia = 4 : 3), në pikselat e burimit; një foto vertikale pritet sipër dhe poshtë. */
export function crop43(width: number, height: number): { x: number; y: number; width: number; height: number } {
  const w = width * 3 > height * 4 ? Math.round((height * 4) / 3) : width
  const h = width * 3 > height * 4 ? height : Math.round((width * 3) / 4)
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h }
}

/** Madhësia e fundit të pasi të kufizohet ana e gjatë (1 200 px). */
export const PHOTO_LONG_SIDE = 1200
/** Kufiri i kovës: 512 KB. */
export const PHOTO_MAX_BYTES = 524288
