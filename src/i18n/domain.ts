import { en as builderEn, sq as builderSq } from './areas/builder'
import type { Format } from './format'
import type { T } from './index'
import { JIM_FOODS, type JimFoodKey, type Portion } from '@/nutrition/jim'
import { PDF_FOODS, pdfKey } from '@/nutrition/pdf-swaps'
import { VRULL_FOODS, vrullKey } from '@/nutrition/vrull-plan'
import type { MealKey } from '@/nutrition/meals'
import { type DoseUnit, type Evidence, supplementByName } from '@/nutrition/supplements'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { isTechniqueBlock, SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { PROGRAM_TEMPLATES, type TemplateId } from '@/program/templates'
import type { Equipment, ProgramWeek } from '@/program/types'
import { freeThemes } from '@/progress/free-name'
import type { DayTheme } from '@/progress/history'

// Emrat e domenit sipas gjuhës, për çdo ekran. Emrat e blloqeve dhe të ditëve të Shortcut to Size
// ruhen shqip në bazë; anglishtja i përkthen. Shabllonet e tjera (V224f) ruhen në gjuhën e ditës kur
// u kopjuan. Te të dyja përkthehet vetëm një emër që është ende saktësisht një emër i VETË atij
// shablloni (`programs.template`): te një program i ndërtuar vetë ose nga PDF-ja "Push" dhe "Faza 1"
// mbeten siç u shkruan. Një emër që e shkroi përdoruesi, por përputhet me të shabllonit, ruhet me një
// hapësirë në fund (`typedName`): nuk përputhet më, dhe këtu hiqet para se të tregohet. Njësoj ushqimet
// e shabllonit të Jimit dhe suplementet e planit; emrat e Open Food Facts, USDA dhe të përdoruesit
// mbeten siç vijnë.

const STS: TemplateId = 'shortcut_to_size'
const STS_DAYS: string[] = SHORTCUT_TO_SIZE.program.days.map((day) => day.name)
const STS_BLOCKS: string[] = SHORTCUT_TO_SIZE.program.blocks.map((block) => block.name)
const GROUP_IDS = new Set(MUSCLE_GROUPS.map((group) => group.id))

type NameKind = 'name' | 'block' | 'day'

/** Për çdo shabllon: emrat e tij, në cilëndo gjuhë → çelësi i katalogut (`builder.template.<lloji>.*`). */
const OWN_NAMES = new Map<string, Record<NameKind, Map<string, string>>>(
  PROGRAM_TEMPLATES.map(({ id, program }) => {
    const keys = (kind: NameKind, names: string[]) =>
      new Map(
        [builderSq, builderEn].flatMap((catalog) =>
          names.flatMap((name) => {
            const key = `builder.template.${kind}.${name}`
            const value = (catalog as Record<string, unknown>)[key]
            return typeof value === 'string' ? [[value, key] as const] : []
          }),
        ),
      )
    return [id, { name: keys('name', [id]), block: keys('block', program.blocks.map((block) => block.name)), day: keys('day', program.days.map((day) => day.name)) }]
  }),
)

/** `programs.template` i programit nga vjen emri; null kur programi s'vjen nga një shabllon. */
export type Template = string | null

/** Çelësat e shablloneve nuk kanë parametra. */
const fromTemplate = (t: T, kind: NameKind, name: string, template: Template) => {
  const key = template ? OWN_NAMES.get(template)?.[kind].get(name) : undefined
  return key ? (t as unknown as (key: string) => string)(key) : name.trimEnd()
}

/** A do ta përkthenin funksionet më poshtë këtë emër te ky shabllon. */
function isTemplateName(kind: NameKind, name: string, template: Template): boolean {
  if (!template) return false
  if (template === STS && kind !== 'name' && (kind === 'day' ? STS_DAYS : STS_BLOCKS).includes(name)) return true
  return Boolean(OWN_NAMES.get(template)?.[kind].has(name))
}

/** Emri që shkroi përdoruesi, siç ruhet: me një hapësirë në fund kur përndryshe do të përkthehej. */
export function typedName(kind: NameKind, name: string, template: Template): string {
  const clean = name.trim()
  return isTemplateName(kind, clean, template) ? `${clean} ` : clean
}

/** "Bazat në shtëpi" / "Home basics"; një emër i përdoruesit (dhe "Shortcut to Size") mbetet siç është. */
export function programName(t: T, name: string, template: Template): string {
  return fromTemplate(t, 'name', name, template)
}

type MuscleKey = Extract<Parameters<T>[0], `muscle.${string}`>

/** "Gjoksi" / "Chest" nga id-ja e grupit (`src/program/muscles.ts`); id e panjohur mbetet siç është. */
export function muscleName(t: T, groupId: string): string {
  return GROUP_IDS.has(groupId) ? t(`muscle.${groupId}` as MuscleKey) : groupId
}

/** "krahë, shpatulla" / "arms, shoulders" i një stërvitjeje të lirë (V231d); null kur emri është i një dite programi. */
function freeWorkoutName(t: T, name: string | null): string | null {
  const themes = freeThemes(name)
  if (!themes) return null
  return themes.length ? themes.map((theme) => t(`free.theme.${theme}`)).join(', ') : t('free.unnamed')
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Gjoks, triceps, pulpa" / "Chest, triceps, calves"; një emër i përdoruesit mbetet siç është. */
export function programDayName(t: T, name: string | null, template: Template): string {
  if (!name) return ''
  const free = freeWorkoutName(t, name)
  if (free) return upperFirst(free)
  const index = template === STS ? STS_DAYS.indexOf(name) : -1
  return index >= 0 ? t(`plan.stsDay.${index + 1}` as 'plan.stsDay.1') : fromTemplate(t, 'day', name, template)
}

/**
 * Emri i ditës brenda një fjalie: me shkronja të vogla vetëm për ditët e Shortcut to Size, që janë lista
 * muskujsh; "Dita A" dhe emrat që shkroi përdoruesi ("Kofshët e Andit") mbeten siç janë.
 */
export function programDayNameInSentence(t: T, name: string | null, template: Template, lang: string): string {
  const free = freeWorkoutName(t, name)
  if (free) return free
  const shown = programDayName(t, name, template)
  return name && template === STS && STS_DAYS.includes(name) ? shown.toLocaleLowerCase(lang) : shown
}

/** "Java 0", "Faza 1" / "Week 0", "Phase 1"; pa bllok, "Pa program". */
export function programBlockName(t: T, name: string | null, template: Template): string {
  if (!name) return t('plan.none')
  if (template !== STS || !STS_BLOCKS.includes(name)) return fromTemplate(t, 'block', name, template)
  const week = /^Java (\d+)$/.exec(name)
  if (week) return t('plan.week', { week: Number(week[1]) })
  const phase = /^Faza (\d+)$/.exec(name)
  return phase ? t('plan.phase', { n: Number(phase[1]) }) : name
}

/** "Faza 1 · Java 2", "Java 0"; xhiro e dytë e thotë ("· Xhiro 2"). */
export function programWeekLabel(t: T, week: Omit<ProgramWeek, 'blockName'> & { blockName: string | null }, template: Template): string {
  const block = programBlockName(t, week.blockName, template)
  const label = week.blockName && week.blockWeeks > 1 ? `${block} · ${t('plan.week', { week: week.week })}` : block
  return week.run > 1 ? `${label} · ${t('plan.run', { run: week.run })}` : label
}

/**
 * Progresi i kartës së programit, nga një funksion i vetëm që etiketa dhe numëruesi të mos ndahen (V97b): Java 0 nuk
 * numërohet as te e tanishmja, as te totali ("java 1 nga 12" në Fazën 1); gjatë Javës 0 teksti thotë javën e teknikës.
 * `weekOfProgram` vjen pa Java 0 (0 gjatë saj), `total` po ashtu.
 */
export function programProgress(
  t: T,
  pointer: Omit<ProgramWeek, 'blockName'> & { blockName: string | null; weekOfProgram: number },
  total: number,
  template: Template,
): { label: string; text: string; aria: string; current: number; total: number } {
  const label = programWeekLabel(t, pointer, template)
  if (isTechniqueBlock(pointer.blockName)) {
    return { label, text: t('builder.programmes.progressTechnique'), aria: t('builder.programmes.techniqueLabel'), current: 0, total }
  }
  const current = Math.min(pointer.weekOfProgram, total)
  return { label, text: t('builder.programmes.progress', { current, total }), aria: t('builder.programmes.progressLabel', { current, total }), current, total }
}

/** "Dita e gjoksit" / "Chest day": tema e ditës nga muskuli kryesor i ushtrimit të parë (`dayTheme`). */
export function dayThemeName(t: T, theme: DayTheme): string {
  return t(`plan.theme.${theme}`)
}

/** "Shufër" / "Barbell". */
export function equipmentName(t: T, equipment: Equipment): string {
  return t(`equipment.${equipment}`)
}

/** "Snack paradite" / "Morning snack". */
export function mealName(t: T, meal: MealKey, plan?: readonly (MealKey | { meal: MealKey })[]): string {
  if ((meal === 'breakfast_1' || meal === 'breakfast_2') && plan) {
    const keys = plan.map((entry) => (typeof entry === 'string' ? entry : entry.meal))
    // V145 (21): pa numër kur plani ka vetëm një mëngjes.
    if (keys.filter((key) => key === 'breakfast_1' || key === 'breakfast_2').length <= 1) return t('food.meal.breakfast')
  }
  return t(`food.meal.${meal}`)
}

/**
 * Emri i një ushqimi: ai i shabllonit të Jimit (`jim:<çelësi>`, ruhet shqip) në gjuhën e app-it kur
 * emri është ende ai i planit; çdo emër tjetër siç është. Pa ushqim (i fshirë): "Ushqim" / "Food".
 */
export function foodName(t: T, food: { name: string | null; sourceId: string | null }): string {
  if (food.name === null) return t('food.unknownFood')
  const key = food.sourceId?.startsWith('jim:') ? food.sourceId.slice(4) : null
  if (key && key in JIM_FOODS && JIM_FOODS[key as JimFoodKey].name === food.name) return t(`food.jim.${key as JimFoodKey}`)
  const pdf = food.sourceId ? pdfKey(food.sourceId) : null
  if (pdf && PDF_FOODS[pdf].name === food.name) return t(`food.pdf.${pdf}`)
  const vrull = vrullKey(food.sourceId)
  if (vrull && VRULL_FOODS[vrull].name === food.name) return t(`food.vrull.${vrull}`)
  return food.name
}

/** "2 feta" / "2 slices", "½ pjepër"; gramët "227 g" me hapësirë që nuk thyhet. */
export function portionText(t: T, fmt: Format, portion: Portion): string {
  if (portion.unit === 'gram') return fmt.unit(portion.count, 'g')
  return t(`food.portion.${portion.unit}`, { count: portion.count })
}

/** Një emër brenda fjalisë ("me pluhur proteine, ZMA"): me shkronjë të vogël, përveç shkurtimeve (BCAA, ZMA). */
const MISSED_NO = {
  1: 'today.missed.no.1',
  2: 'today.missed.no.2',
  3: 'today.missed.no.3',
  4: 'today.missed.no.4',
  5: 'today.missed.no.5',
  6: 'today.missed.no.6',
  7: 'today.missed.no.7',
} as const

/** "Jo, të enjten" (dita ISO e stërvitjes së radhës), ose "Jo, më vonë" pa të (V38). */
export function missedNo(t: T, weekday: number | null): string {
  const key = weekday === null ? undefined : MISSED_NO[weekday as keyof typeof MISSED_NO]
  return key ? t(key) : t('today.missed.no')
}

/** Emri i ditës brenda një fjalie: "e hënë" në shqip, "Monday" në anglisht (1 = e hënë, ISO). */
export function weekdayInSentence(t: T, lang: string, weekday: number): string {
  const name = t(`day.${weekday}` as 'day.1')
  return lang === 'en' ? name : name.toLocaleLowerCase(lang)
}

export function nameInSentence(name: string, lang: string): string {
  // Shkurtimet ("ZMA") dhe emrat e markave me shkronjë të madhe në mes ("Clif Bar") mbeten siç janë.
  return /^[\p{Lu}\d-]{2,}$/u.test(name) || /\s\p{Lu}/u.test(name) ? name : name.toLocaleLowerCase(lang)
}

/** "Kreatinë" / "Creatine" për suplementet e planit; një emër tjetër siç është. */
export function supplementName(t: T, name: string): string {
  const known = supplementByName(name)
  return known ? t(`food.supplementName.${known.key}`) : name
}

/**
 * Doza në gjuhën e app-it: ajo e planit ("1.5–5 g"), ajo që përdoruesi shkroi si tekst, ose (V39, suplementet
 * e tij) sasia me njësinë ("1 lugë").
 */
export function supplementDose(t: T, name: string, doseText: string, dose?: { amount: number; unit: DoseUnit; fmt: Format }): string {
  const known = supplementByName(name)
  if (known && known.doseText === doseText) return t(`food.supplementDose.${known.key}`)
  // Pluhuri i planit: "1–2 scoop" i vjetër = përmbledhja; "2 scoop" te një vakt = sasia me shumës.
  if (known?.key === 'protein' && doseText === '1–2 scoop') return t('food.supplementDose.protein')
  const scoops = known?.key === 'protein' ? /^(\d+) scoop$/.exec(doseText) : null
  if (scoops) return t('food.portion.scoop', { count: Number(scoops[1]) })
  if (doseText || !dose) return doseText
  return t('food.supplement.doseText', { amount: dose.fmt.number(dose.amount, { maxDigits: 2 }), unit: t(`food.supplement.unit.${dose.unit}`) })
}

/** Evidenca me fjalë si te tabela e §10; për një suplement tjetër, etiketa e shkurtër. */
export function supplementEvidence(t: T, name: string, evidence: Evidence): string {
  const known = supplementByName(name)
  return known ? t(`food.supplementEvidence.${known.key}`) : t(`food.evidence.${evidence}`)
}
