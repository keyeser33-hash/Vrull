import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Një program me stërvitje që fshihet (V253b) i mban rreshtat: historiku lexon prej tyre emrat e ditëve, të fazave dhe
// javën. Vetëm del nga listat, me një çelës për program te `user_settings.reminders`, që dy telefona të bashkohen.
// Rreshtat mbeten edhe pa seanca këtu (V264a): telefoni tjetër mund ta ketë nisur tashmë. Programi aktiv nuk fshihet
// kurrë nga lista, dhe nisja ose lënia e tij e heq shenjën (`switchProgram`).

const PREFIX = 'program_removed:'

export const removedIds = (settings: LocalRow | undefined): ReadonlySet<string> => {
  const ids = new Set(
    Object.entries((settings?.reminders ?? {}) as Record<string, unknown>).flatMap(([key, value]) => (key.startsWith(PREFIX) && value === true ? [key.slice(PREFIX.length)] : [])),
  )
  ids.delete(String(settings?.active_program_id))
  return ids
}

export async function markRemoved(store: LocalStore, programId: string, removed: boolean) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [`${PREFIX}${programId}`]: removed ? true : undefined })
}
