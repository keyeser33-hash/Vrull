import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Baza e Planit tim (V106): 'vrull' = Plani i Vrullit me ushqime të zakonshme këtu, 'jim' = plani i Jimit (si para
// 0.38). Jeton te `user_settings.reminders` (jsonb, çelësi `plan_base`), si `training_profile`: sinkronizohet pa
// migrim. Pa vlerë mbetet 'jim', që plani i llogarive të vjetra të mos ndryshojë vetë; hapat e parë me "Të miat"
// ruajnë 'vrull'. Vlen vetëm me objektivat personale: "Plani i Jimit" te objektivat mban gjithnjë vaktet e Jimit (V94).

export type PlanBase = 'vrull' | 'jim'

const KEY = 'plan_base'

const parse = (raw: unknown): PlanBase | null => {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[KEY] : null
  return value === 'vrull' || value === 'jim' ? value : null
}

export async function readPlanBase(store: LocalStore): Promise<PlanBase> {
  return (await savedPlanBase(store)) ?? 'jim'
}

/** Baza e ruajtur, ose null kur askush s'e ka zgjedhur ende (llogari e vjetër ose "Plani i Jimit" te hapat e parë). */
export async function savedPlanBase(store: LocalStore): Promise<PlanBase | null> {
  return parse((await settingsRow(store))?.reminders)
}

/** Ruan bazën; vlen vetëm pasi rreshti i cilësimeve ekziston. */
export async function savePlanBase(store: LocalStore, base: PlanBase) {
  const row = await settingsRow(store)
  if (!row) return
  const reminders = row.reminders && typeof row.reminders === 'object' ? (row.reminders as Record<string, unknown>) : {}
  if (reminders[KEY] === base) return
  await store.put('user_settings', { id: row.id, reminders: { ...reminders, [KEY]: base } })
}
