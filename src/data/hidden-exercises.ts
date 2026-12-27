import { localDate } from '@/lib/calendar'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// "Mos e propozo" (V243): ushtrimet e bibliotekës që përdoruesi nuk do t'i propozohen, te
// `user_settings.reminders` (jsonb, çelësi `hidden_exercises`) si ID-ja e bibliotekës → dita. Dalin nga
// alternativat, "Përshtate për sot" dhe programet e reja nga shabllonet; kërkimi dhe historiku i mbajnë.

const KEY = 'hidden_exercises'

function parse(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

/** ID-ja e bibliotekës → dita kur u hoq nga propozimet. */
export async function hiddenExercises(store: LocalStore): Promise<Record<string, string>> {
  return parse(((await settingsRow(store))?.reminders as Record<string, unknown> | null | undefined)?.[KEY])
}

export const hiddenIds = async (store: LocalStore): Promise<ReadonlySet<string>> => new Set(Object.keys(await hiddenExercises(store)))

export async function setExerciseHidden(store: LocalStore, libraryId: string, hidden: boolean) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => {
    const map = { ...parse(current[KEY]) }
    if (hidden) map[libraryId] ??= localDate(store.now())
    else delete map[libraryId]
    return { [KEY]: map }
  })
}
