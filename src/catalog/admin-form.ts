import { type FoodMacros, recipeSourceText } from './admin'
import type { CatalogServerData, PhotoLicense } from './server-row'

// Forma e redaktorit të Adminit (V135): fushat si tekst (siç i shkruan Admini) dhe kthimi te rreshti i serverit.
// Logjikë e pastër; ekrani te `routes/admin-food.tsx`.

export interface PortionForm {
  en: string
  sq: string
  grams: string
}
export interface IngredientForm {
  text: string
  grams: string
  id: string
}
export interface PhotoForm {
  path: string
  source: string
  author: string
  url: string
  license: PhotoLicense | ''
}
export interface FormState {
  nameEn: string
  nameSq: string
  checked: boolean
  group: string
  kcal: string
  protein: string
  carbs: string
  fat: string
  fiber: string
  portions: PortionForm[]
  icon: string | null
  photo: PhotoForm | null
  deletedAt: string | null
  ingredients: IngredientForm[]
  cooked: string
  sourceLabel: string
  sourceTitle: string
  sourceUrl: string
  noteSq: string
  noteEn: string
  portionSq: string
  portionEn: string
  estimates: string
  estimate: boolean
  readers: boolean
}

/** "12,5" ose "12.5" → 12.5; bosh → NaN (që kontrolli i kufijve e kapë). */
export const parseNumber = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.trim().replace(',', '.')))
const show = (value: number | null) => (value === null || Number.isNaN(value) ? '' : String(value))

export function formFromData(data: CatalogServerData): FormState {
  const recipe = data.recipe
  return {
    nameEn: data.name_en,
    nameSq: data.name_sq ?? '',
    checked: data.name_sq_checked,
    group: data.food_group ?? '',
    kcal: show(data.kcal),
    protein: show(data.protein_g),
    carbs: show(data.carbs_g),
    fat: show(data.fat_g),
    fiber: show(data.fiber_g),
    portions: data.portions.map((portion) => ({ en: portion.label_en, sq: portion.label_sq ?? '', grams: show(portion.grams) })),
    icon: data.icon,
    photo: data.photo ? { path: data.photo.path, source: data.photo.source, author: data.photo.author ?? '', url: data.photo.url ?? '', license: data.photo.license } : null,
    deletedAt: data.deleted_at,
    ingredients: (data.ingredients ?? []).map((item) => ({ text: item.text, grams: show(item.grams), id: item.id })),
    cooked: show(recipe?.cooked_weight_g ?? null),
    sourceLabel: recipe?.source.label ?? '',
    sourceTitle: recipe?.source.title ?? '',
    sourceUrl: recipe?.source.url ?? '',
    noteSq: recipe?.note.sq ?? '',
    noteEn: recipe?.note.en ?? '',
    portionSq: recipe?.portion.sq ?? '',
    portionEn: recipe?.portion.en ?? '',
    estimates: (recipe?.estimates ?? []).join('\n'),
    estimate: recipe?.estimate ?? true,
    readers: recipe?.readers ?? false,
  }
}

const blank = (text: string) => (text.trim() === '' ? null : text.trim())

/**
 * Forma → rreshti i draftit mbi `base` (burimi, source_id, licenca, "edhe te", radha mbeten). Te pjata makrot vijnë nga
 * përbërësit (`macros`) kur ndryshuan; përndryshe mbeten ato të ruajtura.
 */
export function dataFromForm(form: FormState, base: CatalogServerData, sourceId: string, macros: FoodMacros | null): CatalogServerData {
  const dish = base.source === 'vrull_recipe'
  const recipe = dish
    ? {
        source: { label: form.sourceLabel.trim(), title: form.sourceTitle.trim(), url: blank(form.sourceUrl) },
        estimates: form.estimates.split('\n').map((line) => line.trim()).filter(Boolean),
        estimate: form.estimate,
        readers: form.readers,
        note: { sq: form.noteSq.trim(), en: form.noteEn.trim() },
        portion: { sq: form.portionSq.trim(), en: form.portionEn.trim() },
        cooked_weight_g: form.cooked.trim() === '' ? null : parseNumber(form.cooked),
      }
    : base.recipe
  return {
    ...base,
    source_id: sourceId,
    name_en: form.nameEn.trim(),
    name_sq: blank(form.nameSq),
    name_sq_checked: form.checked,
    food_group: blank(form.group),
    kcal: macros ? macros.kcal : parseNumber(form.kcal),
    protein_g: macros ? macros.proteinG : parseNumber(form.protein),
    carbs_g: macros ? macros.carbsG : parseNumber(form.carbs),
    fat_g: macros ? macros.fatG : parseNumber(form.fat),
    fiber_g: macros ? macros.fiberG : form.fiber.trim() === '' ? null : parseNumber(form.fiber),
    portions: form.portions.map((portion) => ({ label_en: portion.en.trim(), label_sq: blank(portion.sq), grams: parseNumber(portion.grams) })),
    icon: form.icon,
    photo: form.photo
      ? { path: form.photo.path, source: form.photo.source.trim(), author: blank(form.photo.author), url: blank(form.photo.url), license: form.photo.license as PhotoLicense }
      : null,
    deleted_at: form.deletedAt,
    ingredients: dish ? form.ingredients.map((item) => ({ text: item.text.trim(), grams: parseNumber(item.grams), id: item.id })) : base.ingredients,
    recipe,
    recipe_source: dish && recipe ? recipeSourceText(recipe.source) : base.recipe_source,
  }
}

/** A ndryshuan përbërësit ose pesha e gatshme kundrejt formës fillestare (atëherë makrot rillogariten). */
export const recipeTouched = (form: FormState, initial: FormState) =>
  form.cooked !== initial.cooked || JSON.stringify(form.ingredients) !== JSON.stringify(initial.ingredients)
