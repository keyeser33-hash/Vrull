import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Data e nisjes së xhiros (V214): kur programi nis, riniset ose ndërrohet. Rri te `user_settings.reminders` (jsonb,
// çelësi `programme_start`), pa kolonë të re; `program_state.started_at` është e seancës së parë dhe lexohet nga të
// tjerë. Një program i nisur para këtij çelësi nuk ka datë.

const KEY = 'programme_start'

export async function markProgrammeStart(store: LocalStore, programId: string, date: string) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [KEY]: { programId, date } })
}

/** Data e nisjes së programit aktiv (YYYY-MM-DD); null kur nuk dihet ose i përket një programi tjetër. */
export function programmeStart(settings: LocalRow | undefined): string | null {
  const reminders = settings?.reminders as Record<string, unknown> | null | undefined
  const value = reminders?.[KEY] as { programId?: unknown; date?: unknown } | undefined
  return value && value.programId === settings?.active_program_id && typeof value.date === 'string' ? value.date : null
}
