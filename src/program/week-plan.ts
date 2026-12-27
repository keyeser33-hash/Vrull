// Java e programit në kalendar (V2-E1-09, bordi "Programi"): kohëzgjatja e përafërt e një
// stërvitjeje dhe datat e stërvitjeve që vijnë sipas ditëve të stërvitjes. Radha ecën sipas
// stërvitjeve (Q3), ndaj datat janë parashikim: një ditë e humbur i shtyn të gjitha.

import { localDate } from '@/lib/calendar'
import { type PauseSpan, pauseOn } from './pause'
import { supersetGroups } from './supersets'

/** Koha e një seti pune, pa pushimin: përsëritjet, vendosja e peshës dhe kalimi te tjetri. */
const SET_SECONDS = 45

/** Sekondat e përafërta të stërvitjes (setet dhe pushimet; te një grup pushimi vetëm pas raundit), pa ngrohjen. */
export function workoutSeconds(slots: { sets: number; restSeconds: number; position?: number; supersetGroup?: number | null }[]): number {
  // Te një grup (V110) pushimi vjen vetëm pas raundit: aq raunde sa sete ka ushtrimi me më shumë, me pushimin e grupit.
  const grouped = new Map<string, { rounds: number; rest: number }>()
  const places = supersetGroups(
    slots.map((slot, index) => ({ ...slot, position: slot.position ?? index, index })),
    (slot) => String(slot.index),
  )
  const inGroup = new Set<string>()
  for (const group of places) {
    const members = group.keys.map((key) => slots[Number(key)])
    group.keys.forEach((key) => inGroup.add(key))
    grouped.set(group.keys[0], { rounds: Math.max(...members.map((slot) => slot.sets)), rest: Math.max(...members.map((slot) => slot.restSeconds)) })
  }
  let seconds = 0
  slots.forEach((slot, index) => {
    seconds += slot.sets * SET_SECONDS
    if (!inGroup.has(String(index))) seconds += slot.sets * slot.restSeconds
  })
  for (const { rounds, rest } of grouped.values()) seconds += rounds * rest
  return seconds
}

/** Minutat e përafërta: çdo set 45 s plus pushimi i tij, rrumbullakuar te 5 minutat (të paktën 5). */
export function workoutMinutes(slots: { sets: number; restSeconds: number; position?: number; supersetGroup?: number | null }[]): number {
  const seconds = workoutSeconds(slots)
  if (seconds === 0) return 0
  return Math.max(5, Math.round(seconds / 300) * 5)
}

/** Dita ISO e javës: 1 = e hënë … 7 = e diel. */
const isoWeekday = (date: Date) => ((date.getDay() + 6) % 7) + 1

/** Dita e një seance të bërë ose të kapërcyer me dorë (V210) u mbyll: stërvitja e radhës pritet pas saj. */
export const closesDay = (status: unknown) => status === 'completed' || status === 'skipped'

/**
 * Datat ku stërvitja e programit s'pret më (V266c): u bë ose u kapërcye dhe s'ka një tjetër të hapur. E lira (V231c) nuk
 * numërohet. `reopened`: data që "Bëje sot këtë" e hapi sërish pas një kapërcimi; e mbyll vetëm një stërvitje e bërë.
 * I vetmi rregull për rikujtuesit, rripin, qëllimet e javës dhe datat që vijnë.
 */
export function closedProgrammeDates(sessions: readonly { date: string; status: string; free?: boolean }[], reopened: string | null = null): Set<string> {
  const own = sessions.filter((session) => !session.free)
  const on = (status: string) => new Set(own.filter((session) => session.status === status).map((session) => session.date))
  const [open, done] = [on('in_progress'), on('completed')]
  return new Set(own.filter((session) => closesDay(session.status) && !open.has(session.date) && (session.date !== reopened || done.has(session.date))).map((session) => session.date))
}

/**
 * Datat e `count` stërvitjeve që vijnë, me radhë: e para sot kur sot është ditë stërvitjeje dhe
 * s'është bërë ende një stërvitje sot, përndryshe dita e parë e stërvitjes që vjen. `dayTypes`: llojet e ditëve të
 * zgjedhura me dorë (edhe shtyrja), sipas datës, mbi ditët e javës (V214): i vetmi burim i datave për çdo faqe. Ditët
 * e pauzës kapërcehen (V233); nga një pauzë pa datë kthimi lista mbaron aty, me më pak data se `count`.
 */
export function upcomingDates(input: { count: number; trainingDays: number[]; today: Date; trainedToday: boolean; dayTypes?: Readonly<Record<string, string>>; pauses?: readonly PauseSpan[] }): Date[] {
  const days = new Set(input.trainingDays)
  if (days.size === 0) return []
  const dates: Date[] = []
  const cursor = new Date(input.today.getFullYear(), input.today.getMonth(), input.today.getDate())
  if (input.trainedToday) cursor.setDate(cursor.getDate() + 1)
  while (dates.length < input.count) {
    const pause = input.pauses ? pauseOn(input.pauses, localDate(cursor)) : null
    if (pause) {
      if (pause.to === null) break
      const [year, month, day] = pause.to.split('-').map(Number)
      cursor.setFullYear(year, month - 1, day + 1)
      continue
    }
    const chosen = input.dayTypes?.[localDate(cursor)]
    if (chosen ? chosen === 'training' : days.has(isoWeekday(cursor))) dates.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}
