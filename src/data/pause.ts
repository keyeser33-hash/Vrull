import { localDate, shiftDate } from '@/lib/calendar'
import { effectivePauses, parsePauses, type Pause, pauseKey, pauseOn, type PauseReason, type PauseSpan, pauseStart, returnsOn } from '@/program/pause'
import { isFree } from './session-days'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { dropTodayPick } from './today-pick'

// Pauza në bazë (V233): pauzat e `user_settings.reminders`, të prera nga stërvitja e parë brenda tyre. Rregullat jetojnë
// te `program/pause.ts`. Skedar pa varësi nga training.ts dhe nutrition.ts, që ata ta lexojnë pa cikël.

/** Njoftimi "Pauza u mbyll" që u lexua në këtë telefon: dita e parë e pauzës. */
const NOTICE_KEY = 'pause-closed-seen'
/** Njoftimi del deri kaq ditë pas stërvitjes; më vonë nuk është më lajm. */
const NOTICE_DAYS = 7

/**
 * Stërvitjet nga `since` që e mbyllin një pauzë: të programit, të bërat dhe e hapura me të paktën një set; jo kapërcimi,
 * jo një seancë bosh. Një stërvitje e lirë (V231), p.sh. në hotel, e lë programin në pauzë. `lastAt`: seti i fundit, ose
 * mbyllja kur s'ka sete.
 */
async function trainedSessions(store: LocalStore, since: string) {
  const rows = []
  for (const row of await store.all('workout_sessions')) {
    const date = String(row.date).slice(0, 10)
    if (row.status === 'skipped' || isFree(row) || date < since) continue
    const sets = (await store.where('set_logs', 'session_id', row.id)).map((set) => String(set.logged_at))
    if (row.status !== 'completed' && sets.length === 0) continue
    const last = sets.reduce<string | null>((latest, at) => (latest !== null && Date.parse(latest) >= Date.parse(at) ? latest : at), null)
    rows.push({ date, lastAt: last ?? (row.ended_at as string | null | undefined) ?? null })
  }
  return rows
}

const storedPauses = async (store: LocalStore): Promise<Pause[]> => parsePauses((await settingsRow(store))?.reminders)

/** Pauzat siç vlejnë, nga më e vjetra: i vetmi lexim për çdo ekran. */
export async function readPauses(store: LocalStore): Promise<PauseSpan[]> {
  const pauses = await storedPauses(store)
  return pauses.length === 0 ? [] : effectivePauses(pauses, await trainedSessions(store, pauses[0].from))
}

/** Sot u stërvit: një pauzë e re nis nesër. */
export async function trainedToday(store: LocalStore): Promise<boolean> {
  const today = localDate(store.now())
  return (await trainedSessions(store, today)).some((entry) => entry.date === today)
}

export interface PauseView {
  from: string
  reason: PauseReason
  /** Dita e kthimit; null pa datë. */
  returnsOn: string | null
  /** Nis nesër, sepse sot u stërvit. */
  planned: boolean
}

/** Pauza e datës (kalendari; pa të, sot), ose ajo që nis nesër; null kur programi ecën. */
export function pauseViewOn(pauses: readonly PauseSpan[], today: string): PauseView | null {
  const now = pauseOn(pauses, today)
  const pause = now ?? pauseOn(pauses, shiftDate(today, 1))
  return pause && { from: pause.from, reason: pause.reason, returnsOn: returnsOn(pauses, now ? today : pause.from), planned: now === null }
}

export async function pauseView(store: LocalStore): Promise<PauseView | null> {
  return pauseViewOn(await readPauses(store), localDate(store.now()))
}

const stored = (pause: Pick<Pause, 'to' | 'reason' | 'at'>) => ({ to: pause.to, reason: pause.reason, at: pause.at })

async function patch(store: LocalStore, changes: Record<string, unknown>) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', changes as Parameters<LocalStore['patchKeys']>[3])
}

