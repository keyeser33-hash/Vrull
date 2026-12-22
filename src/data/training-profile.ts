import type { Sex } from '@/nutrition/calculator'
import { LEVELS, PLACES, type Recommendation, recommend, TRAINING_GOALS, type TrainingProfile } from '@/program/recommend'
import type { Level } from '@/program/templates'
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
  const reminders = row.reminders && typeof row.reminders === 'object' ? (row.reminders as Record<string, unknown>) : {}
  await store.put('user_settings', { id: row.id, reminders: { ...reminders, [KEY]: { level: profile.level, goal: profile.goal, place: profile.place } } })
}

/** Gjinia e hapit 1 (V102): vetëm kolona, pa i ndezur objektivat personale (`targets_from` mbetet). */
export async function saveSex(store: LocalStore, sex: Sex) {
  const row = await settingsRow(store)
  if (!row || row.sex === sex) return
  await store.put('user_settings', { id: row.id, sex })
}

/**
 * Rekomandimi për përdoruesin (Programet "Për ty", Cilësimet): null pa profil stërvitjeje. `atLeast` e ngre nivelin e
 * profilit, që pas një programi mesatar të mos propozohet një për fillestarë (V185).
 */
export async function recommendationFor(store: LocalStore, atLeast?: Level): Promise<Recommendation | null> {
  const row = await settingsRow(store)
  const profile = parse(row?.reminders)
  if (!row || !profile) return null
  const days = Array.isArray(row.training_days) ? row.training_days.length : 4
  const sex = row.sex === 'male' || row.sex === 'female' ? row.sex : null
  const level = LEVELS[Math.max(LEVELS.indexOf(profile.level), atLeast ? LEVELS.indexOf(atLeast) : 0)]
  return recommend({ ...profile, level, sex, days })
}
