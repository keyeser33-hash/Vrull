import type { Sex } from '@/nutrition/calculator'
import { LEVELS, nextAfter, PLACES, type Recommendation, recommend, type RecommendInput, TRAINING_GOALS, type TrainingProfile } from '@/program/recommend'
import { templateById, type TemplateId } from '@/program/templates'
import { rowTemplate } from './program-editor'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Profili i stërvitjes (V102): niveli, qëllimi dhe vendi jetojnë te `user_settings.reminders` (jsonb,
// çelësi `training_profile`), si `targets_source`: sinkronizohen pa migrim dhe ruajtja e rikujtuesve i
// ruan. Gjinia është te kolona `user_settings.sex` (V32), e përbashkët me objektivat e ushqimit.

const KEY = 'training_profile'

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null => (values.includes(value as T) ? (value as T) : null)

function parse(raw: unknown): TrainingProfile | null {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[KEY] : null
  if (!value || typeof value !== 'object') return null
  const { level, goal, place } = value as Record<string, unknown>
  const parsed = { level: oneOf(LEVELS, level), goal: oneOf(TRAINING_GOALS, goal), place: oneOf(PLACES, place) }
  return parsed.level && parsed.goal && parsed.place ? { level: parsed.level, goal: parsed.goal, place: parsed.place } : null
}

/** Profili i ruajtur, ose null para hapit 4 (llogaritë e vjetra) ose me vlera të panjohura. */
export async function readTrainingProfile(store: LocalStore): Promise<TrainingProfile | null> {
  return parse((await settingsRow(store))?.reminders)
}

/** Ruan nivelin, qëllimin dhe vendin; vlen vetëm pasi rreshti i cilësimeve ekziston (pas hapave të parë). */
export async function saveTrainingProfile(store: LocalStore, profile: TrainingProfile) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', { [KEY]: { level: profile.level, goal: profile.goal, place: profile.place } })
}

/** Gjinia e hapit 1 (V102): vetëm kolona, pa i ndezur objektivat personale (`targets_from` mbetet). */
export async function saveSex(store: LocalStore, sex: Sex) {
  const row = await settingsRow(store)
  if (!row || row.sex === sex) return
  await store.put('user_settings', { id: row.id, sex })
}

/**
 * Shabllonet e programeve të mbaruara (`completed_at`, ose me një xhiro të mbyllur), dhe ai i mbaruar së fundi, edhe
 * pasi nis një program tjetër.
 */
async function finishedTemplates(store: LocalStore): Promise<{ all: TemplateId[]; last: TemplateId | null }> {
  const [programs, states] = await Promise.all([store.all('programs'), store.all('program_state')])
  const all: TemplateId[] = []
  let last: { template: TemplateId; at: string } | null = null
  for (const state of states) {
    if (!state.completed_at && Number(state.run ?? 1) <= 1) continue
    const program = programs.find((row) => row.id === state.program_id)
    const template = program ? rowTemplate(program) : null
    if (!template) continue
    all.push(template)
    const at = state.completed_at ? String(state.completed_at) : ''
    if (at && (!last || at > last.at)) last = { template, at }
  }
  return { all, last: last?.template ?? null }
}

/** Ajo që duhet për të rekomanduar një program; null pa profil stërvitjeje. Niveli ngrihet te ai i mbaruar (V215). */
export async function recommendInput(store: LocalStore): Promise<RecommendInput | null> {
  const row = await settingsRow(store)
  const profile = parse(row?.reminders)
  if (!row || !profile) return null
  const days = Array.isArray(row.training_days) ? row.training_days.length : 4
  const sex = row.sex === 'male' || row.sex === 'female' ? row.sex : null
  const done = (await finishedTemplates(store)).all.map((id) => LEVELS.indexOf(templateById(id).level))
  if (!done.length) return { ...profile, sex, days }
  const floor = LEVELS[Math.max(...done)]
  return { ...profile, level: LEVELS[Math.max(LEVELS.indexOf(profile.level), ...done)], sex, days, floor }
}

/**
 * Rekomandimi për përdoruesin (Programet "Për ty", Cilësimet): null pa profil stërvitjeje. Si te rezultati i programit
 * (`nextAfter`, V185): kurrë nën nivelin e mbaruar dhe kurrë programi që sapo mbaroi.
 */
export async function recommendationFor(store: LocalStore): Promise<Recommendation | null> {
  const input = await recommendInput(store)
  if (!input) return null
  const base = recommend(input)
  if (!input.floor) return base
  const finished = (await finishedTemplates(store)).last
  if (base.id !== finished && LEVELS.indexOf(templateById(base.id).level) >= LEVELS.indexOf(input.floor)) return base
  const [next] = nextAfter(input, finished)
  if (!next) return base
  const [first, second] = base.alternatives.map((id) => (id === next ? base.id : id))
  return { id: next, alternatives: [first, second] }
}
