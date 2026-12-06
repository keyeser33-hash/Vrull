import { type CycleSpan, validateCycle } from '@/cycle/cycle'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Cikli në bazë (V124, SPEC §0.3m): `user_settings.cycle_tracking` (i fikur si parazgjedhje) dhe `cycle_logs` (id natyrore
// nga përdoruesi dhe data e fillimit: ndryshimi i datës fshin rreshtin e vjetër dhe shton një të ri). Privat: asnjë modul
// i miqve, i raportit, i AI-së ose i mentorit nuk e importon (`cycle/privacy-guard.test.ts`).

export interface CycleEntry extends CycleSpan {
  id: string
}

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
export async function startCycle(store: LocalStore, date: string): Promise<boolean> {
  return saveCycle(store, { start: date, end: null })
}

/** "Mbaroi sot": mbyll ciklin e fundit që s'ka mbarim; false kur s'ka të tillë ose data është jashtë 0–14 ditëve. */
export async function endCycle(store: LocalStore, date: string): Promise<boolean> {
  const open = (await cycles(store)).filter((cycle) => cycle.end === null).pop()
  if (!open) return false
  return saveCycle(store, { start: open.start, end: date })
}

/**
 * Ruan një cikël. `replacing` është fillimi i vjetër kur ndryshohet data: rreshti i vjetër fshihet dhe shtohet një i ri
 * (id-ja natyrore varet nga data). False kur vlera është e pavlefshme.
 */
export async function saveCycle(store: LocalStore, input: CycleSpan, replacing?: string): Promise<boolean> {
  const check = validateCycle(input)
  if (!check.ok) return false
  if (replacing && replacing !== check.value.start) {
    const old = (await cycles(store)).find((cycle) => cycle.start === replacing)
    if (old) await store.remove('cycle_logs', old.id)
  }
  await store.put('cycle_logs', { start_date: check.value.start, end_date: check.value.end }, { revive: true })
  return true
}

export async function removeCycle(store: LocalStore, id: string): Promise<void> {
  await store.remove('cycle_logs', id)
}

/** "Fshi gjithë historinë": fshirje e butë e çdo cikli (sinkronizohet) dhe çelësi fiket. */
export async function clearCycleHistory(store: LocalStore): Promise<void> {
  for (const cycle of await cycles(store)) await store.remove('cycle_logs', cycle.id)
  await setCycleTracking(store, false)
}
