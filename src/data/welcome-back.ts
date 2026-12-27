import { localDate, shiftDate } from '@/lib/calendar'
import { welcomeBackDays } from '@/progress/weekly-goals'
import { readPauses } from './pause'
import { programmeStart } from './programme-start'
import { isFree } from './session-days'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { activeProgram, openSession } from './training'

// "Mirë se u ktheve" (V43, SPEC §0.3c): kur seanca e fundit e mbyllur është 7 ditë ose më shumë para
// sot. Çelësi "Seanca e parë më e lehtë" (i ndezur kur s'është prekur) ruhet vetëm në telefon për atë
// datë (`writeDevice`, pa sinkronizim); peshat 90% i vendos vetëm `workoutWeights` (week-weights.ts),
// që Sot, seanca, Programi dhe njoftimi i seancës të thonë të njëjtën gjë. Me një seancë të hapur "sot"
// është data e saj (`referenceDate`): ditët dhe çelësi nuk ndryshojnë kur kalon mesnata në mes të saj.

const LIGHTER_KEY = 'lighter-first-session'

export interface WelcomeBack {
  /** Ditët pa stërvitje: nga data e seancës së fundit të mbyllur deri sot ("10 ditë pa stërvitje"). */
  days: number
  lastSessionOn: string
  /** Pas saj pati stërvitje të lirë brenda një pauze (V261c): ditët janë pa programin, jo pa stërvitje. */
  programmeOnly?: true
  /** Programi u nis ose u rinis pas asaj seance: karta nuk thotë që ai pret aty ku u la. */
  restarted?: true
  /** "Seanca e parë më e lehtë": çelësi i sotëm. */
  lighter: boolean
}

/**
 * Seancat e mbyllura deri `today`, nga më e vjetra. `paused`: stërvitje e lirë e bërë pasi nisi një pauzë dhe para
 * stërvitjes së parë të programit pas saj, edhe ajo e ditës së kthimit (V261c): nuk numërohet, që kthimi më i lehtë
 * të mbetet.
 */
async function completedSessions(store: LocalStore, today: string) {
  const pauses = await readPauses(store)
  const done = (await store.all('workout_sessions'))
    .filter((row) => row.status === 'completed')
    .map((row) => ({ id: row.id, date: String(row.date).slice(0, 10), startedAt: String(row.started_at), free: isFree(row) }))
    .filter((row) => row.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt))
  const programme = done.filter((row) => !row.free)
  return done.map((row) => ({
    ...row,
    paused: row.free && pauses.some((pause) => pause.from <= row.date && !programme.some((other) => other.date >= pause.from && other.date < row.date)),
  }))
}

/** Data e seancës së fundit që numërohet; null pa asnjë. */
async function lastCompletedOn(store: LocalStore, today: string): Promise<{ date: string | null; programmeOnly: boolean }> {
  const done = await completedSessions(store, today)
  const date = done.filter((row) => !row.paused).at(-1)?.date ?? null
  return { date, programmeOnly: date !== null && done.some((row) => row.paused && row.date > date) }
}

/**
 * Seancat e programit që ishin "seanca e parë pas pushimit" (V43). Nuk ruhen: dalin nga datat, ndaj vlejnë njësoj në
 * të dy telefonat. Çelësi i fikur mbahet vetëm për datën e fundit ku u prek (`LIGHTER_KEY`).
 */
export async function returnSessions(store: LocalStore): Promise<Set<string>> {
  const counted = (await completedSessions(store, localDate(store.now()))).filter((row) => !row.paused)
  const found = new Set<string>()
  for (const [index, row] of counted.entries()) {
    if (!row.free && welcomeBackDays(counted[index - 1]?.date ?? null, row.date) !== null && (await lighterOn(store, row.date))) found.add(row.id)
  }
  return found
}

/**
 * A e cakton seanca e hapur ditën e matjes: me sete po; pa sete vetëm kur është e sotme ose e djeshme. Një seancë bosh
 * e mbetur nga para javësh (ndërrimi i programit dhe kthimi) nuk e zhvendos matjen mbrapa.
 */
export async function measuresOn(store: LocalStore, open: { id: string; date?: unknown }): Promise<boolean> {
  if (!open.date) return false
  if (String(open.date).slice(0, 10) >= shiftDate(localDate(store.now()), -1)) return true
  return (await store.where('set_logs', 'session_id', open.id)).length > 0
}

/**
 * Data nga e cila matet "Mirë se u ktheve": e seancës së hapur, që peshat e saj të mos ndryshojnë pas
 * mesnatës (rishikimi i 0.23); pa seancë, sot.
 */
async function referenceDate(store: LocalStore): Promise<string> {
  const loaded = await activeProgram(store)
  const open = loaded && !loaded.pointer.completed ? await openSession(store, loaded.row.id, loaded.pointer) : undefined
  return open && (await measuresOn(store, open)) ? String(open.date).slice(0, 10) : localDate(store.now())
}

async function lighterOn(store: LocalStore, date: string): Promise<boolean> {
  const saved = (await store.readDevice(LIGHTER_KEY)) as { date?: unknown; on?: unknown } | undefined
  return saved?.date === date && typeof saved.on === 'boolean' ? saved.on : true
}

/**
 * "Mirë se u ktheve" sot, ose null: pa seancë të mbyllur (përdoruesi i ri) ose me një brenda 6 ditëve.
 * Mbetet edhe gjatë seancës së parë pas pushimit (ajo s'është mbyllur ende), që peshat të mos ndryshojnë
 * në mes të saj; ikën kur ajo mbyllet. Sot e tregon vetëm me një program me stërvitje (`todayView`).
 * `date`: dita e matjes kur thirrësi e di (data e seancës së hapur, ose sot); pa të, `referenceDate`.
 */
export async function welcomeBack(store: LocalStore, date?: string): Promise<WelcomeBack | null> {
  const today = date ?? (await referenceDate(store))
  const [{ date: last, programmeOnly }, settings] = await Promise.all([lastCompletedOn(store, today), settingsRow(store)])
  // Trupi pushoi nga seanca e fundit, edhe kur programi u rinis pas saj: ulja 90% mbetet (V43).
  const days = welcomeBackDays(last, today)
  if (days === null || last === null) return null
  const started = programmeStart(settings)
  const restarted = started !== null && started > last && started <= today ? ({ restarted: true } as const) : {}
  return { days, lastSessionOn: last, ...(programmeOnly ? { programmeOnly: true as const } : {}), ...restarted, lighter: await lighterOn(store, today) }
}

/** Peshat e seancës së parë pas pushimit janë 90% e peshës së javës: "Mirë se u ktheve" me çelësin të ndezur. */
export async function lighterFirstSession(store: LocalStore, date?: string): Promise<boolean> {
  return (await welcomeBack(store, date))?.lighter ?? false
}

/** Çelësi "Seanca e parë më e lehtë" për sot (ose për datën e seancës së hapur); të nesërmen vlen përsëri i ndezur. */
export async function setLighterFirstSession(store: LocalStore, on: boolean) {
  await store.writeDevice(LIGHTER_KEY, { date: await referenceDate(store), on })
}
