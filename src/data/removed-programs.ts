import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Një program me stërvitje që fshihet (V253b) i mban rreshtat: historiku lexon prej tyre emrat e ditëve, të fazave dhe
// javën. Vetëm del nga listat, me një çelës për program te `user_settings.reminders`, që dy telefona të bashkohen.

const PREFIX = 'program_removed:'

export const removedIds = (settings: LocalRow | undefined): ReadonlySet<string> =>
  new Set(
    Object.entries((settings?.reminders ?? {}) as Record<string, unknown>).flatMap(([key, value]) => (key.startsWith(PREFIX) && value === true ? [key.slice(PREFIX.length)] : [])),
  )

export async function markRemoved(store: LocalStore, programId: string, removed: boolean) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [`${PREFIX}${programId}`]: removed ? true : undefined })
}
