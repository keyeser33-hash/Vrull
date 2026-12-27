import { localDate } from '@/lib/calendar'
import { lightDaysAfterRemoval, type LightPlace, type LightWeek, lightWeekKey, parseLightWeeks, remainingDays, type WeekSession } from '@/program/light-week'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Java e lehtë në bazë (V234): zgjedhja, heqja dhe seancat e saj. Rregullat jetojnë te `program/light-week.ts`, arsyeja e
// propozimit te `light-week-offer.ts`. Skedar pa varësi nga training.ts, që programi dhe `lighterSessions` ta lexojnë pa cikël.

const storedWeeks = async (store: LocalStore): Promise<LightWeek[]> => parseLightWeeks((await settingsRow(store))?.reminders)

/** Javët e lehta të një programi, për motorin (`programModel`). */
export async function readLightWeeks(store: LocalStore, programId: string): Promise<LightWeek[]> {
  return (await storedWeeks(store)).filter((week) => week.programId === programId)
}

const inWeek = (row: LocalRow, week: LightPlace) =>
  row.program_id === week.programId && Number(row.run ?? 1) === week.run && row.block_id === week.blockId && Number(row.week ?? 1) === week.week

/** Seancat (id) e stërvitjeve të lehta: jashtë propozimit të peshave, Forcës, ngecjes dhe krahasimeve, si "Seanca më e lehtë". */
export async function lightWeekSessions(store: LocalStore): Promise<Set<string>> {
  const weeks = await storedWeeks(store)
  if (weeks.length === 0) return new Set()
  const rows = await store.all('workout_sessions')
  return new Set(rows.filter((row) => weeks.some((week) => inWeek(row, week) && week.days.includes(String(row.day_id)))).map((row) => row.id))
}

/** Dita e javës së lehtë të fundit, të çdo programi: e stërvitjes së fundit të lehtë, ose e zgjedhjes; null pa asnjë. */
export async function lastLightDate(store: LocalStore): Promise<string | null> {
  const weeks = await storedWeeks(store)
  if (weeks.length === 0) return null
  const ids = await lightWeekSessions(store)
  const trained = (await store.all('workout_sessions')).filter((row) => ids.has(row.id) && row.status === 'completed').map((row) => String(row.date).slice(0, 10))
  return [...weeks.map((week) => week.on), ...trained].sort().at(-1) ?? null
}

/** Stërvitjet e një jave me gjendjen dhe setet e tyre. */
export async function sessionsOfWeek(store: LocalStore, place: LightPlace): Promise<WeekSession[]> {
  const rows = (await store.where('workout_sessions', 'program_id', place.programId)).filter((row) => inWeek(row, place))
  return Promise.all(rows.map(async (row) => ({ dayId: String(row.day_id), status: String(row.status), sets: row.status === 'in_progress' ? (await store.where('set_logs', 'session_id', row.id)).length : 0 })))
}

async function write(store: LocalStore, place: LightPlace, value: Pick<LightWeek, 'on' | 'days'> | undefined) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [lightWeekKey(place)]: value } as Parameters<LocalStore['patchKeys']>[3])
}

const placed = async (store: LocalStore, place: LightPlace) => (await storedWeeks(store)).find((week) => lightWeekKey(week) === lightWeekKey(place))

/** Kthen javën siç ishte para një ndryshimi ("Zhbëj"). */
export type UndoLightWeek = () => Promise<void>

const undoOf = (store: LocalStore, place: LightPlace, before: LightWeek | undefined): UndoLightWeek => () => write(store, place, before && { on: before.on, days: before.days })

/** "Zgjidh": stërvitjet e pabëra të javës bëhen të lehta. Një ditë që u bë e lehtë para një "Hiqe" mbetet e tillë. */
export async function chooseLightWeek(store: LocalStore, place: LightPlace): Promise<UndoLightWeek> {
  const [days, sessions, before] = await Promise.all([store.where('program_days', 'program_id', place.programId), sessionsOfWeek(store, place), placed(store, place)])
  const open = remainingDays(days.map((day) => day.id), sessions)
  if (open.length > 0) await write(store, place, { on: localDate(store.now()), days: [...new Set([...(before?.days ?? []), ...open])] })
  return undoOf(store, place, before)
}

/** "Hiqe": stërvitjet e pabëra kthehen si në program; pa asnjë të bërë të lehtë, java hiqet krejt. */
export async function removeLightWeek(store: LocalStore, place: LightPlace): Promise<UndoLightWeek> {
  const week = await placed(store, place)
  if (!week) return async () => {}
  const days = lightDaysAfterRemoval(week.days, await sessionsOfWeek(store, place))
  await write(store, place, days.length > 0 ? { on: week.on, days } : undefined)
  return undoOf(store, place, week)
}
