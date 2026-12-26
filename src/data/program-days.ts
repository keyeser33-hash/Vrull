import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Ditët e stërvitjes dhe orët e tyre për çdo program të lënë (V215): te `user_settings.reminders` (jsonb),
// një çelës për program, që dy telefona të bashkohen pa mbishkruar njëri-tjetrin dhe pa migrim.

export interface ProgramDays {
  days: number[]
  /** Ora e stërvitjes sipas ditës ISO, si te `training_times`. */
  times: Record<string, string>
}

const keyOf = (programId: string) => `program_days:${programId}`

export async function savedDays(store: LocalStore, programId: string): Promise<ProgramDays | null> {
  const value = ((await settingsRow(store))?.reminders as Record<string, unknown> | undefined)?.[keyOf(programId)]
  const { days, times } = (value ?? {}) as Partial<ProgramDays>
  if (!Array.isArray(days) || days.length === 0 || !days.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)) return null
  return { days: [...days], times: { ...times } }
}

export async function rememberDays(store: LocalStore, programId: string, saved: ProgramDays) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [keyOf(programId)]: saved })
}

export async function forgetDays(store: LocalStore, programId: string) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [keyOf(programId)]: undefined })
}
