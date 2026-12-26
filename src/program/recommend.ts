import type { Goal, Sex } from '@/nutrition/calculator'
import { type Focus, type Level, type Place, PROGRAM_TEMPLATES, type ProgramTemplate, templateById, type TemplateId, templateSummary } from './templates'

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
  /** Niveli i programit më të lartë që përdoruesi ka mbaruar: nën të nuk propozohet asgjë (V185, V215). */
  floor?: Level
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

/** Shabllonet e tjera, nga më i afërti. Renditja e qëndrueshme mban radhën e PROGRAM_TEMPLATES kur largësia është e njëjtë. */
const byDistance = (input: RecommendInput, except: TemplateId) =>
  PROGRAM_TEMPLATES.filter((template) => template.id !== except)
    .map((template) => ({ id: template.id, distance: distance(template, input) }))
    .sort((a, b) => a.distance - b.distance)

export function recommend(input: RecommendInput): Recommendation {
  const id = pick(input)
  const [first, second] = byDistance(input, id)
  return { id, alternatives: [first.id, second.id] }
}

/** Programi i vetëm për në shtëpi është nën nivelin e përdoruesit: faqja e thotë dhe nuk ofron programe palestre (V224c). */
export function onlyHomeBelow(level: Level): boolean {
  const home = PROGRAM_TEMPLATES.filter((template) => template.place === 'home')
  return home.length === 1 && LEVELS.indexOf(home[0].level) < LEVELS.indexOf(level)
}

/**
 * Deri në dy programe pas atij që mbaroi (V185): kurrë vetë ai dhe kurrë nën nivelin e tij. Kush u regjistrua si
 * fillestar dhe mbaroi një program mesatar vlen si mesatar. Një program me theks poshtë propozohet vetëm për gratë.
 */
export function nextAfter(input: RecommendInput, finished: TemplateId | null): TemplateId[] {
  const done = Math.max(finished ? LEVELS.indexOf(templateById(finished).level) : 0, input.floor ? LEVELS.indexOf(input.floor) : 0)
  const raised = { ...input, level: LEVELS[Math.max(LEVELS.indexOf(input.level), done)] }
  const first = pick(raised)
  return [first, ...byDistance(raised, first).map((entry) => entry.id)]
    .filter((id) => {
      const template = templateById(id)
      return id !== finished && LEVELS.indexOf(template.level) >= done && (template.focus !== 'lower' || input.sex === 'female')
    })
    .slice(0, 2)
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

/** Hapësirat mes ditëve në javë, që nga njëra te tjetra, edhe nga e fundit te e para e javës tjetër. */
const gaps = (days: readonly number[]) => days.map((day, index) => (index + 1 < days.length ? days[index + 1] : days[0] + 7) - day)

/** Nënbashkësitë me `count` ditë, të renditura nga ditët më të hershme. */
const subsets = (days: readonly number[], count: number): number[][] =>
  count === 0 ? [[]] : days.flatMap((day, index) => subsets(days.slice(index + 1), count - 1).map((rest) => [day, ...rest]))

/**
 * Nga ditët e zgjedhura, ato me hapësirën më të vogël sa më të madhe; pastaj hapësirat më të njëtrajtshme (shuma e
 * katrorëve më e vogël, sepse shuma e vetë hapësirave është gjithnjë 7); pastaj ditët më të hershme (V224a).
 */
const spread = (days: readonly number[], count: number): number[] => best(subsets(days, count))

/** E para nga zgjedhjet me hapësirën më të madhe, pastaj me hapësirat më të njëtrajtshme. */
function best(sets: number[][]): number[] {
  const scored = sets.map((set) => ({ set, min: Math.min(...gaps(set)), uneven: gaps(set).reduce((sum, gap) => sum + gap * gap, 0) }))
  return scored.sort((a, b) => b.min - a.min || a.uneven - b.uneven)[0].set
}

/** Full body me dy ditë rresht kur modeli s'ka: merren ditët e modelit. */
function rested(days: number[], count: number, sameMuscles: boolean): number[] {
  const apart = (set: readonly number[]) => Math.min(...gaps(set)) > 1
  const pattern = PATTERNS[count]
  return sameMuscles && !apart(days) && pattern && apart(pattern) ? [...pattern] : days
}

/**
 * Ditët e stërvitjes për një program me `count` ditë (V102, V103, V224a): të zgjedhurat kur numri përputhet;
 * kur janë më shumë, ato më të shpërndara; kur janë më pak, shtohen ditët e modelit. `sameMuscles` (full body):
 * kur janë më pak, shtohen ato që lënë hapësirën më të madhe; kur çdo zgjedhje lë dy ditë rresht dhe modeli jo,
 * merren ditët e modelit.
 */
export function fitDays(chosen: readonly number[], count: number, sameMuscles = false): number[] {
  const sorted = [...new Set(chosen)].sort((a, b) => a - b)
  if (sorted.length === count) return sorted
  if (sorted.length > count) return rested(spread(sorted, count), count, sameMuscles)
  if (sameMuscles) {
    // Çdo mënyrë për t'i plotësuar të zgjedhurat; nga njësoj të mirat, ajo me ditët e shtuara më të hershme.
    const free = PATTERNS[7].filter((day) => !sorted.includes(day))
    const filled = subsets(free, count - sorted.length).map((added) => [...sorted, ...added].sort((a, b) => a - b))
    return rested(best(filled), count, true)
  }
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