/**
 * "Bëj pauzë", dhe ndryshimi i arsyes ose i datës kur pauza ka nisur. `returnsOn`: dita e parë me stërvitje; null pa datë.
 * Një ditë stërvitjeje e zgjedhur me dorë brenda pauzës (edhe e nesërmja e "Shtyje për nesër") kthehet te e vetja, që
 * Ushqimi të jetë pushim. Me një pauzë nga sot, "Bëje sot këtë" (V242) nuk vlen më: programi vazhdon te radha.
 */
export async function startPause(store: LocalStore, input: { reason: PauseReason; returnsOn: string | null }) {
  const today = localDate(store.now())
  const current = await pauseView(store)
  const from = current?.from ?? pauseStart(today, await trainedToday(store))
  const first = from > today ? from : today
  const last = input.returnsOn === null ? null : shiftDate(input.returnsOn, -1)
  if (last !== null && last < first) throw new Error('Kthimi para fillimit të pauzës')
  const at = (current && (await storedPauses(store)).find((pause) => pause.from === from)?.at) ?? store.now().toISOString()
  // Dy telefona mund të kenë nisur secili një pauzë (V264g): data e re vlen për çdo tjetër që mbulon ditën, ose pas saj.
  const others = (await readPauses(store)).filter((pause) => pause.from !== from && (pause.to === null || pause.to >= first))
  const kept = await storedPauses(store)
  const cut = others.map((pause) => {
    const own = kept.find((entry) => entry.from === pause.from)!
    return [pauseKey(pause.from), last !== null && pause.from > last ? undefined : stored({ ...own, to: last })]
  })
  await patch(store, { ...Object.fromEntries(cut), [pauseKey(from)]: stored({ to: last, reason: input.reason, at }) })
  if (from <= today) await dropTodayPick(store)
  for (const row of await store.all('nutrition_targets')) {
    const date = String(row.date).slice(0, 10)
    if (row.is_manual && row.day_type === 'training' && date >= first && (last === null || date <= last)) await store.put('nutrition_targets', { id: row.id, is_manual: false })
  }
}

/**
 * "Kthehu tani": pauzat e sotme mbyllen dje, dhe ajo që nis nesër hiqet. Një pauzë pa asnjë ditë të kaluar fshihet.
 * Kthen "Zhbëj".
 */
export async function endPause(store: LocalStore): Promise<() => Promise<void>> {
  const today = localDate(store.now())
  const yesterday = shiftDate(today, -1)
  const open = (await storedPauses(store)).filter((pause) => pause.to === null || pause.to >= today)
  await patch(store, Object.fromEntries(open.map((pause) => [pauseKey(pause.from), pause.from > yesterday ? undefined : stored({ ...pause, to: yesterday })])))
  return () => patch(store, Object.fromEntries(open.map((pause) => [pauseKey(pause.from), stored(pause)])))
}

/** "Pauza u mbyll" (V233e): stërvitja që e mbylli, sa kohë është lajm dhe nuk u lexua në këtë telefon; null përndryshe. */
export async function pauseNotice(store: LocalStore): Promise<{ from: string; trainedOn: string } | null> {
  const pauses = await readPauses(store)
  const last = pauses.filter((pause) => pause.endedBy !== null).sort((a, b) => a.endedBy!.localeCompare(b.endedBy!)).at(-1)
  // Me një pauzë të re, "Pauza u mbyll" do të kundërshtonte kartën "Në pauzë" (V261e).
  if (!last || pauses.some((pause) => pause.from > last.endedBy!) || shiftDate(last.endedBy!, NOTICE_DAYS) < localDate(store.now())) return null
  return (await store.readDevice(NOTICE_KEY)) === `${last.from}|${last.endedBy}` ? null : { from: last.from, trainedOn: last.endedBy! }
}

export async function dismissPauseNotice(store: LocalStore) {
  const notice = await pauseNotice(store)
  if (notice) await store.writeDevice(NOTICE_KEY, `${notice.from}|${notice.trainedOn}`)
}
