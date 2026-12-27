import { localDate } from '@/lib/calendar'
import { isDone, isLightDay, lightSessionKey, type LightPlace, type LightWeek, lightWeekKey, parseLightSessions, parseLightWeeks, remainingDays, storedWeekKeys, type WeekSession } from '@/program/light-week'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Java e lehtë në bazë (V234): zgjedhja, heqja dhe seancat e saj. Rregullat jetojnë te `program/light-week.ts`, arsyeja e
// propozimit te `light-week-offer.ts`. Skedar pa varësi nga training.ts, që programi dhe `lighterSessions` ta lexojnë pa cikël.
//
// Zgjedhja thotë cilat ditë të pabëra janë të lehta. A u bë e lehtë një seancë e thotë vetë seanca, te seti i parë
// (`markLightSession`): një telefon pa internet mund ta bëjë të plotë pasi tjetri zgjodhi javën, dhe as ora e as dita nuk
// e dallojnë më vonë.

const setsOf = async (store: LocalStore, row: LocalRow) => (row.status === 'in_progress' ? (await store.where('set_logs', 'session_id', row.id)).length : 0)

const placeOf = (row: LocalRow): LightPlace & { dayId: string } => ({
  programId: String(row.program_id),
  run: Number(row.run ?? 1),
  blockId: String(row.block_id),
  week: Number(row.week ?? 1),
  dayId: String(row.day_id),
})

/**
 * Javët e lehta të një programi, për motorin (`programModel`): ditët e zgjedhura pa ato që u bënë të plota, dhe ditët që u
 * bënë të lehta, edhe kur java u hoq më pas.
 */
export async function readLightWeeks(store: LocalStore, programId: string): Promise<LightWeek[]> {
  const reminders = (await settingsRow(store))?.reminders
  const chosen = parseLightWeeks(reminders).filter((week) => week.programId === programId)
  const light = parseLightSessions(reminders)
  if (chosen.length === 0 && light.size === 0) return []
  const done: LocalRow[] = []
  for (const row of await store.where('workout_sessions', 'program_id', programId)) {
    if (isDone({ status: String(row.status), sets: await setsOf(store, row) })) done.push(row)
  }
  const full = done.filter((row) => !light.has(row.id)).map(placeOf)
  return [
    ...chosen.map((week) => ({ ...week, days: week.days.filter((dayId) => !full.some((at) => at.dayId === dayId && isLightDay([week], at))) })),
    ...done.filter((row) => light.has(row.id)).map((row) => {
      const { dayId, ...place } = placeOf(row)
      return { ...place, on: String(row.date).slice(0, 10), days: [dayId] }
    }),
  ]
}

/** Seancat (id) e stërvitjeve të lehta: jashtë propozimit të peshave, Forcës, ngecjes dhe krahasimeve, si "Seanca më e lehtë". */
export async function lightWeekSessions(store: LocalStore): Promise<Set<string>> {
  return new Set(parseLightSessions((await settingsRow(store))?.reminders).keys())
}

/**
 * Para setit të parë të një seance (`saveSet`): a bëhet e lehtë, sipas planit që ka ky telefon në atë çast. Një seancë ku
 * setet u zhbënë vendoset përsëri.
 */
export async function markLightSession(store: LocalStore, sessionId: string): Promise<void> {
  const row = await settingsRow(store)
  const key = parseLightSessions(row?.reminders).get(sessionId)
  if (!row || (key === undefined && parseLightWeeks(row.reminders).length === 0)) return
  const session = await store.get('workout_sessions', sessionId)
  const light = !!session?.program_id && isLightDay(await readLightWeeks(store, String(session.program_id)), placeOf(session))
  if (light !== (key !== undefined)) await patch(store, row.id, { [key ?? lightSessionKey(sessionId)]: light ? sessionId : undefined })
}

/** Dita e javës së lehtë të fundit, të çdo programi: e stërvitjes së fundit të lehtë, ose e zgjedhjes; null pa asnjë. */
export async function lastLightDate(store: LocalStore): Promise<string | null> {
  const chosen = parseLightWeeks((await settingsRow(store))?.reminders).map((week) => week.on)
  const ids = await lightWeekSessions(store)
  if (ids.size === 0) return chosen.sort().at(-1) ?? null
  const trained = (await store.all('workout_sessions')).filter((row) => ids.has(row.id) && row.status === 'completed').map((row) => String(row.date).slice(0, 10))
  return [...chosen, ...trained].sort().at(-1) ?? null
}

/** Stërvitjet e një jave me gjendjen dhe setet e tyre. */
export async function sessionsOfWeek(store: LocalStore, place: LightPlace): Promise<WeekSession[]> {
  const rows = (await store.where('workout_sessions', 'program_id', place.programId)).filter((row) => Number(row.run ?? 1) === place.run && row.block_id === place.blockId && Number(row.week ?? 1) === place.week)
  return Promise.all(rows.map(async (row) => ({ dayId: String(row.day_id), status: String(row.status), sets: await setsOf(store, row) })))
}

const patch = (store: LocalStore, id: string, changes: Record<string, unknown>) => store.patchKeys('user_settings', id, 'reminders', changes as Parameters<LocalStore['patchKeys']>[3])

/** Kthen javën siç ishte para një ndryshimi ("Zhbëj"). */
export type UndoLightWeek = () => Promise<void>

/** Shkruan zgjedhjen e një jave, ose e heq me null. */
async function change(store: LocalStore, { programId, run, blockId, week }: LightPlace, choice: Pick<LightWeek, 'on' | 'days'> | null): Promise<UndoLightWeek> {
  const row = await settingsRow(store)
  if (!row) return async () => {}
  const place = { programId, run, blockId, week }
  const reminders = (row.reminders ?? {}) as Record<string, unknown>
  const keys = storedWeekKeys(reminders, place)
  const key = keys[0] ?? lightWeekKey(place)
  await patch(store, row.id, { ...Object.fromEntries(keys.map((old) => [old, undefined])), [key]: choice ? { ...place, ...choice } : undefined })
  return () => patch(store, row.id, { [key]: undefined, ...Object.fromEntries(keys.map((old) => [old, reminders[old]])) })
}

/** "Zgjidh": stërvitjet e pabëra të javës bëhen të lehta. */
export async function chooseLightWeek(store: LocalStore, place: LightPlace): Promise<UndoLightWeek> {
  const [days, sessions] = await Promise.all([store.where('program_days', 'program_id', place.programId), sessionsOfWeek(store, place)])
  const open = remainingDays(days.map((day) => day.id), sessions)
  return open.length > 0 ? change(store, place, { on: localDate(store.now()), days: open }) : async () => {}
}

/** "Hiqe": stërvitjet e pabëra kthehen si në program; ato që u bënë të lehta mbeten të tilla. */
export const removeLightWeek = (store: LocalStore, place: LightPlace): Promise<UndoLightWeek> => change(store, place, null)
