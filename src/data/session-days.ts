import { localDate } from '@/lib/calendar'
import { programmeStart } from './programme-start'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Seancat siç i lexojnë ditët (V214): Sot, Programi, harta, qëllimet e javës, rikujtuesit dhe "dita e humbur" nisen
// nga e njëjta listë, që "u stërvit sot" të jetë kudo e njëjta.
//
// Dy lloje rreshtash nuk numërohen:
// - seanca pa asnjë set që s'është më asgjë: e hapur, por jo stërvitja e radhës e programit aktiv (ndërrimi i programit,
//   "Ktheje"), e lënë dikur dhe sërish te treguesi (`leftBehind`), ose e nisur dhe "e kapërcyer" te stërvitja që është
//   sërish e radhës. Nuk fshihet, sepse një telefon tjetër
//   mund t'i ketë setet e saj pa i dërguar ende; kur vijnë, numërohet si çdo tjetër;
// - kapërcimi me datën e sotme i një programi të lënë ose i një xhiroje të vjetër: nuk thotë asgjë për stërvitjen e radhës.

/**
 * A u la kjo seancë e hapur pas nisjes së saj: një tjetër u mbyll më vonë ("Ktheje" dhe stërvitja e kthyer), ose programi
 * u zgjodh sërish në një ditë më pas. Pa sete ajo s'quhet më e hapur, edhe kur treguesi kthehet te ajo; "Fillo
 * stërvitjen" e merr me orë të re. Kush e thërret kontrollon vetë që s'ka sete. `sessions`: të gjitha seancat.
 */
export function leftBehind(row: LocalRow, sessions: readonly LocalRow[], settings: LocalRow | undefined): boolean {
  const since = programmeStart(settings)
  if (since && row.program_id === settings?.active_program_id && String(row.date).slice(0, 10) < since) return true
  const started = Date.parse(String(row.started_at))
  return sessions.some((other) => other.id !== row.id && (other.status === 'completed' || other.status === 'skipped') && Date.parse(String(other.ended_at)) > started)
}

/** Nga këto seanca, ato që numërohen te ditët. */
export async function liveSessions(store: LocalStore, sessions: readonly LocalRow[]): Promise<LocalRow[]> {
  if (!sessions.some((row) => !!row.program_id && row.status !== 'completed')) return [...sessions]
  const [settings, states, every] = await Promise.all([settingsRow(store), store.all('program_state'), store.all('workout_sessions')])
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
    const leftover = row.status === 'in_progress' ? !(active && atPointer) || leftBehind(row, every, settings) : atPointer && !!row.started_at
    if (leftover && (await store.where('set_logs', 'session_id', row.id)).length === 0) continue
    kept.push(row)
  }
  return kept
}

/** Të gjitha seancat që numërohen te ditët. */
export const daySessions = async (store: LocalStore) => liveSessions(store, await store.all('workout_sessions'))
