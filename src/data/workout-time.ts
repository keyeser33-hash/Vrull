import { foodDate, minutesInFoodDay } from '@/nutrition/food-day'
import { clockText } from '@/today/rhythm'
import { type readSchedule, trainingTimeOn } from './schedule-settings'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// Ora e një stërvitjeje në ditën e ushqimit (V207), e njëjta te "Dita" e Ushqimit dhe te vija e Sot (V260g).

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Sa larg nisjes mund të shkruhet seti i parë që ora e nisjes të jetë e matur. */
const SET_NEAR_START_MS = 6 * 3_600_000

/** Kur nisi një seancë, për rreshtin e saj; ora e planit kur `started_at` nuk është e matur. */
export async function workoutTime(store: LocalStore, schedule: Awaited<ReturnType<typeof readSchedule>>, date: string, row?: LocalRow): Promise<{ time: string; minutes: number }> {
  const at = row?.started_at ? new Date(String(row.started_at)) : null
  const done = row?.status === 'completed'
  const ended = done && row.ended_at ? new Date(String(row.ended_at)) : null
  // Nisja e barabartë me mbylljen: e shënuar pas palestrës ("E bëra, po e shënoj").
  const noted = !!at && !!ended && ended.getTime() === at.getTime()
  // `started_at` është orë e vërtetë vetëm kur setet u shkruan afër saj. Për një datë tjetër ajo sajohet (12:00) dhe
  // setet shkruhen orë më vonë; kur mbyllet stërvitja nuk ka rëndësi.
  const written = at && row ? (await store.where('set_logs', 'session_id', row.id)).map((set) => Date.parse(String(set.created_at))).sort((a, b) => a - b) : []
  const set = noted ? written.at(-1) : written[0]
  const real = !!at && foodDate(at, schedule.wakeTime) === date && (set === undefined || Math.abs(set - at.getTime()) < SET_NEAR_START_MS) && (!done || (!!ended && ended >= at))
  const planTime = trainingTimeOn(schedule, date)
  let planMinutes = toMinutes(planTime)
  if (planMinutes < toMinutes(schedule.wakeTime) - 60) planMinutes += 1440
  // Një stërvitje e shënuar sot ndodhi para shënimit: ora e planit, ose ajo e shënimit kur është më herët.
  const started = real && (!noted || minutesInFoodDay(at, date) < planMinutes) ? at : null
  return started ? { time: clockText(started.getHours() * 60 + started.getMinutes()), minutes: minutesInFoodDay(started, date) } : { time: planTime, minutes: planMinutes }
}
