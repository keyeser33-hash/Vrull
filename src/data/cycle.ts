import { type CycleSpan, validateCycle } from '@/cycle/cycle'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Cikli në bazë (V124, SPEC §0.3m): `user_settings.cycle_tracking` (i fikur si parazgjedhje) dhe `cycle_logs` (id e rastit:
// një id nga përdoruesi dhe data do t'ia tregonte datat një miku që njeh `user_id`-në; dy telefona me të njëjtin fillim
// bashkohen te sinkronizimi përmes indeksit unik, `UNIQUE_KEYS`). Ndryshimi i datës ndryshon rreshtin në vend. Një cikël i
// fshirë mban datat e pastruara (`SCRUBBED`), që serveri të mos mbajë asnjë datë të tij. Privat: asnjë modul i miqve, i
// raportit, i AI-së ose i mentorit nuk e importon (`cycle/privacy-guard.test.ts`).

export interface CycleEntry extends CycleSpan {
  id: string
}

/** Rezultati i një ruajtjeje: `duplicate` kur një cikël tjetër i gjallë ka të njëjtin fillim (asgjë s'shkruhet). */
export type SaveCycleResult = 'saved' | 'invalid' | 'duplicate'

/**
 * Datat e një cikli të fshirë: vlera të rreme që CHECK-u i lejon (mbarimi bosh) dhe indeksi unik s'i sheh (vetëm rreshtat
 * e gjallë), shkruar në të njëjtin shkrim me `deleted_at`.
 */
export const SCRUBBED = { start_date: '1970-01-01', end_date: null } as const

/** Cikli ndiqet (çelësi i ndezur). */
export async function cycleTracking(store: LocalStore): Promise<boolean> {
  return (await settingsRow(store))?.cycle_tracking === true
}

/** Ndez ose fik ndjekjen; pa rreshtin e cilësimeve (para hapave të parë) nuk ruhet. Fikja nuk fshin historinë. */
export async function setCycleTracking(store: LocalStore, on: boolean): Promise<void> {
  const row = await settingsRow(store)
  if (row && (row.cycle_tracking === true) !== on) await store.put('user_settings', { id: row.id, cycle_tracking: on })
}

/** Ciklet, nga më i vjetri te më i riu. */
export async function cycles(store: LocalStore): Promise<CycleEntry[]> {
  const rows = await store.all('cycle_logs')
  return rows
    .map((row) => ({ id: row.id, start: String(row.start_date), end: typeof row.end_date === 'string' ? row.end_date : null }))
    .sort((a, b) => a.start.localeCompare(b.start))
}

/** "Filloi sot": shton ciklin me datën e dhënë (dita e ushqimit). */
export async function startCycle(store: LocalStore, date: string): Promise<SaveCycleResult> {
  return saveCycle(store, { start: date, end: null })
}

/** "Mbaroi sot": mbyll ciklin e fundit që s'ka mbarim; false kur s'ka të tillë ose data është jashtë 0–14 ditëve. */
export async function endCycle(store: LocalStore, date: string): Promise<boolean> {
  const open = (await cycles(store)).filter((cycle) => cycle.end === null).pop()
  if (!open) return false
  return (await saveCycle(store, { start: open.start, end: date }, open.id)) === 'saved'
}

/**
 * Ruan një cikël: me `id`, ndryshon atë rresht në vend (edhe datën e fillimit); pa të, shton një të ri. `duplicate` pa
 * shkruar asgjë kur një cikël tjetër i gjallë ka të njëjtin fillim; `invalid` për vlerën e pavlefshme.
 */
export async function saveCycle(store: LocalStore, input: CycleSpan, id?: string): Promise<SaveCycleResult> {
  const check = validateCycle(input)
  if (!check.ok) return 'invalid'
  const { start, end } = check.value
  if ((await cycles(store)).some((cycle) => cycle.id !== id && cycle.start === start)) return 'duplicate'
  await store.put('cycle_logs', { ...(id ? { id } : {}), start_date: start, end_date: end })
  return 'saved'
}

/** Fshirje e butë me datat e pastruara në të njëjtin shkrim. */
export async function removeCycle(store: LocalStore, id: string): Promise<void> {
  await store.remove('cycle_logs', id, { scrub: SCRUBBED })
}

/** "Fshi gjithë historinë": fshirje e butë e çdo cikli me datat e pastruara (sinkronizohet) dhe çelësi fiket. */
export async function clearCycleHistory(store: LocalStore): Promise<void> {
  for (const cycle of await cycles(store)) await removeCycle(store, cycle.id)
  await setCycleTracking(store, false)
}
