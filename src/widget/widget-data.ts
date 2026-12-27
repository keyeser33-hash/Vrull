import { foodDayRange } from '@/health/days'
import type { I18n } from '@/i18n'
import { shiftDate } from '@/lib/calendar'
import { foodDate } from '@/nutrition/food-day'
import { readProfile } from '@/data/profile'
import { sessionSnapshot } from '@/data/free-session'
import type { AppliedLog } from '@/data/reminder-actions'
import type { LocalStore } from '@/data/store'
import { todayView } from '@/data/today'
import { addWater, waterDay } from '@/data/water'
import { type FrameInput, framePoints, widgetSnapshotOf, type WidgetSnapshot } from './widget-state'

// Widget-i "Vrull sot" (V155) nga baza lokale: pamja e Sot në çdo kufi të pjesëve (mesnata, ndërrimi i ditës së
// ushqimit) dhe gotat e ujit që widget-i ruajti në radhë kur app-i flinte.

/** Një "+250 ml" te widget-i, i ruajtur nga telefoni (HomeWidgetProvider.java) deri sa JS-i ta zbatojë. */
export interface WidgetTap {
  /** Id e prekjes, e vetme. */
  id: string
  ml: number
  /** Çasti i prekjes (ms): dita e ushqimit dhe ora e gotës. */
  at: number
}

/**
 * Store-i parë nga një çast tjetër, vetëm për lexim: `todayView` thotë çfarë do të tregojë Sot në atë çast me të
 * dhënat e sotme. Një shkrim këtu do të ishte gabim (pamja e së ardhmes nuk regjistron gjë).
 */
function readOnlyAt(store: LocalStore, at: Date): LocalStore {
  const refuse = () => Promise.reject(new Error('Pamja e widget-it vetëm lexon'))
  return { ...store, now: () => at, put: refuse, insertMany: refuse, insertTables: refuse, patchKeys: refuse, remove: refuse, writeDevice: refuse, saveWeatherDay: refuse }
}

async function frameInput(store: LocalStore, from: number, until: number, wakeTime: string): Promise<FrameInput> {
  const view = await todayView(store)
  const water = await waterDay(store, view.date)
  const range = foodDayRange(view.date, wakeTime)
  // Stërvitja e lirë e hapur (V231) është seanca e tanishme, si te rripi: "Vazhdo" hap atë.
  const open = await sessionSnapshot(store)
  const free = open?.free ? open : null
  const plan = free?.plan ?? (view.snapshot && !view.snapshot.completed ? view.snapshot.plan : null)
  // Pas fundit të programit ose pa program, widget-i thotë atë, jo pauzën.
  const paused = !free && plan && view.paused && !view.paused.planned ? view.paused : null
  return {
    from,
    until,
    mode: free ? 'session' : paused ? 'paused' : view.mode,
    returnsOn: paused?.returnsOn ?? null,
    dayName: plan?.dayName ?? null,
    template: free ? null : (view.snapshot?.template ?? null),
    dayNumber: plan?.dayNumber ?? null,
    trainingTime: view.trainingTime,
    loggedSets: free ? free.session!.sets.length : view.workout ? view.workout.loggedSets - view.workout.extraSets : 0,
    sets: free ? free.plan.slots.reduce((total, slot) => total + slot.sets, 0) : (view.workout?.sets ?? 0),
    protein: view.protein,
    water: { date: view.date, from: range.start.getTime(), until: range.end.getTime(), totalMl: water.totalMl, targetMl: water.targetMl },
  }
}

/**
 * Pamja e widget-it nga tani deri në fund të ditës së ushqimit të nesërme: një pjesë për çdo interval mes mesnatave
 * dhe ndërrimeve të ditës së ushqimit, secila me Sot-in e fillimit të saj.
 */
export async function widgetSnapshot(store: LocalStore, i18n: I18n): Promise<WidgetSnapshot> {
  const now = store.now()
  const { wakeTime } = await readProfile(store)
  const today = foodDate(now, wakeTime)
  const ends = [foodDayRange(today, wakeTime).end.getTime(), foodDayRange(shiftDate(today, 1), wakeTime).end.getTime()]
  const points = framePoints(now, ends, ends[1])
  const inputs: FrameInput[] = []
  inputs.push(await frameInput(store, points[0], points[1], wakeTime))
  for (let index = 1; index < points.length - 1; index++) {
    try {
      inputs.push(await frameInput(readOnlyAt(store, new Date(points[index])), points[index], points[index + 1], wakeTime))
    } catch {
      // Një lexim që do të shkruante: pamja mbaron këtu dhe widget-i thotë "Hape Vrullin për ditën e re" pas saj.
      break
    }
  }
  return widgetSnapshotOf(i18n, inputs)
}

/** Zbatimet që po vazhdojnë, sipas regjistrit: një zbatim i ri pret të mëparshmin. */
const running = new WeakMap<AppliedLog, Promise<unknown>>()

/**
 * Gotat e widget-it, secila një herë: uji shkon te dita e ushqimit e çastit të prekjes, me orën e prekjes. Kthen
 * id-të që mund të hiqen nga radha native (edhe ato të zbatuara më parë, kur app-i u mbyll para se t'i hiqte).
 */
export function applyWidgetTaps(store: LocalStore, taps: readonly WidgetTap[], applied: AppliedLog): Promise<string[]> {
  const previous = running.get(applied) ?? Promise.resolve()
  const next = previous
    .catch(() => {})
    .then(async () => {
      const handled: string[] = []
      if (taps.length === 0) return handled
      const { wakeTime } = await readProfile(store)
      for (const tap of taps) {
        if (!applied.get(tap.id)) {
          const at = new Date(tap.at)
          const ml = Math.round(tap.ml)
          // Një rresht që serveri s'e pranon (`ml between 50 and 2000`, water_logs) nuk shkruhet; prekja hiqet nga radha.
          const water = ml >= 50 && ml <= 2000 ? [await addWater(store, foodDate(at, wakeTime), at, ml)] : []
          applied.set(tap.id, { diary: [], supplements: [], water })
        }
        handled.push(tap.id)
      }
      return handled
    })
  running.set(applied, next)
  return next
}
