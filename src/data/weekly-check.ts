import { localDate } from '@/lib/calendar'
import { correctionRoom, type Goal } from '@/nutrition/calculator'
import { CLOSED_SHARE, FULL_SHARE, type WeeklyCheck, weeklyCheck, trendWeight } from '@/nutrition/weekly-check'
import { dayTargets, nutritionDay, targetsWeight } from './nutrition'
import { readProfile } from './profile'
import type { LocalStore } from './store'
import { correctedTargets, isComplete, personalTargets, readTargetsProfile, refreshSavedTargets } from './targets-profile'
import { naturalId } from './natural-id'

// Kontrolli javor (V33, V2-E2-04): çdo të hënë, nga java e 2-të e objektivave personale, java e
// kaluar rishikohet (`nutrition/weekly-check.ts`). Vendimi ("Po" ose "Jo tani") ruhet te
// `weekly_checks` dhe e heq kartën deri të hënën tjetër; korrigjimi i pranuar vlen nga dita e
// pranimit, për ditët e stërvitjes dhe të pushimit njësoj. Java gjykohet me objektivin që vlente shumicën e ditëve të saj
// (V260a).

export type WeeklyCheckStatus = 'accepted' | 'dismissed'

export interface WeeklyCheckView {
  /** E hëna e javës së rishikuar. */
  weekStart: string
  /** Numri i javës së rishikuar nga java e parë e objektivave personale. */
  week: number
  goal: Goal
  result: WeeklyCheck
  decided: { status: WeeklyCheckStatus; kcal: number } | null
  /** Objektivat e ditës së stërvitjes dhe të pushimit me propozimin; null pa propozim. */
  training: number | null
  rest: number | null
  /** Pesha trend e 14 ditëve (java para dhe java e rishikuar), vetëm ditët me vlerë. */
  trend: { day: number; kg: number }[]
  /** Pesha që synonte plani në fund të javës; null pa propozim. */
  goalKg: number | null
  /** Objektivi ndryshoi gjatë ose pas javës së rishikuar: rezultati del pa sugjerim kalorish (V260a). */
  changed: boolean
}


const parse = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}
const addDays = (date: string, days: number) => {
  const next = parse(date)
  next.setDate(next.getDate() + days)
  return localDate(next)
}
const mondayOf = (date: string) => addDays(date, -((parse(date).getDay() + 6) % 7))
const daysBetween = (from: string, to: string) => Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000)

/** Plani i ditës është mbyllur (V173): çdo vakt i ngrënë ose i kapërcyer, së shumti një i kapërcyer. */
async function planClosed(store: LocalStore, date: string) {
  const { meals } = await nutritionDay(store, date, store.now())
  return meals.every((meal) => meal.status === 'done' || meal.status === 'skipped') && meals.filter((meal) => meal.status === 'skipped').length <= 1
}

/** E hëna e parë me kontroll: pas javës së dytë të objektivave personale. */
export const firstWeeklyCheckDate = (from: string) => addDays(mondayOf(from), 14)
/** E hëna e kontrollit të radhës pas një jave të rishikuar. */
export const nextWeeklyCheckDate = (weekStart: string) => addDays(weekStart, 14)

