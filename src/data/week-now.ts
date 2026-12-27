import { shiftDate } from '@/lib/calendar'
import { isPaused } from '@/program/pause'
import { intakeReach, trainingReach, type WeekOutlook, weekOutlook } from '@/progress/weekly-goals'
import { CARDIO_WEEK_GOAL, cardioWeek } from './cardio'
import { nutritionDay } from './nutrition'
import { readPauses } from './pause'
import type { LocalStore } from './store'
import { weekGoalsView } from './weekly-goals'

// "Kjo javë" te Progresi (V83; bordi "15 · Progresi" te kanavaca "Vrull - Propozimi UX"): java e tanishme në një
// vështrim dhe hapi i radhës drejt "Javës së plotë". Qëllimet janë ato të javës (§0.3c, `weekGoalsView`); këtu
// shtohen vetëm ditët me proteinën e mbyllur, që është numri kryesor i Ushqimit që nga V72.

/** Proteina e ditës quhet e mbyllur nga 90% e objektivit: 144 nga 160 g është ditë e mirë, jo e humbur. */
export const PROTEIN_SHARE = 0.9

export interface WeekNow {
  monday: string
  training: { done: number; target: number }
  /** Ditë me ushqim dhe ujë të numëruar kundrejt qëllimit (5 nga 7); null pa objektiva. */
  food: { counted: number; goal: number } | null
  water: { counted: number; goal: number } | null
  /** Ditë të javës, deri sot, me proteinën e mbyllur; null pa objektiva. */
  proteinDays: number | null
  /** Hapi i radhës: vetëm çfarë arrihet ende në ditët që mbeten (V220a). */
  outlook: WeekOutlook
  /** Kardio (V112): minutat e javës kundrejt 150, ku minuta e fortë vlen dy. Nuk hyn te "Java e plotë". */
  /** `minutes`: kundrejt qëllimit (e forta vlen dy); `done`: minutat e bëra. */
  cardio: { minutes: number; done: number; goal: number }
  complete: boolean
}

export async function weekNow(store: LocalStore): Promise<WeekNow> {
  const goals = await weekGoalsView(store)
  const now = store.now()
  // Ditët lexohen bashkë (V200): një nga një, karta vinte e fundit te Progresi.
  const dates = Array.from({ length: 7 }, (_, offset) => shiftDate(goals.monday, offset)).filter((date) => date <= goals.foodToday)
  const proteinDays = goals.food
    ? (await Promise.all(dates.map((date) => nutritionDay(store, date, now)))).filter(
        (day) => day.targets && day.targets.proteinG > 0 && day.totals.proteinG >= day.targets.proteinG * PROTEIN_SHARE - 1e-9,
      ).length
    : null
  const cardio = await cardioWeek(store, goals.monday)
  // Ditët kalendarike deri të dielën, pa ato në pauzë (V233); sot numërohet sa kohë s'është mbyllur stërvitje.
  const pauses = await readPauses(store)
  const daysLeft = goals.training.days.filter((day) => day.date >= goals.today && !isPaused(pauses, day.date) && !(day.date === goals.today && day.state === 'done')).length
  const training = trainingReach({ done: goals.training.done, target: goals.training.target, daysLeft, spareFree: !!goals.spare && !goals.spare.used })
  return {
    monday: goals.monday,
    training: { done: goals.training.done, target: goals.training.target },
    food: goals.food ? { counted: goals.food.counted, goal: goals.food.goal } : null,
    water: goals.water ? { counted: goals.water.counted, goal: goals.water.goal } : null,
    proteinDays,
    outlook: weekOutlook(training, intakeReach(goals.food, goals.foodToday), intakeReach(goals.water, goals.foodToday)),
    cardio: { minutes: cardio.weighted, done: cardio.minutes, goal: CARDIO_WEEK_GOAL },
    complete: goals.complete,
  }
}
