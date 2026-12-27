import { localDate, shiftDate } from '@/lib/calendar'
import type { GapSpan } from '@/program/missed-day'
import { programmeStart } from './programme-start'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Ditët mes dy programeve (V253d) janë pushim: asnjë njoftim stërvitjeje, dita e ushqimit pushim dhe vargu s'këputet.
// Boshllëku i hapur del nga `program_state.completed_at` i programit aktiv; kur nis një tjetër (ose xhiroja e re), ai
// shkruhet te `user_settings.reminders` me një çelës për fillim, që dy telefona të mos e mbishkruajnë njëri-tjetrin.

const PREFIX = 'programme_gap:'

/**
 * Data e parë pa program pas mbarimit: e nesërmja e ditës së fundit. Kur programi i mbaruar u zgjodh sërish më vonë,
 * boshllëku nis nga ajo ditë: ditët ndërmjet ishin të programit tjetër.
 */
function openFrom(settings: LocalRow | undefined, states: readonly LocalRow[]): string | null {
  const ended = states.find((row) => row.program_id === settings?.active_program_id)?.completed_at
  if (!ended) return null
  const after = shiftDate(localDate(new Date(String(ended))), 1)
  const since = programmeStart(settings)
  return since && since > after ? since : after
}

export function gapSpans(settings: LocalRow | undefined, states: readonly LocalRow[]): GapSpan[] {
  const kept = Object.entries((settings?.reminders ?? {}) as Record<string, unknown>).flatMap(([key, until]) =>
    key.startsWith(PREFIX) && typeof until === 'string' ? [{ from: key.slice(PREFIX.length), until }] : [],
  )
  const from = openFrom(settings, states)
  return from ? [...kept, { from, until: null }] : kept
}

export async function readGaps(store: LocalStore): Promise<GapSpan[]> {
  const [settings, states] = await Promise.all([settingsRow(store), store.all('program_state')])
  return gapSpans(settings, states)
}

/** Para se të nisë një program ose xhiro e re: ruan boshllëkun që mbaron sot. */
export async function keepGap(store: LocalStore) {
  const [settings, states] = await Promise.all([settingsRow(store), store.all('program_state')])
  const from = openFrom(settings, states)
  const until = shiftDate(localDate(store.now()), -1)
  if (settings && from && from <= until) await store.patchKeys('user_settings', settings.id, 'reminders', { [`${PREFIX}${from}`]: until })
}
