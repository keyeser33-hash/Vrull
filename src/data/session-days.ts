import { localDate } from '@/lib/calendar'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Seancat siç i lexojnë ditët (V214): Sot, Programi, harta, qëllimet e javës, rikujtuesit dhe "dita e humbur" nisen
// nga e njëjta listë, që "u stërvit sot" të jetë kudo e njëjta.
//
// Dy lloje rreshtash nuk numërohen:
// - seanca pa asnjë set që s'është më asgjë: e hapur, por jo stërvitja e radhës e programit aktiv (ndërrimi i programit,
//   "Ktheje"), ose e nisur dhe "e kapërcyer" te stërvitja që është sërish e radhës. Nuk fshihet, sepse një telefon tjetër
//   mund t'i ketë setet e saj pa i dërguar ende; kur vijnë, numërohet si çdo tjetër;
// - kapërcimi me datën e sotme i një programi të lënë ose i një xhiroje të vjetër: nuk thotë asgjë për stërvitjen e radhës.

/** Nga këto seanca, ato që numërohen te ditët. */
export async function liveSessions(store: LocalStore, sessions: readonly LocalRow[]): Promise<LocalRow[]> {
  if (!sessions.some((row) => !!row.program_id && row.status !== 'completed')) return [...sessions]
  const [settings, states] = await Promise.all([settingsRow(store), store.all('program_state')])
  const today = localDate(store.now())
  const kept: LocalRow[] = []
  for (const row of sessions) {
    if (!row.program_id || row.status === 'completed') {
      kept.push(row)
      continue
    }
    const active = settings?.active_program_id === row.program_id
    const state = states.find((entry) => entry.program_id === row.program_id)
    const run = Number(row.run ?? 1)
    if (row.status === 'skipped' && String(row.date).slice(0, 10) === today && !(active && run === Number(state?.run ?? 1))) continue
    const atPointer =
      !!state && !state.completed_at && run === Number(state.run ?? 1) && row.block_id === state.block_id && Number(row.week) === Number(state.week) && row.day_id === state.day_id
    const leftover = row.status === 'in_progress' ? !(active && atPointer) : atPointer && !!row.started_at
    if (leftover && (await store.where('set_logs', 'session_id', row.id)).length === 0) continue
    kept.push(row)
  }
  return kept
}

/** Të gjitha seancat që numërohen te ditët. */
export const daySessions = async (store: LocalStore) => liveSessions(store, await store.all('workout_sessions'))