export async function readWeeklyCheck(store: LocalStore, today: string): Promise<WeeklyCheckView | null> {
  const [profile, targets] = await Promise.all([readProfile(store), readTargetsProfile(store)])
  // Me "Plani i Jimit" (V62) objektivat nuk korrigjohen.
  if (targets.choice === 'jim' || targets.from === null || !isComplete(targets)) return null
  const weekStart = addDays(mondayOf(today), -7)
  const week = Math.floor(daysBetween(mondayOf(targets.from), weekStart) / 7) + 1
  if (week < 2) return null

  const rows = (await store.where('weekly_checks', 'week_start', weekStart)).sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
  const decided = rows[0] ? { status: rows[0].status as WeeklyCheckStatus, kcal: Number(rows[0].kcal) } : null

  const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const [entries, measurements, dayGoals, weightKg] = await Promise.all([
    Promise.all(dates.map((date) => store.where('diary_entries', 'date', date))),
    store.all('body_measurements'),
    Promise.all(dates.map((date) => dayTargets(store, date))),
    targetsWeight(store, today),
  ])
  const personal = weightKg === null ? null : personalTargets(targets, { weightKg, sessionsPerWeek: profile.trainingDays.length, date: today })
  if (!personal || weightKg === null) return null
  const current = correctedTargets(personal, targets.adjustments, today)
  // Java gjykohet me profilin që vlente shumicën e ditëve të saj (V252g, V260a), me peshën e sotme, që të ndryshojë
  // vetëm zgjedhja e përdoruesit. `undefined` është profili i tanishëm.
  const inForce = dates.map((date) => targets.past?.find((entry) => date < entry.until))
  const daysOf = (entry: (typeof inForce)[number]) => inForce.filter((other) => other === entry).length
  const then = inForce.reduce((best, entry) => (daysOf(entry) > daysOf(best) ? entry : best), inForce[0])
  const sunday = addDays(weekStart, 6)
  const resultsOf = (entry: (typeof inForce)[number]) => {
    const chosen = entry ? { ...targets, ...entry.profile, adjustments: targets.adjustments } : targets
    const reviewed = entry ? personalTargets(chosen, { weightKg, sessionsPerWeek: entry.sessionsPerWeek, date: sunday }) : personal
    return reviewed && { profile: chosen, reviewed, judged: entry ? correctedTargets(reviewed, targets.adjustments, today) : current }
  }
  // Atëherë vlente plani i Jimit: s'ka çfarë të gjykohet.
  if (then && (then.profile.choice === 'jim' || then.profile.from === null || sunday < then.profile.from)) return null
  const judgedBy = resultsOf(then)
  const goal = judgedBy?.profile.goal
  if (!judgedBy || !goal) return null
  const { reviewed, judged } = judgedBy
  // Ndryshim objektivi është vetëm ai që lëviz qëllimin, ritmin ose kaloritë (jo p.sh. proteinën), në cilëndo ditë të javës.
  const changed = inForce.some((entry) => {
    if (!entry) return false
    const other = resultsOf(entry)
    return !other || other.profile.goal !== targets.goal || other.judged.effectiveRatePct !== current.effectiveRatePct || Math.round(other.judged.averageKcal / 10) !== Math.round(current.averageKcal / 10)
  })

  const weights = measurements.filter((row) => row.weight_kg !== null && row.weight_kg !== undefined).map((row) => ({ date: String(row.date).slice(0, 10), kg: Number(row.weight_kg) }))
  // Planin e pyesim vetëm kur vendos ai: nën 50% dhe mbi 85% përgjigjja dihet nga kaloritë.
  const days = await Promise.all(
    dates.map(async (date, index) => {
      const kcal = entries[index].reduce((sum, row) => sum + Number(row.kcal ?? 0), 0)
      const targetKcal = dayGoals[index]?.kcal ?? null
      const between = targetKcal !== null && kcal >= targetKcal * CLOSED_SHARE && kcal < targetKcal * FULL_SHARE
      return { date, kcal, targetKcal, planClosed: between && (await planClosed(store, date)) }
    }),
  )
  // Mungesa dhe ndryshimi janë ata që objektivat japin vërtet, pas dyshemesë dhe korrigjimeve (V190).
  const checked = weeklyCheck({
    weekStart,
    goal,
    weights,
    days,
    averageTargetKcal: judged.averageKcal,
    plannedAdjustmentKcal: judged.effectiveAdjustmentKcal,
    plannedChangeKg: (judged.effectiveRatePct * weightKg) / 100,
    requestedAdjustmentKcal: reviewed.adjustmentKcal,
    requestedChangeKg: ((reviewed.adjustmentKcal / reviewed.kcalPerPct) * weightKg) / 100,
    roomKcal: correctionRoom(current),
  })
  const next = checked.kind === 'proposal' && !changed ? correctedTargets(personal, [...targets.adjustments, { from: today, kcal: checked.kcal }], today) : null
  // Një shtim që e mbulon dyshemeja (korrigjime të vjetra nën të) nuk do të lëvizte asnjë numër.
  const swallowed = checked.kind === 'proposal' && !changed && checked.kcal > 0 && next?.rest.kcal === current.rest.kcal && next.training.kcal === current.training.kcal
  const result: WeeklyCheck =
    changed && checked.kind === 'proposal' ? { ...checked, kcal: 0, atFloor: false } : swallowed ? { ...checked, kcal: 0, atFloor: true } : checked
  return {
    weekStart,
    week,
    goal,
    changed,
    result,
    decided,
    training: next?.training.kcal ?? null,
    rest: next?.rest.kcal ?? null,
    trend: Array.from({ length: 14 }, (_, day) => ({ day, kg: trendWeight(weights, addDays(weekStart, day - 7)) })).filter((point): point is { day: number; kg: number } => point.kg !== null),
    goalKg: result.kind === 'proposal' ? Math.round((result.previousTrendKg + result.plannedChangeKg) * 100) / 100 : null,
  }
}

/** Ruan vendimin; "Po" rillogarit objektivat e ruajtura nga sot. */
export async function decideWeeklyCheck(store: LocalStore, view: WeeklyCheckView, status: WeeklyCheckStatus, today: string) {
  if (view.result.kind !== 'proposal') return
  const { result } = view
  // Një rresht për javë, edhe kur dy telefona vendosin pa u sinkronizuar.
  const existing = (await store.where('weekly_checks', 'week_start', view.weekStart))[0]
  const userId = store.userId()
  const id = existing?.id ?? (userId ? await naturalId(['weekly_checks', userId, view.weekStart]) : undefined)
  // Vlerat e javës ruhen vetëm brenda kufijve të serverit (migrimi weekly_checks): një peshim me ujë
  // ose një gabim shtypi nuk e bën rreshtin të refuzuar përgjithmonë; vendimi dhe korrigjimi mbeten.
  const within = (value: number, min: number, max: number) => (Number.isFinite(value) && value >= min && value <= max ? value : null)
  await store.put(
    'weekly_checks',
    {
      id,
      week_start: view.weekStart,
      status,
      kcal: result.kcal,
      applies_from: today,
      maintenance_kcal: within(result.maintenanceKcal, 500, 8000),
      trend_change_kg: within(result.changeKg, -10, 10),
      logged_days: result.loggedDays,
      average_kcal: within(result.averageKcal, 0, 15000),
    },
    { revive: true },
  )
  if (status === 'accepted' && result.kcal !== 0) await refreshSavedTargets(store, await readTargetsProfile(store), today)
}

/** Korrigjimet e pranuara për historinë te Objektivat, të fundit i pari. */
export async function weeklyCheckHistory(store: LocalStore): Promise<{ weekStart: string; week: number; from: string; kcal: number }[]> {
  const targets = await readTargetsProfile(store)
  if (targets.from === null) return []
  const start = mondayOf(targets.from)
  return [...targets.adjustments].reverse().map((adjustment) => ({ ...adjustment, week: Math.floor(daysBetween(start, adjustment.weekStart) / 7) + 1 }))
}
