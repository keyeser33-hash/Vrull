import { shiftDate, weekRange } from '@/lib/calendar'
import type { Joint } from '@/program/joint-load'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { pickStretches, planSeconds, roundMinutes, type Stretch } from '@/program/stretches'
import { sessionVolume } from '@/progress/history'
import { cardioDateAt } from './cardio'
import { rememberedAvoid } from './session-adapt'
import { isFree } from './session-days'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { freeDayName } from './training'

// Shtrirja (V191) mbi bazën. Një ditë është një çelës te `user_settings.reminders` (`stretch:<data e ditës së ushqimit>` →
// sekondat e mbajtura), pa tabelë të re: dy telefona pa rrjet bashkohen sipas çelësit (V119), ndaj ditë të ndryshme mbeten
// të dyja; e njëjta ditë në të dy merr vlerën më të re. Nuk është kardio, set ose seancë, dhe asnjë numërim tjetër nuk e lexon.

const PREFIX = 'stretch:'
/** Java e shfaqur është e tanishmja; gjysmë viti mbahet, që rreshti i cilësimeve të mos rritet pa fund. */
const KEPT_DAYS = 26 * 7

export interface StretchPlan {
  /** Seanca nga e cila u zgjodh; null për gjithë trupin. */
  session: { id: string; dayName: string } | null
  stretches: Stretch[]
  /** Vendet që dhembin, sipas "Përshtate për sot": shtrirjet që i ngarkojnë nuk janë te lista. */
  avoid: Joint[]
}

const strings = (value: unknown) => (Array.isArray(value) ? (value as string[]) : [])

/** Numri i javës (e hënë–e diel): brenda saj lista është e njëjta. 5 janari 1970 ishte e hënë. */
export const weekNumber = (date: string) => Math.floor((Date.parse(`${date}T00:00:00Z`) / 86_400_000 - 4) / 7)

/** Shtrirjet për muskujt e seancës, sipas seteve të saj; pa seancë (ose pa sete), për gjithë trupin. */
export async function stretchPlan(store: LocalStore, sessionId: string | null): Promise<StretchPlan> {
  const [session, avoid] = await Promise.all([sessionId ? store.get('workout_sessions', sessionId) : undefined, rememberedAvoid(store)])
  const [sets, day, date] = await Promise.all([
    session ? store.where('set_logs', 'session_id', session.id) : [],
    session?.day_id ? store.get('program_days', String(session.day_id)) : undefined,
    cardioDateAt(store, session?.ended_at ? new Date(String(session.ended_at)) : store.now()),
  ])
  const exercises = sets.length ? await store.all('exercises') : []
  const groups = sessionVolume(
    sets.map((row) => ({ exerciseId: String(row.exercise_id), isWarmup: Boolean(row.is_warmup) })),
    Object.fromEntries(exercises.map((row) => [row.id, { primary: strings(row.primary_muscles), secondary: strings(row.secondary_muscles) }])),
    MUSCLE_GROUPS,
  )
  return {
    session: session ? { id: session.id, dayName: isFree(session) ? await freeDayName(store, session.id) : String(day?.name ?? '') } : null,
    stretches: pickStretches(groups, { avoid, turn: weekNumber(date) }),
    avoid,
  }
}

const heldOn = (reminders: unknown, date: string) => {
  const value = reminders && typeof reminders === 'object' ? (reminders as Record<string, unknown>)[PREFIX + date] : 0
  return typeof value === 'number' && value > 0 ? value : 0
}

/** Shton sekondat e mbajtura te dita, dhe heq ditët më të vjetra se 26 javë. */
export async function saveStretch(store: LocalStore, date: string, seconds: number) {
  const row = await settingsRow(store)
  const added = Math.floor(seconds)
  if (!row || added <= 0) return
  const oldest = PREFIX + shiftDate(date, -KEPT_DAYS)
  await store.patchKeys('user_settings', row.id, 'reminders', (reminders) => ({
    ...Object.fromEntries(Object.keys(reminders).flatMap((key) => (key.startsWith(PREFIX) && key < oldest ? [[key, undefined]] : []))),
    [PREFIX + date]: heldOn(reminders, date) + added,
  }))
}

export const stretchSeconds = async (store: LocalStore, date: string) => heldOn((await settingsRow(store))?.reminders, date)

export interface StretchWeek {
  /** Ditët me shtrirje. */
  times: number
  minutes: number
}

/** Java e hënë–e diel e kësaj date. */
export async function stretchWeek(store: LocalStore, date: string): Promise<StretchWeek> {
  const reminders = (await settingsRow(store))?.reminders
  const [monday] = weekRange(new Date(`${date}T12:00:00`))
  const days = Array.from({ length: 7 }, (_, index) => heldOn(reminders, shiftDate(monday, index))).filter((seconds) => seconds > 0)
  return { times: days.length, minutes: roundMinutes(days.reduce((total, seconds) => total + seconds, 0)) }
}

/** Butoni te mbyllja: minutat e listës dhe ato që u mbajtën sot; null kur seanca nuk u mbyll sot. */
export async function sessionStretch(store: LocalStore, sessionId: string): Promise<{ minutes: number; heldMinutes: number } | null> {
  const session = await store.get('workout_sessions', sessionId)
  if (session?.status !== 'completed' || !session.ended_at) return null
  const [closed, today] = await Promise.all([cardioDateAt(store, new Date(String(session.ended_at))), cardioDateAt(store, store.now())])
  if (closed !== today) return null
  const [plan, held] = await Promise.all([stretchPlan(store, sessionId), stretchSeconds(store, today)])
  return { minutes: roundMinutes(planSeconds(plan.stretches, 1)), heldMinutes: roundMinutes(held) }
}
