import { localDate, weekRange } from '@/lib/calendar'

// Rrëshqitësi i kohës te Trupi (SPEC §0.3ah, V230): ku janë ndalesat. Logjikë e pastër.

const HOUR_MS = 3_600_000
/** Ndalesat e "Gati për nesër": çdo 6 orë, deri në 72 orë kur s'ka datë stërvitjeje. */
export const READY_STEP_HOURS = 6
export const READY_HORIZON_HOURS = 72

/** Stërvitja e radhës: ora e parë e propozuar që ende s'ka kaluar. */
export function nextStart(starts: readonly Date[], now: Date): Date | null {
  return starts.find((start) => start.getTime() > now.getTime()) ?? null
}

/**
 * Ndalesat nga "Tani" deri te `end` (null: 72 orë): çdo 6 orë dhe e fundit te ora e saktë. Një `end` që
 * ka kaluar lë vetëm "Tani".
 */
export function recoveryStops(now: Date, end: Date | null): Date[] {
  const last = end ?? new Date(now.getTime() + READY_HORIZON_HOURS * HOUR_MS)
  const stops = [now]
  for (let at = now.getTime() + READY_STEP_HOURS * HOUR_MS; at < last.getTime(); at += READY_STEP_HOURS * HOUR_MS) stops.push(new Date(at))
  if (last.getTime() > now.getTime()) stops.push(last)
  return stops
}

/** Datat e javës kalendarike nga e hëna deri te dita e `now`. */
export function weekDaysUpTo(now: Date): string[] {
  const [monday] = weekRange(now)
  const today = localDate(now)
  const days: string[] = []
  for (let cursor = new Date(`${monday}T12:00:00`); localDate(cursor) <= today; cursor.setDate(cursor.getDate() + 1)) days.push(localDate(cursor))
  return days
}
