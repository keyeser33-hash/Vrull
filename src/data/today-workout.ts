import { localDate } from '@/lib/calendar'
import { planSession } from '@/program/engine'
import { recoveryFor } from '@/program/recovery'
import { soonAfter } from '@/program/today-pick'
import type { SessionPlan } from '@/program/types'
import { dayTheme, type DayTheme } from '@/progress/history'
import { workoutKey } from './lighter-day'
import { readMissedInput } from './missed-day'
import { pauseView } from './pause'
import { templateOf } from './program-template'
import type { LocalStore } from './store'
import { mainGroup, nextTrainingDate } from './today'
import { activeProgram, closedWorkouts, openSession, trainingHistory, type WorkoutPlace } from './training'

// Butoni dhe fleta "Bëje sot këtë" te faqja e një stërvitjeje (V242): kur del, çfarë thotë dhe çfarë paralajmëron.
// Zgjedhja: `pickToday` dhe `unpickToday` (day-choice.ts); kush e lexon: `todayPointer` (today-pick.ts).

export interface WorkoutLabel {
  dayNumber: number
  dayName: string
  theme: DayTheme | null
  template: string | null
}

export interface TodayOffer {
  /** `pick`: mund të bëhet sot; `picked`: është ajo e zgjedhura për sot; `queue`: ajo e radhës, kur u zgjodh një tjetër. */
  kind: 'pick' | 'picked' | 'queue'
  /** Stërvitja e kësaj faqeje. */
  workout: WorkoutLabel
  /** Tjetra: e radhës që pret (`pick`, `picked`), ose ajo e zgjedhura sot (`queue`). */
  other: WorkoutLabel
  /** Dita kur pritet ajo e radhës pas sotme; null kur nuk dihet. */
  otherOn: string | null
  /** Seanca e hapur ka sete: mbyllet ajo më parë. */
  blocked: boolean
  /** Grupi kryesor u stërvit para më pak se 48 orësh. */
  soon: { group: string; hours: number } | null
}

/**
 * Null kur butoni nuk del: jashtë javës së programit, stërvitja u mbyll, është ajo e radhës pa zgjedhje tjetër, sot u bë
 * tashmë stërvitja e programit, ose programi është në pauzë.
 */
export async function todayOffer(store: LocalStore, place: WorkoutPlace): Promise<TodayOffer | null> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.queue.completed) return null
  const { row, engine, queue, pointer, exercises } = loaded
  const key = workoutKey(place)
  const inWeek = place.blockId === queue.blockId && place.week === queue.week && engine.days.some((day) => day.id === place.dayId)
  if (!inWeek || (pointer === queue && key === workoutKey(queue))) return null
  const now = store.now()
  const today = localDate(now)
  const [sessions, pause, missed, history] = await Promise.all([store.where('workout_sessions', 'program_id', row.id), pauseView(store), readMissedInput(store), trainingHistory(store)])
  if (closedWorkouts(sessions, queue.run)(place)) return null
  if ((pause && !pause.planned) || sessions.some((session) => session.status === 'completed' && String(session.date).slice(0, 10) === today)) return null
  const planAt = (at: WorkoutPlace) => planSession(engine, { ...queue, ...at })
  const labelOf = (plan: SessionPlan): WorkoutLabel => ({
    dayNumber: plan.dayNumber,
    dayName: plan.dayName,
    theme: dayTheme(exercises[plan.slots[0]?.exerciseId ?? '']?.primary ?? []),
    template: templateOf(row),
  })
  const plan = planAt(place)
  const kind = key === workoutKey(pointer) ? 'picked' : key === workoutKey(queue) ? 'queue' : 'pick'
  const open = await openSession(store, row.id, pointer)
  const focus = kind === 'pick' ? mainGroup(plan.slots, exercises) : null
  const primary = [...new Set(plan.slots.flatMap((slot) => exercises[slot.exerciseId]?.primary ?? []))]
  const hours = focus ? soonAfter(recoveryFor([focus.group], primary, history.worked, now)[0]?.hours ?? null) : null
  return {
    kind,
    workout: labelOf(plan),
    other: labelOf(planAt(kind === 'queue' ? pointer : queue)),
    otherOn: kind === 'queue' ? null : nextTrainingDate(now, [...missed.trainingDays], missed.dayTypes, missed.pauses),
    blocked: !!open && (await store.where('set_logs', 'session_id', open.id)).length > 0,
    soon: focus && hours !== null ? { group: focus.group.id, hours } : null,
  }
}
