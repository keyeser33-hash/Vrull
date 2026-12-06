import type { Goal, Sex } from '@/nutrition/calculator'
import { type Focus, type Level, type Place, PROGRAM_TEMPLATES, type ProgramTemplate, type TemplateId, templateSummary } from './templates'

// Rekomandimi i programit (V102: hapi 7 i hapave të parë, "Për ty" te Programet, Cilësimet › Stërvitja
// ime), logjikë pa UI. Rregullat janë ato të kanavacës së Valës 1, me Push/Pull/Legs mesatar vetëm me 6
// ditë (V101). Alternativat janë dy shabllonet më të afërta sipas vendit, nivelit, ditëve dhe theksit.

/** Qëllimi kryesor i stërvitjes (hapi 4). */
export type TrainingGoal = 'mass' | 'strength' | 'fitness' | 'fat_loss'

export const LEVELS: readonly Level[] = ['beginner', 'intermediate', 'advanced']
export const TRAINING_GOALS: readonly TrainingGoal[] = ['mass', 'strength', 'fitness', 'fat_loss']
export const PLACES: readonly Place[] = ['gym', 'home']

/** Niveli, qëllimi dhe vendi i përdoruesit (`user_settings.reminders.training_profile`). */
export interface TrainingProfile {
  level: Level
  goal: TrainingGoal
  place: Place
}

export interface RecommendInput extends TrainingProfile {
  sex: Sex | null
  /** Ditët e stërvitjes në javë (hapi 2). */
  days: number
}

export interface Recommendation {
  id: TemplateId
  alternatives: [TemplateId, TemplateId]
}

function pick({ sex, level, goal, place, days }: RecommendInput): TemplateId {
  const female = sex === 'female'
  if (place === 'home') return 'home_basics_3'
  if (level === 'beginner') return female ? 'full_body_glutes_3' : 'full_body_3'
  if (level === 'intermediate') {
    if (days <= 3) return female ? 'full_body_glutes_3' : 'full_body_3'
    if (days === 4) return female ? 'upper_lower_glutes_4' : sex === 'male' && goal === 'mass' ? 'shortcut_to_size' : 'upper_lower_4'
    return 'ppl_6'
  }
  if (days <= 3) return female ? 'upper_lower_glutes_4' : 'upper_lower_4'
  if (goal === 'strength') return 'powerbuilding_5'
  if (days <= 5) return female ? 'glutes_legs_5' : 'powerbuilding_5'
  return 'ppl_periodized_6'
}

/** Sa larg është një shabllon nga përdoruesi: vendi peshon më shumë se niveli, niveli më shumë se ditët. */
function distance(template: ProgramTemplate, input: RecommendInput): number {
  const focus: Focus = input.sex === 'female' ? 'lower' : 'balanced'
  return (
    3 * Math.abs(LEVELS.indexOf(template.level) - LEVELS.indexOf(input.level)) +
    Math.abs(templateSummary(template).days - input.days) +
    (template.place === input.place ? 0 : 4) +
    (template.focus === focus ? 0 : 3)
  )
}

export function recommend(input: RecommendInput): Recommendation {
  const id = pick(input)
  // Renditja e qëndrueshme (Array.sort) mban radhën e PROGRAM_TEMPLATES kur largësia është e njëjtë.
  const [first, second] = PROGRAM_TEMPLATES.filter((template) => template.id !== id)
    .map((template) => ({ id: template.id, distance: distance(template, input) }))
    .sort((a, b) => a.distance - b.distance)
  return { id, alternatives: [first.id, second.id] }
}

/** Ditët e javës (ISO, 1 = e hënë) për çdo numër stërvitjesh. */
const PATTERNS: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [1, 2, 3, 4, 5, 6, 7],
}

/**
 * Ditët e stërvitjes për një program me `count` ditë (V102, V103): të zgjedhurat kur numri përputhet;
 * kur janë më shumë, ato më të shpërndara; kur janë më pak, shtohen ditët e modelit.
 */
export function fitDays(chosen: readonly number[], count: number): number[] {
  const sorted = [...new Set(chosen)].sort((a, b) => a - b)
  if (sorted.length === count) return sorted
  if (sorted.length > count) return Array.from({ length: count }, (_, index) => sorted[Math.floor((index * sorted.length) / count)])
  const result = new Set(sorted)
  for (const day of [...(PATTERNS[count] ?? []), 1, 2, 3, 4, 5, 6, 7]) {
    if (result.size >= count) break
    result.add(day)
  }
  return [...result].sort((a, b) => a - b)
}

/** Qëllimi i ushqimit që parazgjedh hapi 5 nga qëllimi i stërvitjes (V102). */
export function nutritionGoal(goal: TrainingGoal): Goal {
  if (goal === 'mass') return 'gain'
  if (goal === 'fat_loss') return 'lose'
  return 'maintain'
}
